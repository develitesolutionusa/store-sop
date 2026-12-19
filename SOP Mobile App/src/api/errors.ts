export async function extractFunctionError(
  error: unknown,
  fallbackMessage: string
): Promise<string> {
  if (!error || typeof error !== 'object') return fallbackMessage;
  const errObj = error as { message?: string; context?: unknown };
  if (errObj.context && typeof (errObj.context as Response).clone === 'function') {
    try {
      const cloned = (errObj.context as Response).clone();
      const body = (await cloned.json()) as { error?: string; message?: string };
      if (body?.error) return body.error;
      if (body?.message) return body.message;
    } catch {
      // Ignore JSON parse errors and fall back
    }
  }
  if (errObj.message && !errObj.message.includes('non-2xx status code')) {
    return errObj.message;
  }
  return fallbackMessage;
}

export function formatSupabaseError(error: unknown, fallback: string): string {
  if (!error || typeof error !== 'object') return fallback;
  const e = error as { code?: string; message?: string };
  if (e.code === '23505') {
    return 'This record already exists. Refresh and try again.';
  }
  if (e.code === '42501' || e.message?.toLowerCase().includes('row-level security')) {
    return 'You do not have permission to perform this action, or your company subscription is paused.';
  }
  if (
    e.message?.toLowerCase().includes('failed to fetch') ||
    e.message?.toLowerCase().includes('network request failed')
  ) {
    return 'Network connection error. Check your internet and try again.';
  }
  return e.message || fallback;
}
