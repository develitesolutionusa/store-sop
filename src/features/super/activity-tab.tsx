import { useCallback, useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { fetchPlatformAuditLog } from '@/src/api/companies';
import { formatDateTimeInTz } from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import type { AuditLog } from '@/src/types/domain';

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

export function SuperActivityTab() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago';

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
    return <div className="card-surface h-64 animate-pulse bg-[var(--bg-secondary)]" />;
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
      <div className="flex items-center justify-between border-b border-[var(--border-line)] px-5 py-4">
        <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
          Platform activity
        </h2>
        <span className="text-xs text-[var(--text-muted)] tabular-nums">
          Latest {logs.length} events
        </span>
      </div>

      <ul className="divide-y divide-[var(--border-line)]">
        {logs.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm text-[var(--text-ink)]">{formatPlatformEvent(entry)}</p>
            <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
              {formatDateTimeInTz(entry.created_at, localTz)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
