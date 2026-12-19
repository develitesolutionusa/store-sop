import React, { useEffect, useState } from 'react';
import { AlertCircle, Moon, Sun, Lock } from 'lucide-react';
import { signInWithCredentials } from '@/src/api/auth';
import { signInSchema } from '@/src/lib/schemas';
import { LogoMark } from '@/src/components/ui/logo-mark';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { PWAInstallButton } from '@/src/components/ui/pwa-install-button';
import type { UserContext } from '@/src/types/domain';

const LOCKOUT_KEY = 'store_sop_login_lockout';
const ATTEMPTS_KEY = 'store_sop_login_attempts';
const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60;

export function LoginPage({
  forcedMessage,
  onClearForcedMessage,
  onSignedIn,
  isDark,
  onToggleTheme,
}: {
  forcedMessage: string | null;
  onClearForcedMessage: () => void;
  onSignedIn: (ctx: UserContext) => void;
  isDark: boolean;
  onToggleTheme: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(forcedMessage);

  const [lockSecondsLeft, setLockSecondsLeft] = useState<number>(() => {
    const until = Number(window.sessionStorage.getItem(LOCKOUT_KEY) || 0);
    const remaining = Math.ceil((until - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  });

  useEffect(() => {
    if (forcedMessage) {
      setErrorMsg(forcedMessage);
    }
  }, [forcedMessage]);

  useEffect(() => {
    if (lockSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      const until = Number(window.sessionStorage.getItem(LOCKOUT_KEY) || 0);
      const remaining = Math.ceil((until - Date.now()) / 1000);
      if (remaining <= 0) {
        window.sessionStorage.removeItem(LOCKOUT_KEY);
        window.sessionStorage.removeItem(ATTEMPTS_KEY);
        setLockSecondsLeft(0);
      } else {
        setLockSecondsLeft(remaining);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [lockSecondsLeft]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearForcedMessage();

    if (lockSecondsLeft > 0) return;

    const parsed = signInSchema.safeParse({ fullName, email, code });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check your sign-in details.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const result = await signInWithCredentials(parsed.data);
      if (result.context) {
        window.sessionStorage.removeItem(ATTEMPTS_KEY);
        window.sessionStorage.removeItem(LOCKOUT_KEY);
        onSignedIn(result.context);
        return;
      }

      setErrorMsg(result.error || "Name, email and code don't match. Check with your manager.");

      if (result.lockoutTrigger) {
        const nextAttempts =
          Number(window.sessionStorage.getItem(ATTEMPTS_KEY) || 0) + 1;
        window.sessionStorage.setItem(ATTEMPTS_KEY, String(nextAttempts));
        if (nextAttempts >= MAX_ATTEMPTS) {
          const until = Date.now() + LOCKOUT_SECONDS * 1000;
          window.sessionStorage.setItem(LOCKOUT_KEY, String(until));
          setLockSecondsLeft(LOCKOUT_SECONDS);
        }
      }
    } catch (err) {
      console.error('[login] Unexpected sign-in error:', err);
      setErrorMsg('Unable to reach the sign-in service. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[var(--border-line)] bg-[var(--bg-card)]/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <LogoMark size="md" />
            <span className="font-display text-lg font-semibold text-[var(--text-ink)] whitespace-nowrap shrink-0">
              Store SOP
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--text-ink)] hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12 animate-fade-up">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-[1.1fr_440px] lg:gap-16">
          <section className="order-2 lg:order-1 max-w-xl">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Restaurant &amp; Retail Shift Operations
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold leading-[1.12] text-[var(--text-ink)] text-balance">
              Opening &amp; closing shifts, verified in real time.
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[var(--text-muted)]">
              Give counter staff one-tap daily checklists, catch overdue tasks early, and export clean compliance logs for every location.
            </p>

            <div className="mt-8 divide-y divide-[var(--border-line)] border-t border-b border-[var(--border-line)]">
              <div className="py-4">
                <h2 className="font-sans text-sm font-semibold text-[var(--text-ink)]">
                  01. One-tap counter execution
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Staff tap tasks done with optional photo proof and notes while server timestamps keep every shift honest.
                </p>
              </div>
              <div className="py-4">
                <h2 className="font-sans text-sm font-semibold text-[var(--text-ink)]">
                  02. Store-day cutoff &amp; late alerts
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Late-night closing tasks after midnight stay on the right business day with live overdue visibility for managers.
                </p>
              </div>
              <div className="py-4">
                <h2 className="font-sans text-sm font-semibold text-[var(--text-ink)]">
                  03. Instant CSV &amp; PDF reports
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Review staff scorecards, audit logs, and multi-day reports across teams in seconds.
                </p>
              </div>
            </div>
          </section>

          <section className="order-1 lg:order-2 w-full">
            <Card padding="lg" style={{ boxShadow: 'var(--shadow-elevated)' }}>
              <div className="mb-6">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-ink)] text-balance">
                  Sign in to your workspace
                </h2>
                <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                  Enter your full name, email, and the sign-in code from your manager.
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-[12px] border border-[#C0392B]/35 bg-[#C0392B]/10 p-3.5 text-sm text-[#A32D21] dark:text-[#F68478]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {lockSecondsLeft > 0 && (
                <div
                  role="status"
                  className="mb-5 flex items-center gap-2.5 rounded-[12px] border border-[#D9822B]/35 bg-[#D9822B]/12 p-3.5 text-sm font-medium text-[#B36416] dark:text-[#F5B06C] tabular-nums"
                >
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>Too many attempts. Try again in {lockSecondsLeft}s.</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-full-name"
                    className="block text-sm font-medium text-[var(--text-ink)]"
                  >
                    Full name
                  </label>
                  <input
                    id="login-full-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ali Khan"
                    className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-paper)]/55 dark:bg-[var(--bg-secondary)] px-3.5 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-medium text-[var(--text-ink)]"
                  >
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@store.com"
                    className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-paper)]/55 dark:bg-[var(--bg-secondary)] px-3.5 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-code"
                    className="block text-sm font-medium text-[var(--text-ink)]"
                  >
                    Code
                  </label>
                  <input
                    id="login-code"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="6-digit or personal code"
                    className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-paper)]/55 dark:bg-[var(--bg-secondary)] px-3.5 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  loading={submitting}
                  disabled={lockSecondsLeft > 0}
                  className="w-full mt-2"
                >
                  Sign in
                </Button>
              </form>
            </Card>
          </section>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 text-xs text-[var(--text-muted)]">
        Store SOP · Opening &amp; Closing Shift Management
      </footer>
    </div>
  );
}
