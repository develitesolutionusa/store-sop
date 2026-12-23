import { useCallback, useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import { fetchCompanyAuditLog, fetchCompanyProfilesMap } from '@/src/api/reports';
import { formatDateTimeInTz, formatTimezoneShort } from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import type { AuditLog, Company } from '@/src/types/domain';

export function formatAuditSentence(entry: AuditLog): string {
  const details = entry.details || {};
  const title =
    typeof details.title === 'string'
      ? details.title
      : typeof details.name === 'string'
        ? details.name
        : typeof details.full_name === 'string'
          ? details.full_name
          : typeof details.task_title === 'string'
            ? details.task_title
            : '';

  const act = entry.action.toLowerCase();
  const ent = entry.entity.toLowerCase();

  if (act.includes('archive')) {
    return title ? `Archived ${ent} "${title}"` : `Archived ${ent}`;
  }
  if (act.includes('restore')) {
    return title ? `Restored ${ent} "${title}"` : `Restored ${ent}`;
  }
  if (act.includes('undo')) {
    return title ? `Undid completion for "${title}"` : 'Undid a task completion';
  }
  if (act.includes('reset_code')) {
    return title ? `Issued a new sign-in code for ${title}` : 'Issued a new sign-in code';
  }
  if (act.includes('deactivate') || details.is_active === false) {
    return title ? `Deactivated ${title}` : `Deactivated ${ent}`;
  }
  if (act.includes('reactivate') || details.is_active === true) {
    return title ? `Reactivated ${title}` : `Reactivated ${ent}`;
  }
  if (act.includes('notice') || act.includes('setting')) {
    return 'Updated store settings or announcement';
  }
  if (act.includes('create') || act.includes('insert') || act.includes('add')) {
    return title ? `Created ${ent} "${title}"` : `Created ${ent}`;
  }
  if (act.includes('update') || act.includes('edit')) {
    return title ? `Edited ${ent} "${title}"` : `Updated ${ent}`;
  }
  return title ? `${entry.action} ${ent} "${title}"` : `${entry.action} (${ent})`;
}

export function AdminAuditTab({ company }: { company: Company }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [actorNames, setActorNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [entries, names] = await Promise.all([
        fetchCompanyAuditLog(company.id, 100),
        fetchCompanyProfilesMap(company.id),
      ]);
      setLogs(entries);
      setActorNames(names);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load audit log.');
    } finally {
      setLoading(false);
    }
  }, [company.id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="card-surface flex h-64 items-center justify-center">
        <AppLoader label="Loading audit log..." />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<ScrollText className="h-6 w-6" />}
        title="Couldn't load audit log"
        description={error}
        action={<Button onClick={load}>Retry</Button>}
      />
    );
  }

  if (logs.length === 0) {
    return (
      <EmptyState
        icon={<ScrollText className="h-6 w-6" />}
        title="No activity logged yet"
        description="Changes to tasks, staff, settings, and undo actions will appear here."
      />
    );
  }

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border-line)] px-5 py-4">
        <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
          Company audit log
        </h2>
        <span className="text-xs text-[var(--text-muted)] tabular-nums">
          Latest {logs.length} events · Times in {formatTimezoneShort(company.timezone)}
        </span>
      </div>

      <ul className="divide-y divide-[var(--border-line)]">
        {logs.map((entry) => {
          const actor = entry.actor_id ? actorNames[entry.actor_id] || 'Manager' : 'System';
          return (
            <li
              key={entry.id}
              className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm text-[var(--text-ink)]">
                <span className="font-medium">{actor}</span>
                <span aria-hidden="true"> · </span>
                <span>{formatAuditSentence(entry)}</span>
              </p>
              <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                {formatDateTimeInTz(entry.created_at, company.timezone)}{' '}
                <span className="opacity-75">
                  {formatTimezoneShort(company.timezone, new Date(entry.created_at))}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
