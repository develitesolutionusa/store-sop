import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, RefreshCw, Search, X } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import { fetchEmployeeHistory } from '@/src/api/board';
import {
  formatTimestampInTz,
  formatTimezoneShort,
  minutesAfterScheduledInTz,
  secondsLate,
} from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { StatCard } from '@/src/components/ui/stat-card';
import { StatusPill } from '@/src/components/ui/status-badge';
import { EmptyState } from '@/src/components/ui/empty-state';
import { Button } from '@/src/components/ui/button';
import type { Company, TaskCompletion } from '@/src/types/domain';

type StatusFilter = 'all' | 'on_time' | 'late';

const INITIAL_LIMIT = 40;
const MAX_LIMIT = 100;

export function MyWorkTab({
  userId,
  company,
  displayTimezone,
}: {
  userId: string;
  company: Company;
  displayTimezone?: string;
}) {
  const activeTz = displayTimezone || company.timezone;
  const [rows, setRows] = useState<TaskCompletion[]>([]);
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');

  const load = useCallback(
    async (nextLimit = limit, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await fetchEmployeeHistory(userId, nextLimit);
        setRows(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load your history.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId, limit]
  );

  useEffect(() => {
    void load(limit, false);
  }, [load, limit]);

  const enriched = useMemo(() => {
    const useTzCalc = activeTz !== company.timezone;
    return rows.map((item) => {
      const minsAfter = useTzCalc
        ? minutesAfterScheduledInTz(item, activeTz, company.day_cutoff_hours)
        : item.minutes_after_scheduled;
      const status: 'on_time' | 'late' = minsAfter > company.grace_minutes ? 'late' : 'on_time';
      return { item, status };
    });
  }, [rows, activeTz, company.timezone, company.day_cutoff_hours, company.grace_minutes]);

  const stats = useMemo(() => {
    let onTime = 0;
    let late = 0;
    const days = new Set<string>();
    for (const entry of enriched) {
      if (entry.status === 'on_time') onTime += 1;
      else late += 1;
      days.add(entry.item.store_date);
    }
    const total = enriched.length;
    const rate = total > 0 ? Math.round((onTime / total) * 100) : 0;
    return { total, onTime, late, rate, daysWorked: days.size };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ item, status }) => {
      if (filter !== 'all' && status !== filter) return false;
      if (q) {
        const hay = `${item.task_title_snapshot} ${item.note || ''} ${item.store_date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, filter, search]);

  const rateTone: 'success' | 'late' | 'missed' | 'default' =
    stats.total === 0
      ? 'default'
      : stats.rate >= 90
        ? 'success'
        : stats.rate >= 75
          ? 'late'
          : 'missed';

  if (loading && rows.length === 0) {
    return (
      <div className="card-surface flex h-64 items-center justify-center">
        <AppLoader label="Loading work history..." />
      </div>
    );
  }

  if (error && rows.length === 0) {
    return (
      <EmptyState
        icon={<History className="h-6 w-6" />}
        title="Couldn't load your work history"
        description={error}
        action={<Button onClick={() => void load(limit, false)}>Retry</Button>}
      />
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<History className="h-6 w-6" />}
        title="No check-offs recorded yet"
        description="Complete tasks on the Today tab and your recent check-offs will appear here."
      />
    );
  }

  const canLoadMore = rows.length >= limit && limit < MAX_LIMIT;
  const hasFilters = Boolean(search.trim()) || filter !== 'all';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <StatCard
          label="On-time rate"
          value={`${stats.rate}%`}
          tone={rateTone}
          hint={`Across ${stats.total} check-off${stats.total === 1 ? '' : 's'}`}
        />
        <StatCard
          label="On time"
          value={stats.onTime}
          tone={stats.onTime > 0 ? 'success' : 'default'}
          hint="Within grace window"
        />
        <StatCard
          label="Late"
          value={stats.late}
          tone={stats.late > 0 ? 'late' : 'default'}
          hint="Past grace window"
        />
        <StatCard
          label="Days worked"
          value={stats.daysWorked}
          hint="Recent shift dates"
        />
      </div>

      <Card padding="md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search task title, note, or date..."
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(
              [
                { key: 'all', label: `All (${stats.total})` },
                { key: 'on_time', label: `On time (${stats.onTime})` },
                { key: 'late', label: `Late (${stats.late})` },
              ] as Array<{ key: StatusFilter; label: string }>
            ).map((opt) => {
              const active = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  className={`min-h-[38px] rounded-[10px] border px-3 text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'border-[#E8A317] bg-[#E8A317] text-[#10303A]'
                      : 'border-[var(--border-line)] bg-[var(--bg-secondary)] text-[var(--text-ink)] hover:bg-[var(--bg-card)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            <Button
              variant="ghost"
              size="sm"
              loading={refreshing}
              aria-label="Refresh work history"
              onClick={() => void load(limit, true)}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title="No matching check-offs"
          description="Try clearing your search or switching the status filter."
          action={
            hasFilters ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="border-b border-[var(--border-line)] px-5 py-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
                {hasFilters
                  ? `${filtered.length} matching check-off${filtered.length === 1 ? '' : 's'}`
                  : `Last ${rows.length} check-offs`}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Times in {formatTimezoneShort(activeTz)} ({activeTz})
              </p>
            </div>
          </div>

          <ul className="divide-y divide-[var(--border-line)]">
            {filtered.map(({ item, status }) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm text-[var(--text-ink)]">
                    {item.task_title_snapshot}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                    {item.store_date}
                    <span aria-hidden="true"> · </span>
                    Done at {formatTimestampInTz(item.completed_at, activeTz)}{' '}
                    {formatTimezoneShort(activeTz, new Date(item.completed_at))}
                  </p>
                  {item.note && (
                    <p className="mt-1 text-xs text-[var(--text-ink)]">
                      Note: {item.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <StatusPill
                    status={status}
                    secondsLateCount={secondsLate(item, {
                      timezone: activeTz,
                      dayCutoffHours: company.day_cutoff_hours,
                    })}
                  />
                </div>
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
                Load more history (up to {MAX_LIMIT})
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
