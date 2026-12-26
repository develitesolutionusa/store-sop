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

const RECOVERY_FLAG_KEY = 'store_sop_recovery_active';
let recoveryFlowActive = false;

export function hasRecoveryUrlHint(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  return hash.includes('type=recovery') || search.includes('type=recovery');
}

export function getRecoveryUrlError(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = `${window.location.hash.replace(/^#/, '')}&${window.location.search.replace(/^\?/, '')}`;
  const params = new URLSearchParams(raw);
  const errorCode = params.get('error_code');
  const error = params.get('error');
  if (!errorCode && !error) return null;
  if (errorCode === 'otp_expired') {
    return 'That reset link expired or was already used. Request a new code to try again.';
  }
  return 'That reset link is invalid. Request a new code to try again.';
}

export function setRecoveryFlowActive(active: boolean): void {
  recoveryFlowActive = active;
  try {
    if (typeof window !== 'undefined') {
      if (active) {
        window.sessionStorage.setItem(RECOVERY_FLAG_KEY, '1');
      } else {
        window.sessionStorage.removeItem(RECOVERY_FLAG_KEY);
      }
    }
  } catch {
    // Ignore storage failures; in-memory guard still protects the active tab.
  }
}

export function isRecoveryFlowActive(): boolean {
  if (recoveryFlowActive || hasRecoveryUrlHint()) return true;
  try {
    return (
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(RECOVERY_FLAG_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export function hasStoredRecoveryFlag(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(RECOVERY_FLAG_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export const RESET_EMAIL_SENT_MESSAGE =
  'If an account exists for that email, we sent a reset email. Check your inbox and spam folder.';

export async function sendCodeResetEmail(email: string): Promise<{ error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;

  const { error } = await supabase.auth.resetPasswordForEmail(
    normalizedEmail,
    redirectTo ? { redirectTo } : undefined
  );

  if (error) {
    const msg = error.message?.toLowerCase() || '';
    if (
      error.status === 429 ||
      error.code === 'over_request_rate_limit' ||
      error.code === 'over_email_send_rate_limit' ||
      msg.includes('rate limit') ||
      msg.includes('security purposes')
    ) {
      return {
        error: 'Please wait a minute before requesting another verification code.',
      };
    }

    if (
      error.name === 'AuthRetryableFetchError' ||
      msg.includes('failed to fetch') ||
      msg.includes('network request failed')
    ) {
      return {
        error:
          'Network error reaching the verification service. Check your connection and try again.',
      };
    }

    if (
      error.code === 'user_not_found' ||
      msg.includes('user not found') ||
      msg.includes('email not found')
    ) {
      return {};
    }

    console.warn('[auth] resetPasswordForEmail failed:', {
      code: error.code,
      status: error.status,
    });
    return {
      error:
        'Unable to send the verification email right now. Try again shortly or ask your manager to reset your code.',
    };
  }

  return {};
}

export async function verifyCodeResetOtp(params: {
  email: string;
  token: string;
}): Promise<{ error?: string }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const cleanToken = params.token.trim();

  setRecoveryFlowActive(true);
  try {
    const { data, error } = await supabase.auth.verifyOtp({
      email: normalizedEmail,
      token: cleanToken,
      type: 'recovery',
    });

    if (error || !data.session) {
      setRecoveryFlowActive(false);
      const msg = error?.message?.toLowerCase() || '';
      if (
        error?.status === 429 ||
        error?.code === 'over_request_rate_limit' ||
        msg.includes('rate limit')
      ) {
        return {
          error: 'Too many verification attempts. Wait a minute and try again.',
        };
      }
      if (
        error?.name === 'AuthRetryableFetchError' ||
        msg.includes('failed to fetch') ||
        msg.includes('network request failed')
      ) {
        return {
          error:
            'Network error verifying the code. Check your connection and try again.',
        };
      }
      return {
        error: 'That code is invalid or expired. Check your email or request a new code.',
      };
    }

    return {};
  } catch {
    setRecoveryFlowActive(false);
    return {
      error: 'Unable to verify the code right now. Check your connection and try again.',
    };
  }
}

export async function completeCodeReset(
  newCode: string
): Promise<{ error?: string; sessionExpired?: boolean }> {
  const { error } = await supabase.auth.updateUser({ password: newCode });

  if (error) {
    const msg = error.message?.toLowerCase() || '';
    if (error.code === 'same_password' || msg.includes('different from the old')) {
      return { error: 'Choose a different code from your previous one.' };
    }
    if (error.code === 'weak_password' || msg.includes('at least')) {
      return { error: 'Choose a stronger code (at least 6 characters).' };
    }
    if (
      error.status === 401 ||
      error.status === 403 ||
      error.code === 'session_not_found' ||
      msg.includes('session missing') ||
      msg.includes('jwt expired')
    ) {
      await cancelCodeReset();
      return {
        error: 'Your verification expired. Request a new code to try again.',
        sessionExpired: true,
      };
    }
    if (
      error.name === 'AuthRetryableFetchError' ||
      msg.includes('failed to fetch') ||
      msg.includes('network request failed')
    ) {
      return {
        error: 'Network error saving your new code. Check your connection and try again.',
      };
    }
    return { error: 'Could not update your code. Try again.' };
  }

  // Always sign out after recovery so the user passes normal name/email/code/active/company checks.
  await supabase.auth.signOut();
  setRecoveryFlowActive(false);
  return {};
}

export async function cancelCodeReset(): Promise<void> {
  try {
    await supabase.auth.signOut();
  } catch (err) {
    console.warn('[auth] cancelCodeReset signOut warning:', err);
  } finally {
    setRecoveryFlowActive(false);
  }
}

export async function signOut(): Promise<void> {
  setRecoveryFlowActive(false);
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.warn('[auth] signOut warning:', error.message);
  }
}
