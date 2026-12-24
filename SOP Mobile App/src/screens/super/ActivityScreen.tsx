import AsyncStorage from '@react-native-async-storage/async-storage';
import { Activity } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppLoader } from '../../components/ui/AppLoader';
import { fetchPlatformAuditLog } from '../../api/companies';
import { AppCard } from '../../components/ui/AppCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { TimezoneBanner, TimezonePickerModal } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
import {
  detectDeviceTimezone,
  formatDateTimeInTz,
  formatTimezoneShort,
  isValidTimezone,
} from '../../lib/time';
import type { AuditLog } from '../../types/domain';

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
    return companyName
      ? `Changed plan for "${companyName}"${planLabel}`
      : `Changed company plan${planLabel}`;
  }
  if (act.includes('reset_code')) {
    return companyName
      ? `Issued new admin code for "${companyName}"`
      : 'Issued a new admin code';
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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localTz, setLocalTz] = useState<string>(() => detectDeviceTimezone());
  const [pickerOpen, setPickerOpen] = useState(false);

  const displayTz = controlledTz ?? localTz;

  useEffect(() => {
    if (controlledTz) return;
    AsyncStorage.getItem(SUPER_TZ_KEY)
      .then((saved) => {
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
        <AppLoader label="Loading platform activity..." />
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
        <>
          <TimezoneBanner
            timezone={displayTz}
            now={new Date()}
            label="Display time"
            actionLabel="Change"
            onAction={() => setPickerOpen(true)}
          />
          <AppCard padded={false}>
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
              <Text style={[styles.heading, { color: colors.ink }]}>Platform activity</Text>
              <Text style={[styles.count, { color: colors.muted }]}>
                {logs.length} events · {formatTimezoneShort(displayTz)}
              </Text>
            </View>
            {logs.map((entry, idx) => (
              <View
                key={entry.id}
                style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
              >
                <Text style={[styles.action, { color: colors.ink }]}>
                  {formatPlatformEvent(entry)}
                </Text>
                <Text style={[styles.time, { color: colors.muted }]}>
                  {formatDateTimeInTz(entry.created_at, displayTz)}{' '}
                  {formatTimezoneShort(displayTz, new Date(entry.created_at))}
                </Text>
              </View>
            ))}
          </AppCard>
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
