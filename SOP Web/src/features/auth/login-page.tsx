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

      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-10 animate-fade-up">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-[1.25fr_420px] lg:gap-14">
          <section className="order-2 lg:order-1">
            <div className="flex items-center gap-3 text-xs font-medium tracking-[0.04em] text-[var(--text-muted)]">
              <span
                aria-hidden="true"
                className="h-px w-7 bg-[#B87A08] dark:bg-[#E8A317]"
              />
              <span>Why teams use Store SOP</span>
            </div>

            <h1 className="mt-4 font-display text-[2.2rem] sm:text-[2.65rem] lg:text-[3.15rem] font-semibold leading-[1.07] tracking-[-0.02em] text-[var(--text-ink)] text-balance max-w-2xl">
              Every shift on time,{' '}
              <span className="italic font-normal text-[#B87A08] dark:text-[#E8A317]">
                zero guesswork.
              </span>
            </h1>

            <p className="mt-4 max-w-[54ch] text-[15px] sm:text-base leading-[1.6] text-[var(--text-muted)]">
              Replace paper clipboards and follow-up calls with a simple daily checklist app built for busy stores, managers, and multi-location owners.
            </p>

            <div className="mt-8 max-w-xl divide-y divide-[var(--border-line)] border-t border-b border-[var(--border-line)]">
              <div className="grid grid-cols-[2.25rem_1fr] gap-3 py-4 items-start">
                <span className="font-display text-base font-medium tabular-nums text-[#B87A08] dark:text-[#E8A317] leading-snug">
                  01
                </span>
                <div>
                  <h2 className="font-sans text-sm font-semibold text-[var(--text-ink)]">
                    Zero missed tasks
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">
                    Opening and closing steps stay visible until every item is completed.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-[2.25rem_1fr] gap-3 py-4 items-start">
                <span className="font-display text-base font-medium tabular-nums text-[#B87A08] dark:text-[#E8A317] leading-snug">
                  02
                </span>
                <div>
                  <h2 className="font-sans text-sm font-semibold text-[var(--text-ink)]">
                    True accountability
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">
                    Server timestamps, photo proof, and notes confirm real completion.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-[2.25rem_1fr] gap-3 py-4 items-start">
                <span className="font-display text-base font-medium tabular-nums text-[#B87A08] dark:text-[#E8A317] leading-snug">
                  03
                </span>
                <div>
                  <h2 className="font-sans text-sm font-semibold text-[var(--text-ink)]">
                    Save manager time
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">
                    Spot overdue or late tasks instantly without chasing staff updates.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-[2.25rem_1fr] gap-3 py-4 items-start">
                <span className="font-display text-base font-medium tabular-nums text-[#B87A08] dark:text-[#E8A317] leading-snug">
                  04
                </span>
                <div>
                  <h2 className="font-sans text-sm font-semibold text-[var(--text-ink)]">
                    Audit-ready anytime
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">
                    Export clean CSV/PDF reports and staff scorecards in one click.
                  </p>
                </div>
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
