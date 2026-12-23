import { useCallback, useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import { fetchPlatformAuditLog } from '@/src/api/companies';
import {
  detectDeviceTimezone,
  formatDateTimeInTz,
  formatTimezoneShort,
  isValidTimezone,
} from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import { TimezoneSelect } from '@/src/components/ui/timezone-bar';
import type { AuditLog } from '@/src/types/domain';

const SUPER_TZ_KEY = 'store-sop-super-tz';

function formatPlatformEvent(entry: AuditLog): string {
  const details = entry.details || {};
  const companyName =
    typeof details.company_name === 'string'
      ? details.company_name
      : typeof details.name === 'string'
        ? details.name
        : '';
  const act = entry.action.toLowerCase();

  if (act.includes('create_company') || (act.includes('create') && entry.entity === 'company')) {
    return companyName ? `Created company "${companyName}"` : 'Created a company';
  }
  if (act.includes('pause') || details.status === 'paused') {
    return companyName ? `Paused "${companyName}"` : 'Paused a company';
  }
  if (act.includes('resume') || details.status === 'active') {
    return companyName ? `Resumed "${companyName}"` : 'Resumed a company';
  }
  if (act.includes('plan') || typeof details.plan === 'string') {
    const planLabel = typeof details.plan === 'string' ? ` to ${details.plan}` : '';
    return companyName ? `Changed plan for "${companyName}"${planLabel}` : `Changed company plan${planLabel}`;
  }
  if (act.includes('reset_code')) {
    return companyName
      ? `Issued new admin code for "${companyName}"`
      : 'Issued a new admin code';
  }
  return companyName ? `${entry.action} — ${companyName}` : `${entry.action} (${entry.entity})`;
}

export function SuperActivityTab({
  displayTimezone: controlledTz,
  onDisplayTimezoneChange,
}: {
  displayTimezone?: string;
  onDisplayTimezoneChange?: (nextTimezone: string) => void;
} = {}) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localTz, setLocalTz] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(SUPER_TZ_KEY);
      if (saved && isValidTimezone(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return detectDeviceTimezone();
  });

  const displayTz = controlledTz ?? localTz;

  const handleDisplayTzChange = (nextTz: string) => {
    if (onDisplayTimezoneChange) {
      onDisplayTimezoneChange(nextTz);
      return;
    }
    setLocalTz(nextTz);
    try {
      window.localStorage.setItem(SUPER_TZ_KEY, nextTz);
    } catch {
      // ignore storage errors
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPlatformAuditLog(100);
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load platform activity.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="card-surface flex h-64 items-center justify-center">
        <AppLoader label="Loading platform activity..." />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<Activity className="h-6 w-6" />}
        title="Couldn't load platform activity"
        description={error}
        action={<Button onClick={load}>Retry</Button>}
      />
    );
  }

  if (logs.length === 0) {
    return (
      <EmptyState
        icon={<Activity className="h-6 w-6" />}
        title="No platform events yet"
        description="Company creation, plan updates, pauses, and admin code resets appear here."
      />
    );
  }

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[var(--border-line)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
            Platform activity
          </h2>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            Latest {logs.length} events · Times in {formatTimezoneShort(displayTz)}
          </span>
        </div>
        <TimezoneSelect
          compact
          ariaLabel="Display time zone for platform activity"
          value={displayTz}
          onChange={handleDisplayTzChange}
          className="sm:max-w-[240px]"
        />
      </div>

      <ul className="divide-y divide-[var(--border-line)]">
        {logs.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm text-[var(--text-ink)]">{formatPlatformEvent(entry)}</p>
            <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
              {formatDateTimeInTz(entry.created_at, displayTz)}{' '}
              <span className="opacity-75">{formatTimezoneShort(displayTz, new Date(entry.created_at))}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
