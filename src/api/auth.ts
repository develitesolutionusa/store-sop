import { supabase } from '@/src/lib/supabase';
import type { UserContext } from '@/src/types/domain';

export const GENERIC_LOGIN_ERROR =
  "Name, email and code don't match. Check with your manager.";

export interface SignInResult {
  context?: UserContext;
  error?: string;
  lockoutTrigger?: boolean;
}

function normalizeContext(data: unknown): UserContext | null {
  if (!data) return null;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  const candidate = row as Record<string, unknown>;
  const userId = candidate.user_id ?? candidate.id;
  if (!userId || !candidate.role) {
    console.warn('[auth] Unexpected my_context payload keys:', Object.keys(candidate));
    return null;
  }
  return {
    ...(candidate as unknown as UserContext),
    user_id: String(userId),
  };
}

function isNameMatchTrue(data: unknown): boolean {
  if (data === true) return true;
  if (Array.isArray(data) && data[0] && typeof data[0] === 'object') {
    return (data[0] as { check_login_name?: unknown }).check_login_name === true;
  }
  return false;
}

export async function fetchMyContext(): Promise<{
  context: UserContext | null;
  error?: string;
}> {
  const { data, error } = await supabase.rpc('my_context');
  if (error) {
    return { context: null, error: error.message };
  }
  return { context: normalizeContext(data) };
}

export async function signInWithCredentials(params: {
  fullName: string;
  email: string;
  code: string;
}): Promise<SignInResult> {
  const { fullName, email, code } = params;

  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password: code,
  });

  if (authError) {
    const msg = authError.message?.toLowerCase() || '';
    console.warn('[auth] signInWithPassword failed:', {
      code: authError.code,
      status: authError.status,
      message: authError.message,
    });

    if (authError.code === 'email_not_confirmed' || msg.includes('not confirmed')) {
      return {
        error:
          'This account email is not confirmed yet. In Supabase → Authentication → Users, open the ••• menu for this user and confirm it (or delete and recreate with Auto Confirm User checked).',
        lockoutTrigger: false,
      };
    }

    if (authError.status === 429 || authError.code === 'over_request_rate_limit') {
      return {
        error: 'Too many sign-in attempts on the server. Wait a minute and try again.',
        lockoutTrigger: false,
      };
    }

    if (authError.name === 'AuthRetryableFetchError' || msg.includes('failed to fetch')) {
      return {
        error: 'Network error reaching the sign-in service. Check your connection and try again.',
        lockoutTrigger: false,
      };
    }

    return { error: GENERIC_LOGIN_ERROR, lockoutTrigger: true };
  }

  if (!authData.session) {
    console.warn('[auth] signInWithPassword resolved without a session');
    return { error: GENERIC_LOGIN_ERROR, lockoutTrigger: false };
  }

  const { data: nameMatches, error: nameError } = await supabase.rpc(
    'check_login_name',
    { p_name: fullName.trim() }
  );

  const { context, error: ctxError } = await fetchMyContext();

  if (ctxError) {
    console.warn('[auth] my_context RPC failed:', ctxError);
  }

  if (!ctxError && !context) {
    console.warn('[auth] Signed in user has no profile row returned by my_context()');
    await supabase.auth.signOut();
    return {
      error:
        'This user exists in Supabase Auth, but has no Store SOP profile row. Only husbantech08@gmail.com gets a Super admin profile automatically—Admin and Employee accounts must be created inside the app after signing in as Super admin.',
      lockoutTrigger: false,
    };
  }

  if (nameError || !isNameMatchTrue(nameMatches)) {
    console.warn(
      '[auth] check_login_name failed:',
      nameError ? nameError.message : `returned ${JSON.stringify(nameMatches)}`
    );
    await supabase.auth.signOut();
    return { error: GENERIC_LOGIN_ERROR, lockoutTrigger: true };
  }

  if (ctxError || !context) {
    await supabase.auth.signOut();
    return { error: GENERIC_LOGIN_ERROR, lockoutTrigger: false };
  }

  if (!context.is_active) {
    console.warn('[auth] Account deactivated:', context.user_id);
    await supabase.auth.signOut();
    return {
      error: 'This account is turned off. Please contact your manager.',
      lockoutTrigger: false,
    };
  }

  if (context.company && context.company.status === 'paused') {
    console.warn('[auth] Company subscription paused:', context.company.id);
    await supabase.auth.signOut();
    return {
      error: "This company's subscription is paused.",
      lockoutTrigger: false,
    };
  }

  return { context };
}

export async function updateMyCode(newCode: string): Promise<{ error?: string }> {
  const { error } = await supabase.auth.updateUser({ password: newCode });
  if (error) {
    console.warn('[auth] updateUser password failed:', error.message);
    return { error: error.message || 'Could not update your code. Try again.' };
  }
  return {};
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.warn('[auth] signOut warning:', error.message);
  }
}
