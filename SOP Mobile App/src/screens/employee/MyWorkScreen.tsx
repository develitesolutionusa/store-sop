import { History, Search, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppButton } from '../../components/ui/AppButton';
import { AppLoader } from '../../components/ui/AppLoader';
import { fetchEmployeeHistory } from '../../api/board';
import { AppCard } from '../../components/ui/AppCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useTheme } from '../../hooks/useTheme';
import {
  formatTimestampInTz,
  formatTimezoneShort,
  minutesAfterScheduledInTz,
  secondsLate,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Company, TaskCompletion } from '../../types/domain';

type StatusFilter = 'all' | 'on_time' | 'late';

const INITIAL_LIMIT = 40;
const MAX_LIMIT = 100;

export function MyWorkScreen({
  userId,
  company,
  displayTimezone,
}: {
  userId: string;
  company: Company;
  displayTimezone?: string;
}) {
  const activeTz = displayTimezone || company.timezone;
  const { colors } = useTheme();
  const [rows, setRows] = useState<TaskCompletion[]>([]);
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');

  const load = useCallback(
    async (nextLimit = limit, isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        setRows(await fetchEmployeeHistory(userId, nextLimit));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load history.');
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
      <View style={[styles.center, { backgroundColor: colors.paper }]}>
        <AppLoader label="Loading work history..." />
      </View>
    );
  }

  const canLoadMore = rows.length >= limit && limit < MAX_LIMIT;
  const hasFilters = Boolean(search.trim()) || filter !== 'all';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void load(limit, true)}
          tintColor={colors.saffron}
        />
      }
    >
      {error && rows.length === 0 ? (
        <EmptyState
          icon={<History size={22} color={colors.missed} />}
          title="Couldn't load your work history"
          description={error}
          actionLabel="Retry"
          onAction={() => void load(limit, false)}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<History size={22} color={colors.muted} />}
          title="No check-offs recorded yet"
          description="Complete tasks on the Today tab and your recent check-offs will appear here."
        />
      ) : (
        <>
          <View style={styles.statsGrid}>
            <StatCard
              label="On-time rate"
              value={`${stats.rate}%`}
              tone={rateTone}
              hint={`${stats.total} check-off${stats.total === 1 ? '' : 's'}`}
              style={styles.statItem}
            />
            <StatCard
              label="On time"
              value={stats.onTime}
              tone={stats.onTime > 0 ? 'success' : 'default'}
              hint="Within grace"
              style={styles.statItem}
            />
          </View>
          <View style={styles.statsGrid}>
            <StatCard
              label="Late"
              value={stats.late}
              tone={stats.late > 0 ? 'late' : 'default'}
              hint="Past grace"
              style={styles.statItem}
            />
            <StatCard
              label="Days worked"
              value={stats.daysWorked}
              hint="Shift dates"
              style={styles.statItem}
            />
          </View>

          <AppCard style={styles.filterCard}>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.paper, borderColor: colors.border },
              ]}
            >
              <Search size={16} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search task title, note, or date..."
                placeholderTextColor={colors.muted}
                style={[styles.searchInput, { color: colors.ink }]}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <X size={16} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filterRow}>
              {(
                [
                  { key: 'all', label: `All (${stats.total})` },
                  { key: 'on_time', label: `On time (${stats.onTime})` },
                  { key: 'late', label: `Late (${stats.late})` },
                ] as Array<{ key: StatusFilter; label: string }>
              ).map((opt) => {
                const active = filter === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setFilter(opt.key)}
                    style={[
                      styles.filterBtn,
                      {
                        backgroundColor: active ? colors.saffron : colors.secondary,
                        borderColor: active ? colors.saffron : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: active ? colors.saffronText : colors.ink,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </AppCard>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<History size={22} color={colors.muted} />}
              title="No matching check-offs"
              description="Try clearing your search or switching the filter above."
              actionLabel={hasFilters ? 'Clear filters' : undefined}
              onAction={
                hasFilters
                  ? () => {
                      setSearch('');
                      setFilter('all');
                    }
                  : undefined
              }
            />
          ) : (
            <AppCard padded={false}>
              <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <Text style={[styles.heading, { color: colors.ink }]}>
                  {hasFilters
                    ? `${filtered.length} matching check-off${filtered.length === 1 ? '' : 's'}`
                    : `Last ${rows.length} check-offs`}
                </Text>
                <Text style={[styles.meta, { color: colors.muted }]}>
                  Times in {formatTimezoneShort(activeTz)} ({activeTz})
                </Text>
              </View>
              {filtered.map(({ item, status }, idx) => {
                const lateSecs = secondsLate(item, {
                  timezone: activeTz,
                  dayCutoffHours: company.day_cutoff_hours,
                });
                return (
                  <View
                    key={item.id}
                    style={[
                      styles.row,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={styles.info}>
                      <Text style={[styles.title, { color: colors.ink }]}>
                        {item.task_title_snapshot}
                      </Text>
                      <Text style={[styles.meta, { color: colors.muted }]}>
                        {item.store_date} · {formatTimestampInTz(item.completed_at, activeTz)}{' '}
                        {formatTimezoneShort(activeTz, new Date(item.completed_at))}
                      </Text>
                      {item.note ? (
                        <Text style={[styles.note, { color: colors.ink }]}>Note: {item.note}</Text>
                      ) : null}
                    </View>
                    <View style={styles.right}>
                      <StatusBadge status={status} secondsLateCount={lateSecs} />
                    </View>
                  </View>
                );
              })}

              {canLoadMore ? (
                <View style={[styles.loadMoreWrap, { borderTopColor: colors.border }]}>
                  <AppButton
                    label={`Load more history (up to ${MAX_LIMIT})`}
                    variant="ghost"
                    size="sm"
                    loading={loading}
                    onPress={() => setLimit(MAX_LIMIT)}
                  />
                </View>
              ) : null}
            </AppCard>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  statItem: {
    flex: 1,
  },
  filterCard: {
    gap: 10,
  },
  searchBox: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterBtn: {
    flex: 1,
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    padding: 16,
    borderBottomWidth: 1,
  },
  heading: {
    fontSize: 17,
    fontWeight: '700',
  },
  row: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  info: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
  },
  meta: {
    marginTop: 2,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  note: {
    marginTop: 4,
    fontSize: 12,
  },
  right: {
    alignItems: 'flex-end',
    gap: 6,
  },
  loadMoreWrap: {
    padding: 12,
    borderTopWidth: 1,
  },
});
