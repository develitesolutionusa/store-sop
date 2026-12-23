import { Camera, History } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppLoader } from '../../components/ui/AppLoader';
import { fetchEmployeeHistory } from '../../api/board';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { PhotoPreviewModal } from '../../components/ui/PhotoPreviewModal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useTheme } from '../../hooks/useTheme';
import {
  formatTimestampInTz,
  formatTimezoneShort,
  minutesAfterScheduledInTz,
  minutesLate,
} from '../../lib/time';
import type { Company, TaskCompletion } from '../../types/domain';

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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ path: string; title: string } | null>(null);

  const load = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        setRows(await fetchEmployeeHistory(userId, 40));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load history.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.paper }]}>
        <AppLoader label="Loading work history..." />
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
          icon={<History size={22} color={colors.missed} />}
          title="Couldn't load your work history"
          description={error}
          actionLabel="Retry"
          onAction={() => load(false)}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<History size={22} color={colors.muted} />}
          title="No check-offs recorded yet"
          description="Complete tasks on the Today tab and your recent check-offs will appear here."
        />
      ) : (
        <AppCard padded={false}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.ink }]}>
              Last {rows.length} check-offs
            </Text>
            <Text style={[styles.meta, { color: colors.muted }]}>
              Times in {formatTimezoneShort(activeTz)} ({activeTz})
            </Text>
          </View>
          {rows.map((item, idx) => {
            const useTzCalc = activeTz !== company.timezone;
            const minsAfter = useTzCalc
              ? minutesAfterScheduledInTz(item, activeTz, company.day_cutoff_hours)
              : item.minutes_after_scheduled;
            const status = minsAfter > company.grace_minutes ? 'late' : 'on_time';
            const lateMins = useTzCalc
              ? minutesLate(item, {
                  timezone: activeTz,
                  dayCutoffHours: company.day_cutoff_hours,
                })
              : minutesLate(item);
            return (
              <View
                key={item.id}
                style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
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
                  <StatusBadge status={status} minutesLateCount={lateMins} />
                  {item.photo_path ? (
                    <AppButton
                      label="Photo"
                      variant="ghost"
                      size="sm"
                      onPress={() =>
                        setPreview({ path: item.photo_path!, title: item.task_title_snapshot })
                      }
                      icon={<Camera size={13} color={colors.ink} />}
                    />
                  ) : null}
                </View>
              </View>
            );
          })}
        </AppCard>
      )}

      <PhotoPreviewModal
        photoPath={preview?.path ?? null}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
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
    paddingBottom: 32,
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
});
