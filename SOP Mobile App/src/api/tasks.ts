import { supabase } from '../lib/supabase';
import { parseTimeToStoreMinutes } from '../lib/time';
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
        'This task has completion history linked to it. Run the Supabase permanent-delete SQL once (or use Archive) to remove it.'
      );
    }
    if (error.code === '42501' || error.message?.toLowerCase().includes('row-level security')) {
      throw new Error(
        'Permanent delete is blocked by Supabase security policy. Run the delete-policy SQL in Supabase SQL Editor once.'
      );
    }
    throw new Error(formatSupabaseError(error, 'Could not delete task.'));
  }

  if (!data || data.length === 0) {
    throw new Error(
      'Could not delete task. Permanent delete may be blocked by Supabase security policy (check DELETE policy on tasks).'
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
        'This checklist has tasks or completion history linked to it. Run the Supabase permanent-delete SQL once (or delete its tasks first).'
      );
    }
    if (error.code === '42501' || error.message?.toLowerCase().includes('row-level security')) {
      throw new Error(
        'Permanent delete is blocked by Supabase security policy. Run the delete-policy SQL in Supabase SQL Editor once.'
      );
    }
    throw new Error(formatSupabaseError(error, 'Could not delete checklist.'));
  }

  if (!data || data.length === 0) {
    throw new Error(
      'Could not delete checklist. Permanent delete may be blocked by Supabase security policy (check DELETE policy on checklists).'
    );
  }
}

export function compareTasksByOrder(
  a: Pick<Task, 'sort_order' | 'scheduled_time'>,
  b: Pick<Task, 'sort_order' | 'scheduled_time'>,
  dayCutoffHours: number
): number {
  if (a.sort_order !== b.sort_order) {
    return a.sort_order - b.sort_order;
  }
  return (
    parseTimeToStoreMinutes(a.scheduled_time, dayCutoffHours) -
    parseTimeToStoreMinutes(b.scheduled_time, dayCutoffHours)
  );
}

function buildCopyLabel(base: string, maxLen: number): string {
  const suffix = ' (Copy)';
  const trimmed = base.trim();
  if (trimmed.length + suffix.length <= maxLen) return `${trimmed}${suffix}`;
  return `${trimmed.slice(0, Math.max(1, maxLen - suffix.length)).trimEnd()}${suffix}`;
}

export async function moveChecklist(
  orderedChecklists: Checklist[],
  checklistId: string,
  direction: 'up' | 'down'
): Promise<boolean> {
  const idx = orderedChecklists.findIndex((c) => c.id === checklistId);
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (idx < 0 || targetIdx < 0 || targetIdx >= orderedChecklists.length) return false;

  const next = [...orderedChecklists];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);

  const updates = next
    .map((cl, i) => ({ id: cl.id, oldSort: cl.sort_order, newSort: (i + 1) * 10 }))
    .filter((u) => u.oldSort !== u.newSort);

  await Promise.all(updates.map((u) => updateChecklist(u.id, { sort_order: u.newSort })));
  return true;
}

export async function moveTask(
  orderedTasks: Task[],
  taskId: string,
  direction: 'up' | 'down'
): Promise<boolean> {
  const idx = orderedTasks.findIndex((t) => t.id === taskId);
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (idx < 0 || targetIdx < 0 || targetIdx >= orderedTasks.length) return false;

  const next = [...orderedTasks];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);

  const updates = next
    .map((t, i) => ({ id: t.id, oldSort: t.sort_order, newSort: (i + 1) * 10 }))
    .filter((u) => u.oldSort !== u.newSort);

  await Promise.all(updates.map((u) => updateTask(u.id, { sort_order: u.newSort })));
  return true;
}

export async function duplicateTask(
  source: Task,
  orderedActiveTasks: Task[]
): Promise<Task> {
  const idx = orderedActiveTasks.findIndex((t) => t.id === source.id);
  const insertAt = idx >= 0 ? idx + 1 : orderedActiveTasks.length;
  const copyTitle = buildCopyLabel(source.title, 160);

  const created = await createTask({
    companyId: source.company_id,
    checklistId: source.checklist_id,
    title: copyTitle,
    instructions: source.instructions ?? undefined,
    scheduled_time: source.scheduled_time,
    days_of_week: [...source.days_of_week],
    requires_note: source.requires_note,
    requires_photo: false,
    sort_order: (insertAt + 1) * 10,
  });

  const next = [...orderedActiveTasks];
  next.splice(insertAt, 0, created);

  const updates = next
    .map((t, i) => ({ id: t.id, oldSort: t.sort_order, newSort: (i + 1) * 10 }))
    .filter((u) => u.oldSort !== u.newSort);

  await Promise.all(updates.map((u) => updateTask(u.id, { sort_order: u.newSort })));
  return created;
}

export async function duplicateChecklist(params: {
  source: Checklist;
  orderedChecklists: Checklist[];
  activeTasksInOrder: Task[];
}): Promise<{ checklist: Checklist; copiedTaskCount: number }> {
  const { source, orderedChecklists, activeTasksInOrder } = params;
  const idx = orderedChecklists.findIndex((c) => c.id === source.id);
  const insertAt = idx >= 0 ? idx + 1 : orderedChecklists.length;
  const copyName = buildCopyLabel(source.name, 80);

  const createdChecklist = await createChecklist({
    companyId: source.company_id,
    name: copyName,
    sortOrder: (insertAt + 1) * 10,
  });

  const nextChecklists = [...orderedChecklists];
  nextChecklists.splice(insertAt, 0, createdChecklist);
  const checklistUpdates = nextChecklists
    .map((c, i) => ({ id: c.id, oldSort: c.sort_order, newSort: (i + 1) * 10 }))
    .filter((u) => u.oldSort !== u.newSort);

  await Promise.all(
    checklistUpdates.map((u) => updateChecklist(u.id, { sort_order: u.newSort }))
  );

  let copiedTaskCount = 0;
  if (activeTasksInOrder.length > 0) {
    const rows = activeTasksInOrder.map((t, i) => ({
      company_id: source.company_id,
      checklist_id: createdChecklist.id,
      title: t.title,
      instructions: t.instructions || null,
      scheduled_time: t.scheduled_time,
      days_of_week: [...t.days_of_week],
      requires_note: t.requires_note,
      requires_photo: false,
      sort_order: (i + 1) * 10,
    }));

    const { error } = await supabase.from('tasks').insert(rows);
    if (error) {
      throw new Error(
        formatSupabaseError(
          error,
          `Created "${copyName}", but could not copy all tasks into it.`
        )
      );
    }
    copiedTaskCount = rows.length;
  }

  return { checklist: createdChecklist, copiedTaskCount };
}
