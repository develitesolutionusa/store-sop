import { supabase } from '../lib/supabase';
import type { Checklist, Task } from '../types/domain';
import { formatSupabaseError } from './errors';

export async function createChecklist(params: {
  companyId: string;
  name: string;
  sortOrder: number;
}): Promise<Checklist> {
  const { data, error } = await supabase
    .from('checklists')
    .insert({
      company_id: params.companyId,
      name: params.name.trim(),
      sort_order: params.sortOrder,
      is_active: true,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not create checklist.'));
  }
  return data as Checklist;
}

export async function updateChecklist(
  checklistId: string,
  patch: Partial<Pick<Checklist, 'name' | 'is_active' | 'sort_order'>>
): Promise<void> {
  const { data, error } = await supabase
    .from('checklists')
    .update(patch)
    .eq('id', checklistId)
    .select('id');
  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not update checklist.'));
  }
  if (!data || data.length === 0) {
    throw new Error(
      'Could not update checklist. It may have been removed or blocked by permissions.'
    );
  }
}

export async function createTask(params: {
  companyId: string;
  checklistId: string;
  title: string;
  instructions?: string;
  scheduled_time: string;
  days_of_week: number[];
  requires_note: boolean;
  requires_photo: boolean;
  sort_order: number;
}): Promise<Task> {
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      company_id: params.companyId,
      checklist_id: params.checklistId,
      title: params.title.trim(),
      instructions: params.instructions?.trim() || null,
      scheduled_time: params.scheduled_time,
      days_of_week: params.days_of_week,
      requires_note: params.requires_note,
      requires_photo: params.requires_photo,
      sort_order: params.sort_order,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not create task.'));
  }
  return data as Task;
}

export async function updateTask(
  taskId: string,
  patch: Partial<
    Pick<
      Task,
      | 'checklist_id'
      | 'title'
      | 'instructions'
      | 'scheduled_time'
      | 'days_of_week'
      | 'requires_note'
      | 'requires_photo'
      | 'sort_order'
      | 'archived_on'
    >
  >
): Promise<void> {
  const { data, error } = await supabase
    .from('tasks')
    .update(patch)
    .eq('id', taskId)
    .select('id');
  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not update task.'));
  }
  if (!data || data.length === 0) {
    throw new Error(
      'Could not update task. It may have been removed or blocked by permissions.'
    );
  }
}

export async function archiveTask(taskId: string, storeDate: string): Promise<void> {
  await updateTask(taskId, { archived_on: storeDate });
}

export async function restoreTask(taskId: string): Promise<void> {
  await updateTask(taskId, { archived_on: null });
}

export async function deleteTask(taskId: string): Promise<void> {
  const { data, error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', taskId)
    .select('id');

  if (error) {
    if (error.code === '23503') {
      throw new Error(
        'This task has completion history and cannot be permanently deleted. Use Archive instead to keep your reports accurate.'
      );
    }
    if (error.code === '42501' || error.message?.toLowerCase().includes('row-level security')) {
      throw new Error(
        'Permanent deletion is not permitted for your account. Use Archive instead.'
      );
    }
    throw new Error(formatSupabaseError(error, 'Could not delete task.'));
  }

  if (!data || data.length === 0) {
    throw new Error(
      'Could not delete task. It may already be removed or blocked by permissions. Use Archive instead.'
    );
  }
}

export async function deleteChecklist(checklistId: string): Promise<void> {
  const { data, error } = await supabase
    .from('checklists')
    .delete()
    .eq('id', checklistId)
    .select('id');

  if (error) {
    if (error.code === '23503') {
      throw new Error(
        'This checklist still has tasks or completion history. Hide it instead, or move/delete its tasks first.'
      );
    }
    if (error.code === '42501' || error.message?.toLowerCase().includes('row-level security')) {
      throw new Error(
        'Permanent deletion is not permitted for your account. Hide the checklist instead.'
      );
    }
    throw new Error(formatSupabaseError(error, 'Could not delete checklist.'));
  }

  if (!data || data.length === 0) {
    throw new Error(
      'Could not delete checklist. It may already be removed or blocked by permissions. Hide it instead.'
    );
  }
}
