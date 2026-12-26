import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from 'lucide-react';
import {
  RESET_EMAIL_SENT_MESSAGE,
  cancelCodeReset,
  completeCodeReset,
  sendCodeResetEmail,
  signInWithCredentials,
  verifyCodeResetOtp,
} from '@/src/api/auth';
import {
  changeCodeSchema,
  resetEmailSchema,
  signInSchema,
  verifyResetOtpSchema,
} from '@/src/lib/schemas';
import { LogoMark } from '@/src/components/ui/logo-mark';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { PWAInstallButton } from '@/src/components/ui/pwa-install-button';
import type { UserContext } from '@/src/types/domain';

const LOCKOUT_KEY = 'store_sop_login_lockout';
const ATTEMPTS_KEY = 'store_sop_login_attempts';
const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60;

const RESEND_COOLDOWN_SECONDS = 60;
type ForgotStep = 'email' | 'otp' | 'new_code';

export function LoginPage({
  forcedMessage,
  recoveryMode = false,
  onClearForcedMessage,
  onClearRecoveryMode,
  onSignedIn,
}: {
  forcedMessage: string | null;
  recoveryMode?: boolean;
  onClearForcedMessage: () => void;
  onClearRecoveryMode?: () => void;
  onSignedIn: (ctx: UserContext) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(forcedMessage);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [forgotStep, setForgotStep] = useState<ForgotStep | null>(() =>
    recoveryMode ? 'new_code' : null
  );
  const [resetEmail, setResetEmail] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [showNewCode, setShowNewCode] = useState(false);
  const [showConfirmCode, setShowConfirmCode] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetInfo, setResetInfo] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [showOtpInput, setShowOtpInput] = useState(false);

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
    if (recoveryMode) {
      setForgotStep('new_code');
      setResetError(null);
      setResetInfo('Email verified. Choose a new sign-in code.');
      setSuccessMsg(null);
      setErrorMsg(null);
    }
  }, [recoveryMode]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const id = window.setInterval(() => {
      setResendSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendSeconds]);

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

  const openForgotFlow = () => {
    onClearForcedMessage();
    setErrorMsg(null);
    setSuccessMsg(null);
    setResetError(null);
    setResetInfo(null);
    setOtpToken('');
    setNewCode('');
    setConfirmCode('');
    setShowNewCode(false);
    setShowConfirmCode(false);
    setShowOtpInput(false);
    setResetEmail(email.trim());
    setForgotStep('email');
  };

  const exitForgotFlow = async (shouldSignOut: boolean) => {
    if (shouldSignOut) {
      await cancelCodeReset();
      onClearRecoveryMode?.();
    }
    setForgotStep(null);
    setResetError(null);
    setResetInfo(null);
    setOtpToken('');
    setNewCode('');
    setConfirmCode('');
    setShowNewCode(false);
    setShowConfirmCode(false);
    setShowOtpInput(false);
  };

  const handleSendResetEmail = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (resendSeconds > 0 || resetBusy) return;

    const parsed = resetEmailSchema.safeParse({ email: resetEmail });
    if (!parsed.success) {
      setResetError(parsed.error.issues[0]?.message || 'Enter a valid email address.');
      return;
    }

    setResetBusy(true);
    setResetError(null);
    setResetInfo(null);
    try {
      const res = await sendCodeResetEmail(parsed.data.email);
      if (res.error) {
        setResetError(res.error);
        return;
      }
      setResetEmail(parsed.data.email);
      setOtpToken('');
      setShowOtpInput(false);
      setResendSeconds(RESEND_COOLDOWN_SECONDS);
      setResetInfo(RESET_EMAIL_SENT_MESSAGE);
      setForgotStep('otp');
    } finally {
      setResetBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetBusy) return;

    const parsedEmail = resetEmailSchema.safeParse({ email: resetEmail });
    if (!parsedEmail.success) {
      setForgotStep('email');
      setResetError('Enter a valid email address first.');
      return;
    }

    const parsedOtp = verifyResetOtpSchema.safeParse({ token: otpToken });
    if (!parsedOtp.success) {
      setResetError(
        parsedOtp.error.issues[0]?.message ||
          'Enter the 6- to 8-digit verification code from your email.'
      );
      return;
    }

    setResetBusy(true);
    setResetError(null);
    try {
      const res = await verifyCodeResetOtp({
        email: parsedEmail.data.email,
        token: parsedOtp.data.token,
      });
      if (res.error) {
        setResetError(res.error);
        return;
      }
      setOtpToken('');
      setNewCode('');
      setConfirmCode('');
      setResetInfo('Email verified. Choose a new sign-in code.');
      setForgotStep('new_code');
    } finally {
      setResetBusy(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetBusy) return;

    const parsed = changeCodeSchema.safeParse({ newCode, confirmCode });
    if (!parsed.success) {
      setResetError(parsed.error.issues[0]?.message || 'Check your new sign-in code.');
      return;
    }

    setResetBusy(true);
    setResetError(null);
    try {
      const res = await completeCodeReset(parsed.data.newCode);
      if (res.error) {
        if (res.sessionExpired) {
          onClearRecoveryMode?.();
          setResetInfo(null);
          setNewCode('');
          setConfirmCode('');
          setForgotStep('email');
        }
        setResetError(res.error);
        return;
      }

      onClearRecoveryMode?.();
      if (resetEmail.trim()) {
        setEmail(resetEmail.trim().toLowerCase());
      }
      setCode('');
      setShowCode(false);
      setForgotStep(null);
      setResetInfo(null);
      setResetError(null);
      setOtpToken('');
      setNewCode('');
      setConfirmCode('');
      setShowNewCode(false);
      setShowConfirmCode(false);
      setResendSeconds(0);
      setErrorMsg(null);
      onClearForcedMessage();
      setSuccessMsg(
        'Your sign-in code has been updated. Sign in with your name, email, and new code.'
      );
    } finally {
      setResetBusy(false);
    }
  };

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
    setSuccessMsg(null);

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
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-10 animate-fade-up">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-[1.25fr_420px] lg:gap-14">
          <section className="hidden lg:block lg:order-1">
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
                    Server timestamps and notes confirm real completion.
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

          <section className="order-1 lg:order-2 w-full max-w-[440px] mx-auto lg:max-w-none lg:mx-0">
            <Card padding="lg" style={{ boxShadow: 'var(--shadow-elevated)' }}>
              {forgotStep ? (
                <div>
                  <div className="mb-5">
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] mb-2">
                      <span
                        className={
                          forgotStep === 'email'
                            ? 'text-[#B36416] dark:text-[#F2BC4B] font-semibold'
                            : ''
                        }
                      >
                        1 Email
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          forgotStep === 'otp'
                            ? 'text-[#B36416] dark:text-[#F2BC4B] font-semibold'
                            : ''
                        }
                      >
                        2 Verify
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          forgotStep === 'new_code'
                            ? 'text-[#B36416] dark:text-[#F2BC4B] font-semibold'
                            : ''
                        }
                      >
                        3 New code
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-[var(--text-ink)] text-balance">
                      {forgotStep === 'email'
                        ? 'Reset your sign-in code'
                        : forgotStep === 'otp'
                          ? 'Check your email'
                          : 'Choose a new code'}
                    </h2>
                    <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                      {forgotStep === 'email'
                        ? 'Enter your account email and we will send you a password reset email.'
                        : forgotStep === 'otp'
                          ? 'Click the Reset password link in your email to choose a new code.'
                          : 'Create a new sign-in code (at least 6 characters). You will sign in again right after.'}
                    </p>
                  </div>

                  {resetError && (
                    <div
                      role="alert"
                      className="mb-4 flex items-start gap-2.5 rounded-[12px] border border-[#C0392B]/35 bg-[#C0392B]/10 p-3.5 text-sm text-[#A32D21] dark:text-[#F68478]"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{resetError}</span>
                    </div>
                  )}

                  {resetInfo && (
                    <div
                      role="status"
                      className="mb-4 flex items-start gap-2.5 rounded-[12px] border border-[#2D8A56]/35 bg-[#2D8A56]/10 p-3.5 text-sm text-[#1F6A40] dark:text-[#7CD6A2]"
                    >
                      {forgotStep === 'otp' ? (
                        <Mail className="h-4 w-4 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      )}
                      <span>{resetInfo}</span>
                    </div>
                  )}

                  {forgotStep === 'email' && (
                    <form onSubmit={handleSendResetEmail} className="space-y-4" noValidate>
                      <div>
                        <label
                          htmlFor="reset-email"
                          className="block text-sm font-medium text-[var(--text-ink)]"
                        >
                          Account email
                        </label>
                        <input
                          id="reset-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="you@store.com"
                          className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-paper)]/55 dark:bg-[var(--bg-secondary)] px-3.5 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                        />
                      </div>

                      <Button
                        type="submit"
                        size="lg"
                        loading={resetBusy}
                        disabled={resendSeconds > 0}
                        className="w-full"
                      >
                        {resendSeconds > 0
                          ? `Wait ${resendSeconds}s to send again`
                          : 'Send reset email'}
                      </Button>

                      <div className="pt-1 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void exitForgotFlow(false)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          Back to sign in
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                        Managers can also reset an employee code from the{' '}
                        <strong className="font-semibold text-[var(--text-ink)]">Employees</strong>{' '}
                        tab.
                      </p>
                    </form>
                  )}

                  {forgotStep === 'otp' && (
                    <div className="space-y-4">
                      <p className="rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-secondary)]/60 p-3.5 text-xs leading-relaxed text-[var(--text-muted)]">
                        Open the latest email sent to{' '}
                        <strong className="font-semibold text-[var(--text-ink)]">{resetEmail}</strong>{' '}
                        and click <strong className="font-semibold text-[var(--text-ink)]">Reset password</strong>. It will bring you straight back here to set your new code.
                      </p>

                      {!showOtpInput ? (
                        <button
                          type="button"
                          onClick={() => {
                            setResetError(null);
                            setShowOtpInput(true);
                          }}
                          className="text-xs font-medium text-[#B36416] hover:underline dark:text-[#F2BC4B] cursor-pointer"
                        >
                          Received a 6- to 8-digit code instead? Enter code
                        </button>
                      ) : (
                        <form onSubmit={handleVerifyOtp} className="space-y-3" noValidate>
                          <div>
                            <label
                              htmlFor="reset-otp"
                              className="block text-sm font-medium text-[var(--text-ink)]"
                            >
                              Verification code
                            </label>
                            <input
                              id="reset-otp"
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={8}
                              required
                              value={otpToken}
                              onChange={(e) =>
                                setOtpToken(e.target.value.replace(/\D/g, '').slice(0, 8))
                              }
                              placeholder="6-digit code from email"
                              className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-paper)]/55 dark:bg-[var(--bg-secondary)] px-3.5 text-base font-medium tracking-[0.22em] tabular-nums text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                            />
                          </div>

                          <Button
                            type="submit"
                            size="lg"
                            loading={resetBusy}
                            className="w-full"
                          >
                            Verify code
                          </Button>
                        </form>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <button
                          type="button"
                          disabled={resendSeconds > 0 || resetBusy}
                          onClick={() => void handleSendResetEmail()}
                          className="font-medium text-[#B36416] hover:underline dark:text-[#F2BC4B] disabled:opacity-50 disabled:no-underline cursor-pointer disabled:cursor-not-allowed tabular-nums"
                        >
                          {resendSeconds > 0
                            ? `Resend in ${resendSeconds}s`
                            : 'Resend email'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetError(null);
                            setResetInfo(null);
                            setShowOtpInput(false);
                            setForgotStep('email');
                          }}
                          className="font-medium text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer"
                        >
                          Change email
                        </button>
                        <button
                          type="button"
                          onClick={() => void exitForgotFlow(false)}
                          className="font-medium text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer"
                        >
                          Back to sign in
                        </button>
                      </div>
                    </div>
                  )}

                  {forgotStep === 'new_code' && (
                    <form onSubmit={handleCompleteReset} className="space-y-4" noValidate>
                      <div>
                        <label
                          htmlFor="reset-new-code"
                          className="block text-sm font-medium text-[var(--text-ink)]"
                        >
                          New sign-in code
                        </label>
                        <div className="relative mt-1.5">
                          <input
                            id="reset-new-code"
                            type={showNewCode ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            value={newCode}
                            onChange={(e) => setNewCode(e.target.value)}
                            placeholder="At least 6 characters"
                            className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-paper)]/55 dark:bg-[var(--bg-secondary)] pl-3.5 pr-11 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                          />
                          <button
                            type="button"
                            aria-label={showNewCode ? 'Hide new code' : 'Show new code'}
                            onClick={() => setShowNewCode((prev) => !prev)}
                            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer rounded-r-[12px]"
                          >
                            {showNewCode ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="reset-confirm-code"
                          className="block text-sm font-medium text-[var(--text-ink)]"
                        >
                          Confirm new code
                        </label>
                        <div className="relative mt-1.5">
                          <input
                            id="reset-confirm-code"
                            type={showConfirmCode ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            value={confirmCode}
                            onChange={(e) => setConfirmCode(e.target.value)}
                            placeholder="Re-enter your new code"
                            className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-paper)]/55 dark:bg-[var(--bg-secondary)] pl-3.5 pr-11 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                          />
                          <button
                            type="button"
                            aria-label={showConfirmCode ? 'Hide confirmation code' : 'Show confirmation code'}
                            onClick={() => setShowConfirmCode((prev) => !prev)}
                            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer rounded-r-[12px]"
                          >
                            {showConfirmCode ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <Button
                        type="submit"
                        size="lg"
                        loading={resetBusy}
                        className="w-full"
                      >
                        Save new code
                      </Button>

                      <button
                        type="button"
                        onClick={() => void exitForgotFlow(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Cancel and return to sign in
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <>
                  <div className="mb-6">
                    <h2 className="font-display text-2xl font-semibold text-[var(--text-ink)] text-balance">
                      Sign in to your workspace
                    </h2>
                    <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                      Enter your full name, email, and the sign-in code from your manager.
                    </p>
                  </div>

                  {successMsg && (
                    <div
                      role="status"
                      className="mb-5 flex items-start gap-2.5 rounded-[12px] border border-[#2D8A56]/35 bg-[#2D8A56]/10 p-3.5 text-sm text-[#1F6A40] dark:text-[#7CD6A2]"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{successMsg}</span>
                    </div>
                  )}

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
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="login-code"
                          className="block text-sm font-medium text-[var(--text-ink)]"
                        >
                          Code
                        </label>
                        <button
                          type="button"
                          onClick={openForgotFlow}
                          className="text-xs font-medium text-[#B36416] hover:underline dark:text-[#F2BC4B] cursor-pointer"
                        >
                          Forgot code?
                        </button>
                      </div>
                      <div className="relative mt-1.5">
                        <input
                          id="login-code"
                          type={showCode ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                          placeholder="6-digit or personal code"
                          className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-paper)]/55 dark:bg-[var(--bg-secondary)] pl-3.5 pr-11 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                        />
                        <button
                          type="button"
                          aria-label={showCode ? 'Hide code' : 'Show code'}
                          onClick={() => setShowCode((prev) => !prev)}
                          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E8A317] rounded-r-[12px]"
                        >
                          {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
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
                </>
              )}
            </Card>
          </section>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 text-center text-xs text-[var(--text-muted)]">
        Powered by Elite Solution USA
      </footer>
    </div>
  );
}
