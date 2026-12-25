import { supabase } from '@/src/lib/supabase';
import { formatSupabaseError } from '@/src/api/errors';
import type { AuditLog, Company, TaskCompletion } from '@/src/types/domain';

export async function fetchCompletionsRange(
  companyId: string,
  fromDate: string,
  toDate: string
): Promise<TaskCompletion[]> {
  const pageSize = 1000;
  const allRows: TaskCompletion[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('task_completions')
      .select('*')
      .eq('company_id', companyId)
      .gte('store_date', fromDate)
      .lte('store_date', toDate)
      .is('undone_at', null)
      .order('store_date', { ascending: false })
      .order('completed_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(formatSupabaseError(error, 'Could not load completions for reports.'));
    }
    const page = (data ?? []) as TaskCompletion[];
    allRows.push(...page);
    if (page.length < pageSize) break;
  }

  return allRows;
}

export async function fetchCompanyAuditLog(
  companyId: string,
  limit = 100
): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select('*')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load audit log.'));
  }
  return (data ?? []) as AuditLog[];
}

export async function fetchCompanyProfilesMap(
  companyId: string
): Promise<Record<string, string>> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name')
    .eq('company_id', companyId);

  if (error) return {};
  const map: Record<string, string> = {};
  for (const row of (data ?? []) as Array<{ id: string; full_name: string }>) {
    map[row.id] = row.full_name;
  }
  return map;
}

export async function updateCompanySettings(
  companyId: string,
  patch: Pick<
    Company,
    'timezone' | 'grace_minutes' | 'undo_minutes' | 'day_cutoff_hours' | 'notice'
  >
): Promise<Company> {
  const { data, error } = await supabase
    .from('companies')
    .update({
      timezone: patch.timezone,
      grace_minutes: patch.grace_minutes,
      undo_minutes: patch.undo_minutes,
      day_cutoff_hours: patch.day_cutoff_hours,
      notice: patch.notice?.trim() || null,
    })
    .eq('id', companyId)
    .select('*')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not save company settings.'));
  }
  return data as Company;
}
