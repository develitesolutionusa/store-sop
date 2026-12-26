import AsyncStorage from '@react-native-async-storage/async-storage';
import { Activity, Search, X } from 'lucide-react-native';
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
import { fetchPlatformAuditLog } from '../../api/companies';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { AppLoader } from '../../components/ui/AppLoader';
import { EmptyState } from '../../components/ui/EmptyState';
import { TimezoneBanner, TimezonePickerModal } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
import {
  detectDeviceTimezone,
  formatDateTimeInTz,
  formatTimezoneShort,
  isValidTimezone,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { AuditLog } from '../../types/domain';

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
    return companyName
      ? `Changed plan for "${companyName}"${planLabel}`
      : `Changed company plan${planLabel}`;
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
    return companyName
      ? `Updated time zone for "${companyName}"${tzLabel}`
      : `Updated company time zone${tzLabel}`;
  }
  return companyName ? `${entry.action} — ${companyName}` : `${entry.action} (${entry.entity})`;
}

export function ActivityScreen({
  displayTimezone: controlledTz,
  onDisplayTimezoneChange,
}: {
  displayTimezone?: string;
  onDisplayTimezoneChange?: (nextTimezone: string) => void;
} = {}) {
  const { colors } = useTheme();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<PlatformCategory>('all');
  const [localTz, setLocalTz] = useState<string>(() => detectDeviceTimezone());
  const [pickerOpen, setPickerOpen] = useState(false);

  const displayTz = controlledTz ?? localTz;

  useEffect(() => {
    if (controlledTz) return;
    AsyncStorage.getItem(SUPER_TZ_KEY)
      .then((saved: string | null) => {
        if (saved && isValidTimezone(saved)) setLocalTz(saved);
      })
      .catch(() => {});
  }, [controlledTz]);

  const handleSelectTz = (nextTz: string) => {
    if (onDisplayTimezoneChange) {
      onDisplayTimezoneChange(nextTz);
      return;
    }
    setLocalTz(nextTz);
    AsyncStorage.setItem(SUPER_TZ_KEY, nextTz).catch(() => {});
  };

  const load = useCallback(
    async (nextLimit = limit, isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        setLogs(await fetchPlatformAuditLog(nextLimit));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load activity.');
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

  const hasFilters = Boolean(search.trim()) || category !== 'all';
  const canLoadMore = logs.length >= limit && limit < MAX_LIMIT;

  if (loading && logs.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: colors.paper }]}>
        <AppLoader label="Loading platform activity..." />
      </View>
    );
  }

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
      {error && logs.length === 0 ? (
        <EmptyState
          icon={<Activity size={22} color={colors.missed} />}
          title="Couldn't load activity"
          description={error}
          actionLabel="Retry"
          onAction={() => void load(limit, false)}
        />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<Activity size={22} color={colors.muted} />}
          title="No platform events yet"
          description="Company creation, plan updates, pauses, and admin code resets appear here."
        />
      ) : (
        <>
          <TimezoneBanner
            timezone={displayTz}
            now={new Date()}
            label="Display time"
            actionLabel="Change"
            onAction={() => setPickerOpen(true)}
          />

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
                placeholder="Search company, plan, action, or date..."
                placeholderTextColor={colors.muted}
                style={[styles.searchInput, { color: colors.ink }]}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <X size={16} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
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
                  <Pressable
                    key={opt.key}
                    onPress={() => setCategory(opt.key)}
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
            </ScrollView>
          </AppCard>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Activity size={22} color={colors.muted} />}
              title="No matching events"
              description="Try clearing your search or switching the category filter."
              actionLabel={hasFilters ? 'Clear filters' : undefined}
              onAction={
                hasFilters
                  ? () => {
                      setSearch('');
                      setCategory('all');
                    }
                  : undefined
              }
            />
          ) : (
            <AppCard padded={false}>
              <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <Text style={[styles.heading, { color: colors.ink }]}>Platform activity</Text>
                <Text style={[styles.count, { color: colors.muted }]}>
                  {hasFilters ? `${filtered.length} shown · ` : ''}
                  {logs.length} events · {formatTimezoneShort(displayTz)}
                </Text>
              </View>
              {filtered.map(({ entry, sentence, timeText }, idx) => (
                <View
                  key={entry.id}
                  style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
                >
                  <Text style={[styles.action, { color: colors.ink }]}>{sentence}</Text>
                  <Text style={[styles.time, { color: colors.muted }]}>
                    {timeText} {formatTimezoneShort(displayTz, new Date(entry.created_at))}
                  </Text>
                </View>
              ))}

              {canLoadMore ? (
                <View style={[styles.loadMoreWrap, { borderTopColor: colors.border }]}>
                  <AppButton
                    label={`Load more events (up to ${MAX_LIMIT})`}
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

      <TimezonePickerModal
        visible={pickerOpen}
        title="Display time zone"
        selected={displayTz}
        onSelect={handleSelectTz}
        onClose={() => setPickerOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  filterCard: { gap: 10 },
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
    minHeight: 34,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    padding: 14,
    borderBottomWidth: 1,
  },
  heading: { fontSize: 16, fontWeight: '700' },
  count: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  row: { padding: 14, gap: 4 },
  action: { fontSize: 14, fontWeight: '500' },
  time: { fontSize: 12, fontVariant: ['tabular-nums'] },
  loadMoreWrap: { padding: 12, borderTopWidth: 1 },
});

