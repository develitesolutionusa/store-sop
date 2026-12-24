import { supabase } from '../lib/supabase';
import type { Checklist, Task, TaskCompletion } from '../types/domain';
import { formatSupabaseError } from './errors';

export interface BoardData {
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
}

export async function fetchBoardData(
  companyId: string,
  storeDate: string,
  includeInactiveChecklists = false
): Promise<BoardData> {
  let checklistsQuery = supabase
    .from('checklists')
    .select('*')
    .eq('company_id', companyId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (!includeInactiveChecklists) {
    checklistsQuery = checklistsQuery.eq('is_active', true);
  }

  const [checklistsRes, tasksRes, completionsRes] = await Promise.all([
    checklistsQuery,
    supabase
      .from('tasks')
      .select('*')
      .eq('company_id', companyId)
      .order('scheduled_time', { ascending: true })
      .order('sort_order', { ascending: true }),
    supabase
      .from('task_completions')
      .select('*')
      .eq('company_id', companyId)
      .eq('store_date', storeDate)
      .is('undone_at', null),
  ]);

  if (checklistsRes.error) {
    throw new Error(formatSupabaseError(checklistsRes.error, 'Could not load checklists.'));
  }
  if (tasksRes.error) {
    throw new Error(formatSupabaseError(tasksRes.error, 'Could not load tasks.'));
  }
  if (completionsRes.error) {
    throw new Error(formatSupabaseError(completionsRes.error, 'Could not load completions.'));
  }

  return {
    checklists: (checklistsRes.data ?? []) as Checklist[],
    tasks: (tasksRes.data ?? []) as Task[],
    completions: (completionsRes.data ?? []) as TaskCompletion[],
  };
}

export async function recordCompletion(params: {
  taskId: string;
  note?: string | null;
  photoPath?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc('record_completion', {
    p_task_id: params.taskId,
    p_note: params.note?.trim() || null,
    p_photo_path: params.photoPath || null,
  });

  if (error) {
    if (error.code === '23505') {
      throw new Error('Already marked done today. Refreshing the checklist.');
    }
    throw new Error(formatSupabaseError(error, 'Could not mark task done. Please try again.'));
  }
}

export async function undoCompletion(completionId: string): Promise<void> {
  const { error } = await supabase.rpc('undo_completion', {
    p_completion_id: completionId,
  });
  if (error) {
    throw new Error(
      formatSupabaseError(error, 'Could not undo check-off. The undo window may have expired.')
    );
  }
}

export async function fetchEmployeeHistory(
  userId: string,
  limit = 40
): Promise<TaskCompletion[]> {
  const { data, error } = await supabase
    .from('task_completions')
    .select('*')
    .eq('completed_by', userId)
    .is('undone_at', null)
    .order('completed_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load your work history.'));
  }
  return (data ?? []) as TaskCompletion[];
}

export async function fetchEmployeeSummaryStats(
  userId: string,
  graceMinutes: number
): Promise<{ total: number; onTimePct: number; lateCount: number }> {
  const pageSize = 1000;
  let total = 0;
  let lateCount = 0;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('task_completions')
      .select('minutes_after_scheduled')
      .eq('completed_by', userId)
      .is('undone_at', null)
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(formatSupabaseError(error, 'Could not load summary stats.'));
    }
    const rows = (data ?? []) as Array<{ minutes_after_scheduled: number }>;
    total += rows.length;
    lateCount += rows.filter((r) => r.minutes_after_scheduled > graceMinutes).length;
    if (rows.length < pageSize) break;
  }

  if (total === 0) return { total: 0, onTimePct: 100, lateCount: 0 };
  return {
    total,
    onTimePct: Math.round(((total - lateCount) / total) * 100),
    lateCount,
  };
}
