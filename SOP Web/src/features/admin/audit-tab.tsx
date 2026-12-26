import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ScrollText, Search, X } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import { fetchCompanyAuditLog, fetchCompanyProfilesMap } from '@/src/api/reports';
import { formatDateTimeInTz, formatTimezoneShort } from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import type { AuditLog, Company } from '@/src/types/domain';

type AuditCategory = 'all' | 'tasks' | 'staff' | 'settings' | 'undo';

const INITIAL_LIMIT = 100;
const MAX_LIMIT = 250;

function getAuditCategory(entry: AuditLog): Exclude<AuditCategory, 'all'> {
  const act = entry.action.toLowerCase();
  const ent = entry.entity.toLowerCase();
  if (act.includes('undo') || ent.includes('completion')) return 'undo';
  if (
    act.includes('reset_code') ||
    act.includes('deactivate') ||
    act.includes('reactivate') ||
    ent.includes('employee') ||
    ent.includes('profile') ||
    ent.includes('user')
  ) {
    return 'staff';
  }
  if (
    act.includes('notice') ||
    act.includes('setting') ||
    ent.includes('company') ||
    ent.includes('setting')
  ) {
    return 'settings';
  }
  return 'tasks';
}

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

  if (act.includes('delete') || act.includes('remove')) {
    return title ? `Deleted ${ent} "${title}"` : `Deleted ${ent}`;
  }
  if (act.includes('duplicate')) {
    return title ? `Duplicated ${ent} "${title}"` : `Duplicated ${ent}`;
  }
  if (act.includes('reorder') || act.includes('sort')) {
    return title ? `Reordered ${ent} "${title}"` : `Reordered ${ent}`;
  }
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
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<AuditCategory>('all');

  const load = useCallback(
    async (nextLimit = limit, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [entries, names] = await Promise.all([
          fetchCompanyAuditLog(company.id, nextLimit),
          fetchCompanyProfilesMap(company.id),
        ]);
        setLogs(entries);
        setActorNames(names);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load audit log.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [company.id, limit]
  );

  useEffect(() => {
    void load(limit, false);
  }, [load, limit]);

  const enriched = useMemo(
    () =>
      logs.map((entry) => ({
        entry,
        actor: entry.actor_id ? actorNames[entry.actor_id] || 'Manager' : 'System',
        sentence: formatAuditSentence(entry),
        category: getAuditCategory(entry),
      })),
    [logs, actorNames]
  );

  const counts = useMemo(() => {
    const out = { all: enriched.length, tasks: 0, staff: 0, settings: 0, undo: 0 };
    for (const item of enriched) {
      out[item.category] += 1;
    }
    return out;
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (q) {
        const hay = `${item.actor} ${item.sentence} ${item.entry.entity} ${item.entry.action}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, category, search]);

  if (loading && logs.length === 0) {
    return (
      <div className="card-surface flex h-64 items-center justify-center">
        <AppLoader label="Loading audit log..." />
      </div>
    );
  }

  if (error && logs.length === 0) {
    return (
      <EmptyState
        icon={<ScrollText className="h-6 w-6" />}
        title="Couldn't load audit log"
        description={error}
        action={<Button onClick={() => void load(limit, false)}>Retry</Button>}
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

  const hasFilters = Boolean(search.trim()) || category !== 'all';
  const canLoadMore = logs.length >= limit && limit < MAX_LIMIT;

  return (
    <div className="space-y-4">
      <Card padding="md">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by person, task, staff, or action..."
                className="w-full min-h-[42px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] pl-9 pr-9 text-sm text-[var(--text-ink)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              loading={refreshing}
              aria-label="Refresh audit log"
              onClick={() => void load(limit, true)}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'all', label: `All (${counts.all})` },
                { key: 'tasks', label: `Tasks (${counts.tasks})` },
                { key: 'staff', label: `Staff (${counts.staff})` },
                { key: 'settings', label: `Settings (${counts.settings})` },
                { key: 'undo', label: `Undo (${counts.undo})` },
              ] as Array<{ key: AuditCategory; label: string }>
            ).map((opt) => {
              const active = category === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setCategory(opt.key)}
                  className={`min-h-[36px] rounded-[10px] border px-3 text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'border-[#E8A317] bg-[#E8A317] text-[#10303A]'
                      : 'border-[var(--border-line)] bg-[var(--bg-secondary)] text-[var(--text-ink)] hover:bg-[var(--bg-card)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-6 w-6" />}
          title="No matching events"
          description="Try clearing your search or switching the category filter."
          action={
            hasFilters ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setCategory('all');
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] px-5 py-4">
            <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
              Company audit log
            </h2>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {hasFilters ? `${filtered.length} shown · ` : ''}Latest {logs.length} events · Times in{' '}
              {formatTimezoneShort(company.timezone)}
            </span>
          </div>

          <ul className="divide-y divide-[var(--border-line)]">
            {filtered.map(({ entry, actor, sentence }) => (
              <li
                key={entry.id}
                className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-sm text-[var(--text-ink)]">
                  <span className="font-medium">{actor}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{sentence}</span>
                </p>
                <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                  {formatDateTimeInTz(entry.created_at, company.timezone)}{' '}
                  <span className="opacity-75">
                    {formatTimezoneShort(company.timezone, new Date(entry.created_at))}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          {canLoadMore && (
            <div className="border-t border-[var(--border-line)] p-4 flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                loading={refreshing}
                onClick={() => setLimit(MAX_LIMIT)}
              >
                Load more events (up to {MAX_LIMIT})
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
