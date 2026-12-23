import { supabase } from '../lib/supabase';
import type {
  AuditLog,
  Company,
  CompanyStatus,
  Plan,
  PlatformOverviewRow,
  Profile,
} from '../types/domain';
import { extractFunctionError, formatSupabaseError } from './errors';

export async function fetchAllCompanies(): Promise<Company[]> {
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load companies.'));
  }
  return (data ?? []) as Company[];
}

export async function fetchAllAdminProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('role', 'admin');

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load admin profiles.'));
  }
  return (data ?? []) as Profile[];
}

export async function fetchPlatformOverview(): Promise<PlatformOverviewRow[]> {
  const { data, error } = await supabase.rpc('platform_overview');
  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load platform overview metrics.'));
  }
  return (data ?? []) as PlatformOverviewRow[];
}

export async function createCompany(params: {
  name: string;
  admin_email: string;
  plan: Plan;
}): Promise<{ company: Company; admin_code: string }> {
  const { data, error } = await supabase.functions.invoke('manage', {
    body: {
      action: 'create_company',
      name: params.name.trim(),
      admin_email: params.admin_email.trim(),
      plan: params.plan,
    },
  });

  if (error) {
    throw new Error(
      await extractFunctionError(
        error,
        'Could not create company. Check if the admin email is already used.'
      )
    );
  }
  if (data?.error) throw new Error(data.error);
  return data as { company: Company; admin_code: string };
}

export async function updateCompany(
  companyId: string,
  patch: Partial<Pick<Company, 'name' | 'plan' | 'status' | 'timezone'>>
): Promise<Company> {
  const { data, error } = await supabase
    .from('companies')
    .update(patch)
    .eq('id', companyId)
    .select('*')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not update company.'));
  }
  return data as Company;
}

export async function setCompanyStatus(
  companyId: string,
  status: CompanyStatus
): Promise<Company> {
  return updateCompany(companyId, { status });
}

export async function fetchPlatformAuditLog(limit = 100): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select('*')
    .is('company_id', null)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load platform activity.'));
  }
  return (data ?? []) as AuditLog[];
}
