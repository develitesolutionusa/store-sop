import { Activity } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { fetchPlatformAuditLog } from '../../api/companies';
import { AppCard } from '../../components/ui/AppCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { useTheme } from '../../hooks/useTheme';
import { formatDateTimeInTz } from '../../lib/time';
import type { AuditLog } from '../../types/domain';

export function ActivityScreen() {
  const { colors } = useTheme();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago';

  const load = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setLogs(await fetchPlatformAuditLog(100));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load activity.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.paper }]}>
        <ActivityIndicator size="large" color={colors.saffron} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.saffron} />
      }
    >
      {error ? (
        <EmptyState
          icon={<Activity size={22} color={colors.missed} />}
          title="Couldn't load activity"
          description={error}
          actionLabel="Retry"
          onAction={() => load(false)}
        />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<Activity size={22} color={colors.muted} />}
          title="No platform events yet"
          description="Company creation, plan updates, pauses, and admin code resets appear here."
        />
      ) : (
        <AppCard padded={false}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.ink }]}>Platform activity</Text>
            <Text style={[styles.count, { color: colors.muted }]}>{logs.length} events</Text>
          </View>
          {logs.map((entry, idx) => (
            <View
              key={entry.id}
              style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
            >
              <Text style={[styles.action, { color: colors.ink }]}>
                {entry.action} ({entry.entity})
              </Text>
              <Text style={[styles.time, { color: colors.muted }]}>
                {formatDateTimeInTz(entry.created_at, localTz)}
              </Text>
            </View>
          ))}
        </AppCard>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, paddingBottom: 32 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  heading: { fontSize: 16, fontWeight: '700' },
  count: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  row: { padding: 14, gap: 4 },
  action: { fontSize: 14, fontWeight: '500' },
  time: { fontSize: 12, fontVariant: ['tabular-nums'] },
});
