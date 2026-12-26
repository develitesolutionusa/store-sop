import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw, Search, X } from 'lucide-react';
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
const INITIAL_LIMIT = 100;
const MAX_LIMIT = 250;

type PlatformCategory = 'all' | 'companies' | 'plans' | 'status' | 'codes';

function getPlatformCategory(entry: AuditLog): Exclude<PlatformCategory, 'all'> {
  const details = entry.details || {};
  const act = entry.action.toLowerCase();
  if (act.includes('reset_code') || act.includes('code')) return 'codes';
  if (
    act.includes('pause') ||
    act.includes('resume') ||
    details.status === 'paused' ||
    details.status === 'active'
  ) {
    return 'status';
  }
  if (act.includes('plan') || typeof details.plan === 'string') return 'plans';
  return 'companies';
}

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
  if (act.includes('delete') || act.includes('remove')) {
    return companyName ? `Removed "${companyName}"` : `Removed ${entry.entity}`;
  }
  if (act.includes('timezone')) {
    const tzLabel = typeof details.timezone === 'string' ? ` to ${details.timezone}` : '';
    return companyName ? `Updated time zone for "${companyName}"${tzLabel}` : `Updated company time zone${tzLabel}`;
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
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<PlatformCategory>('all');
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

  const load = useCallback(
    async (nextLimit = limit, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await fetchPlatformAuditLog(nextLimit);
        setLogs(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load platform activity.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [limit]
  );

  useEffect(() => {
    void load(limit, false);
  }, [load, limit]);

  const enriched = useMemo(
    () =>
      logs.map((entry) => ({
        entry,
        sentence: formatPlatformEvent(entry),
        category: getPlatformCategory(entry),
        timeText: formatDateTimeInTz(entry.created_at, displayTz),
      })),
    [logs, displayTz]
  );

  const counts = useMemo(() => {
    const out = { all: enriched.length, companies: 0, plans: 0, status: 0, codes: 0 };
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
        const details = item.entry.details || {};
        const companyName =
          typeof details.company_name === 'string'
            ? details.company_name
            : typeof details.name === 'string'
              ? details.name
              : '';
        const plan = typeof details.plan === 'string' ? details.plan : '';
        const hay = `${item.sentence} ${companyName} ${plan} ${item.entry.entity} ${item.entry.action} ${item.timeText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, category, search]);

  if (loading && logs.length === 0) {
    return (
      <div className="card-surface flex h-64 items-center justify-center">
        <AppLoader label="Loading platform activity..." />
      </div>
    );
  }

  if (error && logs.length === 0) {
    return (
      <EmptyState
        icon={<Activity className="h-6 w-6" />}
        title="Couldn't load platform activity"
        description={error}
        action={<Button onClick={() => void load(limit, false)}>Retry</Button>}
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

  const hasFilters = Boolean(search.trim()) || category !== 'all';
  const canLoadMore = logs.length >= limit && limit < MAX_LIMIT;

  return (
    <div className="space-y-4">
      <Card padding="md">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by company, plan, action, or date..."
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
                aria-label="Refresh platform activity"
                onClick={() => void load(limit, true)}
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
            <TimezoneSelect
              compact
              ariaLabel="Display time zone for platform activity"
              value={displayTz}
              onChange={handleDisplayTzChange}
              className="sm:max-w-[230px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'all', label: `All (${counts.all})` },
                { key: 'companies', label: `Companies (${counts.companies})` },
                { key: 'plans', label: `Plans (${counts.plans})` },
                { key: 'status', label: `Status (${counts.status})` },
                { key: 'codes', label: `Codes (${counts.codes})` },
              ] as Array<{ key: PlatformCategory; label: string }>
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
          icon={<Activity className="h-6 w-6" />}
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
              Platform activity
            </h2>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {hasFilters ? `${filtered.length} shown · ` : ''}Latest {logs.length} events · Times in{' '}
              {formatTimezoneShort(displayTz)}
            </span>
          </div>

          <ul className="divide-y divide-[var(--border-line)]">
            {filtered.map(({ entry, sentence, timeText }) => (
              <li
                key={entry.id}
                className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-sm text-[var(--text-ink)]">{sentence}</p>
                <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                  {timeText}{' '}
                  <span className="opacity-75">
                    {formatTimezoneShort(displayTz, new Date(entry.created_at))}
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

