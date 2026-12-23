import React, { useEffect, useState } from 'react';
import { Globe, KeyRound, LogOut, Moon, Sun } from 'lucide-react';
import { fetchEmployeeSummaryStats } from '@/src/api/board';
import { updateMyCode } from '@/src/api/auth';
import { changeCodeSchema } from '@/src/lib/schemas';
import {
  detectDeviceTimezone,
  formatClockInTz,
  formatTimezoneShort,
} from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { StatCard } from '@/src/components/ui/stat-card';
import { Button } from '@/src/components/ui/button';
import { SearchableTimezonePicker } from '@/src/components/ui/timezone-bar';
import { useToast } from '@/src/components/ui/toast';
import type { UserContext } from '@/src/types/domain';

export function AccountPanel({
  context,
  isDark,
  onToggleTheme,
  displayTimezone,
  onDisplayTimezoneChange,
  onSignOut,
}: {
  context: UserContext;
  isDark?: boolean;
  onToggleTheme?: () => void;
  displayTimezone?: string;
  onDisplayTimezoneChange?: (nextTimezone: string) => void;
  onSignOut: () => void;
}) {
  const { pushToast } = useToast();
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const storeTz = context.company?.timezone ?? 'America/Chicago';
  const deviceTz = detectDeviceTimezone();
  const [selectedTz, setSelectedTz] = useState(displayTimezone ?? storeTz);

  useEffect(() => {
    if (displayTimezone) setSelectedTz(displayTimezone);
  }, [displayTimezone]);

  const [stats, setStats] = useState<{
    total: number;
    onTimePct: number;
    lateCount: number;
  } | null>(null);

  useEffect(() => {
    if (context.role !== 'employee' || !context.company) return;
    let active = true;
    fetchEmployeeSummaryStats(context.user_id, context.company.grace_minutes)
      .then((res) => {
        if (active) setStats(res);
      })
      .catch(() => {
        // Non-blocking stats failure
      });
    return () => {
      active = false;
    };
  }, [context]);

  const handleChangeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = changeCodeSchema.safeParse({ newCode, confirmCode });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check your new code.');
      return;
    }

    setSaving(true);
    try {
      const res = await updateMyCode(parsed.data.newCode);
      if (res.error) {
        setFormError(res.error);
        return;
      }
      setNewCode('');
      setConfirmCode('');
      pushToast({ tone: 'success', message: 'Your sign-in code has been updated.' });
    } finally {
      setSaving(false);
    }
  };

  const roleLabel =
    context.role === 'super_admin'
      ? 'Super admin'
      : context.role === 'admin'
        ? 'Admin'
        : 'Employee';

  return (
    <div className="space-y-6">
      {context.role === 'employee' && stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCard label="Tasks completed" value={stats.total} hint="All-time check-offs" />
          <StatCard
            label="On-time rate"
            value={`${stats.onTimePct}%`}
            tone={stats.onTimePct >= 85 ? 'success' : 'late'}
            hint="Finished within grace window"
          />
          <StatCard
            label="Late completions"
            value={stats.lateCount}
            tone={stats.lateCount > 0 ? 'late' : 'default'}
            hint="Past scheduled grace"
            className="col-span-2 sm:col-span-1"
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="lg">
          <h2 className="font-display text-xl font-semibold text-[var(--text-ink)]">
            Account details
          </h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border-line)] pb-2.5">
              <dt className="text-[var(--text-muted)] shrink-0">Full name</dt>
              <dd className="font-medium text-[var(--text-ink)] text-right">{context.full_name}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border-line)] pb-2.5">
              <dt className="text-[var(--text-muted)] shrink-0">Email</dt>
              <dd className="font-medium text-[var(--text-ink)] text-right break-all">{context.email}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border-line)] pb-2.5">
              <dt className="text-[var(--text-muted)] shrink-0">Role</dt>
              <dd className="font-medium text-[var(--text-ink)] text-right">{roleLabel}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[var(--text-muted)] shrink-0">Company</dt>
              <dd className="font-medium text-[var(--text-ink)] text-right">
                {context.company ? context.company.name : 'Store SOP Platform'}
              </dd>
            </div>
          </dl>

          <div className="mt-6 space-y-3 pt-4 border-t border-[var(--border-line)]">
            {onToggleTheme && typeof isDark === 'boolean' && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-[var(--text-ink)]">Appearance</span>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-secondary)] px-3.5 text-sm font-medium text-[var(--text-ink)] hover:bg-[var(--border-line)]/50 cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8A317]"
                >
                  {isDark ? (
                    <>
                      <Sun className="h-4 w-4 text-[#E8A317]" />
                      <span>Switch to light theme</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4" />
                      <span>Switch to dark theme</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <Button variant="ghost" onClick={onSignOut}>
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </div>
        </Card>

        <Card padding="lg">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-[#E8A317]" />
            <h2 className="font-display text-xl font-semibold text-[var(--text-ink)]">
              Change my code
            </h2>
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Choose a new sign-in code with at least 6 characters.
          </p>

          <form onSubmit={handleChangeCode} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="account-new-code"
                className="block text-sm font-medium text-[var(--text-ink)]"
              >
                New code
              </label>
              <input
                id="account-new-code"
                type="password"
                autoComplete="new-password"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3.5 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                placeholder="Minimum 6 characters"
              />
            </div>

            <div>
              <label
                htmlFor="account-confirm-code"
                className="block text-sm font-medium text-[var(--text-ink)]"
              >
                Confirm new code
              </label>
              <input
                id="account-confirm-code"
                type="password"
                autoComplete="new-password"
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3.5 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
                placeholder="Re-enter your new code"
              />
            </div>

            {formError && (
              <p role="alert" className="text-sm font-medium text-[#C0392B]">
                {formError}
              </p>
            )}

            <Button type="submit" loading={saving}>
              Update code
            </Button>
          </form>
        </Card>
      </div>

      {onDisplayTimezoneChange && (
        <Card padding="lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Globe className="h-5 w-5 text-[#E8A317]" />
              <h2 className="font-display text-xl font-semibold text-[var(--text-ink)]">
                My time zone
              </h2>
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              Active: {formatClockInTz(new Date(), displayTimezone ?? storeTz)}
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {context.role === 'admin'
              ? 'Search and select your country, city, or area. Saving updates your store time zone and all check-in, check-out, overdue, and late checks.'
              : context.role === 'super_admin'
                ? 'Search and select your country, city, or area for platform clocks and Activity logs. To change an individual store, use Companies.'
                : 'Search and select your country, city, or area. Your clock, check-in/check-out times, overdue, and late checks automatically update to match.'}
          </p>

          <div className="mt-4 max-w-2xl space-y-4">
            <SearchableTimezonePicker
              id="account-timezone"
              value={selectedTz}
              onChange={setSelectedTz}
            />

            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              Selected time:{' '}
              <strong className="font-semibold text-[var(--text-ink)]">
                {formatClockInTz(new Date(), selectedTz)}
              </strong>{' '}
              ({selectedTz})
              {selectedTz !== storeTz && (
                <>
                  {' · '}Store time:{' '}
                  <strong className="font-medium text-[var(--text-ink)]">
                    {formatClockInTz(new Date(), storeTz)}
                  </strong>
                </>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                disabled={selectedTz === (displayTimezone ?? storeTz)}
                onClick={() => {
                  onDisplayTimezoneChange(selectedTz);
                  pushToast({
                    tone: 'success',
                    message: `Your time zone is now ${selectedTz} (${formatTimezoneShort(selectedTz)}).`,
                  });
                }}
              >
                Save time zone
              </Button>
              {selectedTz !== deviceTz && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSelectedTz(deviceTz);
                    onDisplayTimezoneChange(deviceTz);
                    pushToast({
                      tone: 'success',
                      message: `Set to your device time zone (${deviceTz}).`,
                    });
                  }}
                >
                  Use my device ({deviceTz})
                </Button>
              )}
              {(displayTimezone ?? storeTz) !== storeTz && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSelectedTz(storeTz);
                    onDisplayTimezoneChange(storeTz);
                    pushToast({
                      tone: 'info',
                      message: `Reset to store time zone (${storeTz}).`,
                    });
                  }}
                >
                  Reset to store time zone
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
