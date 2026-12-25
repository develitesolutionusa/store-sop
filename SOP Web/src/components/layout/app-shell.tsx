import React from 'react';
import { Bell, BellOff, LogOut, WifiOff, RefreshCw } from 'lucide-react';
import { LogoMark } from '@/src/components/ui/logo-mark';
import { SegmentedTabs, type TabItem } from '@/src/components/ui/tabs';
import { PWAInstallButton } from '@/src/components/ui/pwa-install-button';
import { Button } from '@/src/components/ui/button';
import { formatTimezoneShort, storeNow } from '@/src/lib/time';
import type { RealtimeStatus } from '@/src/hooks/useBoard';
import type { TaskAlertsController } from '@/src/hooks/useTaskAlerts';
import type { UserContext } from '@/src/types/domain';

interface AppShellProps<T extends string> {
  context: UserContext;
  pageTitle: string;
  tabs: TabItem<T>[];
  activeTab: T;
  onTabChange: (tab: T) => void;
  isOnline: boolean;
  realtimeStatus?: RealtimeStatus;
  displayTimezone?: string;
  taskAlerts?: TaskAlertsController;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function AppShell<T extends string>({
  context,
  pageTitle,
  tabs,
  activeTab,
  onTabChange,
  isOnline,
  realtimeStatus,
  displayTimezone,
  taskAlerts,
  onSignOut,
  children,
}: AppShellProps<T>) {
  const nowInstant = new Date();
  const activeTz = displayTimezone || context.company?.timezone;
  const storeClock = context.company && activeTz
    ? storeNow(
        { timezone: activeTz, day_cutoff_hours: context.company.day_cutoff_hours },
        nowInstant
      )
    : null;
  const dateLabel = storeClock
    ? storeClock.dateLabel
    : new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(nowInstant);
  const tzBadge = activeTz && storeClock
    ? `${storeClock.wallLabel} ${formatTimezoneShort(activeTz, nowInstant)}`
    : null;

  const roleLabel =
    context.role === 'super_admin'
      ? 'Platform Owner'
      : context.role === 'admin'
        ? 'Store Admin'
        : 'Staff';

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[var(--border-line)] bg-[var(--bg-card)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-nowrap items-center justify-between gap-2 sm:gap-4 px-4 py-2.5 sm:py-3 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <LogoMark size="md" />
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-base sm:text-xl font-semibold text-[var(--text-ink)] truncate">
                {pageTitle}
              </h1>
              <p className="text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
                {context.company ? context.company.name : 'Store SOP Platform'}
                <span aria-hidden="true"> · </span>
                <span className="hidden sm:inline">{context.full_name} · </span>
                <span>{dateLabel}</span>
                {tzBadge && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums font-medium text-[var(--text-ink)]">
                      {tzBadge}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />

            {taskAlerts && (
              <Button
                variant="ghost"
                size="sm"
                onClick={taskAlerts.toggleMuted}
                aria-label={taskAlerts.muted ? 'Unmute task ringtone alerts' : 'Mute task ringtone alerts'}
                title={
                  taskAlerts.muted
                    ? 'Task alerts muted — click to enable ringtone (15 min before & due)'
                    : 'Task alerts ON — rings 15 min before & when due'
                }
                className={`px-2.5 ${taskAlerts.muted ? 'text-[var(--text-muted)]' : 'text-[#E8A317]'}`}
              >
                {taskAlerts.muted ? (
                  <BellOff className="h-4 w-4" />
                ) : (
                  <Bell className="h-4 w-4" />
                )}
              </Button>
            )}

            <div className="hidden lg:flex items-center gap-2 rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-secondary)] px-3 py-1.5 min-h-[44px]">
              <span className="text-xs font-medium text-[var(--text-ink)] max-w-[160px] truncate">
                {context.full_name}
              </span>
              <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
              <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">{roleLabel}</span>
            </div>

            <Button variant="ghost" size="sm" onClick={onSignOut} aria-label="Sign out" className="px-2.5 sm:px-3.5">
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
        {!isOnline && (
          <div
            role="alert"
            className="mb-3 flex items-center gap-2.5 rounded-[12px] border border-[#C0392B]/35 bg-[#C0392B]/12 px-4 py-2.5 text-sm font-medium text-[#A32D21] dark:text-[#F68478]"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              You&apos;re offline. Check-offs are disabled until your connection returns so times stay accurate.
            </span>
          </div>
        )}

        {isOnline && realtimeStatus === 'reconnecting' && (
          <div
            role="status"
            className="mb-3 flex items-center gap-2 rounded-[12px] border border-[#D9822B]/35 bg-[#D9822B]/12 px-4 py-2 text-xs font-medium text-[#B36416] dark:text-[#F5B06C]"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
            <span>Reconnecting…</span>
          </div>
        )}

        <SegmentedTabs tabs={tabs} activeTab={activeTab} onChange={onTabChange} />
      </div>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 animate-fade-up">
        {children}
      </main>
    </div>
  );
}
