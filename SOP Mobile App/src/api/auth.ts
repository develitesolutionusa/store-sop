import { supabase } from '../lib/supabase';
import type { UserContext } from '../types/domain';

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
  if (!userId || !candidate.role) return null;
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
    if (authError.code === 'email_not_confirmed' || msg.includes('not confirmed')) {
      return {
        error:
          'This account email is not confirmed yet. Confirm it in Supabase Authentication → Users.',
        lockoutTrigger: false,
      };
    }
    if (authError.status === 429 || authError.code === 'over_request_rate_limit') {
      return {
        error: 'Too many sign-in attempts. Wait a minute and try again.',
        lockoutTrigger: false,
      };
    }
    if (
      authError.name === 'AuthRetryableFetchError' ||
      msg.includes('failed to fetch') ||
      msg.includes('network request failed')
    ) {
      return {
        error: 'Network error reaching the sign-in service. Check your connection.',
        lockoutTrigger: false,
      };
    }
    return { error: GENERIC_LOGIN_ERROR, lockoutTrigger: true };
  }

  if (!authData.session) {
    return { error: GENERIC_LOGIN_ERROR, lockoutTrigger: false };
  }

  const { data: nameMatches, error: nameError } = await supabase.rpc('check_login_name', {
    p_name: fullName.trim(),
  });
  const { context, error: ctxError } = await fetchMyContext();

  if (!ctxError && !context) {
    await supabase.auth.signOut();
    return {
      error:
        'This account exists in Supabase Auth, but has no Store SOP profile. Admin and Employee accounts must be created inside the app.',
      lockoutTrigger: false,
    };
  }

  if (nameError || !isNameMatchTrue(nameMatches)) {
    await supabase.auth.signOut();
    return { error: GENERIC_LOGIN_ERROR, lockoutTrigger: true };
  }

  if (ctxError || !context) {
    await supabase.auth.signOut();
    return { error: GENERIC_LOGIN_ERROR, lockoutTrigger: false };
  }

  if (!context.is_active) {
    await supabase.auth.signOut();
    return {
      error: 'This account is turned off. Please contact your manager.',
      lockoutTrigger: false,
    };
  }

  if (context.company && context.company.status === 'paused') {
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
    return { error: error.message || 'Could not update your code. Try again.' };
  }
  return {};
}

let recoveryFlowActive = false;

export function setRecoveryFlowActive(active: boolean): void {
  recoveryFlowActive = active;
}

export function isRecoveryFlowActive(): boolean {
  return recoveryFlowActive;
}

export const RESET_EMAIL_SENT_MESSAGE =
  'If an account exists for that email, we sent a verification code. Check your inbox and spam folder.';

export async function sendCodeResetEmail(email: string): Promise<{ error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail);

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
        error: 'Network error reaching the verification service. Check your connection.',
      };
    }

    if (
      error.code === 'user_not_found' ||
      msg.includes('user not found') ||
      msg.includes('email not found')
    ) {
      return {};
    }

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
          error: 'Network error verifying the code. Check your connection and try again.',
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
  } finally {
    setRecoveryFlowActive(false);
  }
}

export async function signOut(): Promise<void> {
  setRecoveryFlowActive(false);
  await supabase.auth.signOut();
}
