import { ScrollText, Search, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchCompanyAuditLog, fetchCompanyProfilesMap } from '../../api/reports';
import { useTheme } from '../../hooks/useTheme';
import { formatDateTimeInTz, formatTimezoneShort } from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { AuditLog, Company } from '../../types/domain';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppLoader } from './AppLoader';
import { EmptyState } from './EmptyState';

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

function formatAuditSentence(entry: AuditLog): string {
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

export function AuditLogModal({
  visible,
  company,
  onClose,
}: {
  visible: boolean;
  company: Company;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [actorNames, setActorNames] = useState<Record<string, string>>({});
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<AuditCategory>('all');

  const load = useCallback(
    async (nextLimit = limit, isPull = false) => {
      if (isPull) setRefreshing(true);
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
    if (visible) {
      void load(limit, false);
    }
  }, [visible, limit, load]);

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

  const hasFilters = Boolean(search.trim()) || category !== 'all';
  const canLoadMore = logs.length >= limit && limit < MAX_LIMIT;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.screen,
          {
            backgroundColor: colors.paper,
            paddingTop: Math.max(insets.top, 12),
          },
        ]}
      >
        <View
          style={[
            styles.header,
            { backgroundColor: colors.card, borderBottomColor: colors.border },
          ]}
        >
          <View style={styles.titleRow}>
            <ScrollText size={19} color={colors.saffron} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.headerTitle, { color: colors.ink }]}>Company audit log</Text>
              <Text style={[styles.headerSub, { color: colors.muted }]}>
                {logs.length > 0
                  ? `${hasFilters ? `${filtered.length} shown · ` : ''}Latest ${logs.length} · ${formatTimezoneShort(company.timezone)}`
                  : `Times in ${formatTimezoneShort(company.timezone)}`}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close audit log"
            onPress={onClose}
            hitSlop={8}
            style={styles.closeBtn}
          >
            <X size={20} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.container,
            { paddingBottom: Math.max(insets.bottom, 16) + 16 },
          ]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(limit, true)}
              tintColor={colors.saffron}
            />
          }
        >
          {loading && logs.length === 0 ? (
            <AppLoader label="Loading audit log..." style={{ marginTop: 40 }} />
          ) : error && logs.length === 0 ? (
            <EmptyState
              icon={<ScrollText size={22} color={colors.missed} />}
              title="Couldn't load audit log"
              description={error}
              actionLabel="Retry"
              onAction={() => void load(limit, false)}
            />
          ) : logs.length === 0 ? (
            <EmptyState
              icon={<ScrollText size={22} color={colors.muted} />}
              title="No activity logged yet"
              description="Changes to tasks, staff, settings, and undo actions will appear here."
            />
          ) : (
            <>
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
                    placeholder="Search person, task, staff, or action..."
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
                      { key: 'tasks', label: `Tasks (${counts.tasks})` },
                      { key: 'staff', label: `Staff (${counts.staff})` },
                      { key: 'settings', label: `Settings (${counts.settings})` },
                      { key: 'undo', label: `Undo (${counts.undo})` },
                    ] as Array<{ key: AuditCategory; label: string }>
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
                  icon={<ScrollText size={22} color={colors.muted} />}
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
                  {filtered.map(({ entry, actor, sentence }, idx) => (
                    <View
                      key={entry.id}
                      style={[
                        styles.row,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.sentence, { color: colors.ink }]}>
                        <Text style={styles.actor}>{actor}</Text>
                        {' · '}
                        {sentence}
                      </Text>
                      <Text style={[styles.time, { color: colors.muted }]}>
                        {formatDateTimeInTz(entry.created_at, company.timezone)}{' '}
                        {formatTimezoneShort(company.timezone, new Date(entry.created_at))}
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
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  headerSub: { fontSize: 11, marginTop: 1, fontVariant: ['tabular-nums'] },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { padding: 16, gap: 12 },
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
  row: { padding: 14, gap: 4 },
  sentence: { fontSize: 14, lineHeight: 20 },
  actor: { fontWeight: '700' },
  time: { fontSize: 12, fontVariant: ['tabular-nums'] },
  loadMoreWrap: { padding: 12, borderTopWidth: 1 },
});
