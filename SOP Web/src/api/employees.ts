import { supabase } from '@/src/lib/supabase';
import { extractFunctionError, formatSupabaseError } from '@/src/api/errors';
import type { Profile } from '@/src/types/domain';

export async function fetchCompanyEmployees(companyId: string): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('company_id', companyId)
    .eq('role', 'employee')
    .order('is_active', { ascending: false })
    .order('full_name', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load staff directory.'));
  }
  return (data ?? []) as Profile[];
}

export async function createEmployee(params: {
  full_name: string;
  email: string;
}): Promise<{ user_id: string; code: string }> {
  const { data, error } = await supabase.functions.invoke('manage', {
    body: {
      action: 'create_employee',
      full_name: params.full_name.trim(),
      email: params.email.trim(),
    },
  });

  if (error) {
    throw new Error(
      await extractFunctionError(error, 'Could not add employee. The email may already be in use.')
    );
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data as { user_id: string; code: string };
}

export async function updateEmployee(params: {
  user_id: string;
  full_name: string;
  email: string;
}): Promise<void> {
  const { data, error } = await supabase.functions.invoke('manage', {
    body: {
      action: 'update_employee',
      user_id: params.user_id,
      full_name: params.full_name.trim(),
      email: params.email.trim(),
    },
  });

  if (error) {
    throw new Error(
      await extractFunctionError(error, 'Could not update employee details.')
    );
  }
  if (data?.error) {
    throw new Error(data.error);
  }
}

export async function setEmployeeActive(params: {
  user_id: string;
  is_active: boolean;
}): Promise<void> {
  const { data, error } = await supabase.functions.invoke('manage', {
    body: {
      action: 'set_active',
      user_id: params.user_id,
      is_active: params.is_active,
    },
  });

  if (error) {
    throw new Error(
      await extractFunctionError(error, 'Could not change employee status.')
    );
  }
  if (data?.error) {
    throw new Error(data.error);
  }
}

export async function resetUserCode(userId: string): Promise<{ code: string }> {
  const { data, error } = await supabase.functions.invoke('manage', {
    body: {
      action: 'reset_code',
      user_id: userId,
    },
  });

  if (error) {
    throw new Error(await extractFunctionError(error, 'Could not issue a new code.'));
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data as { code: string };
}
