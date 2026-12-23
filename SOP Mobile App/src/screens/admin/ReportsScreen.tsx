import { Calendar, Camera, ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppLoader } from '../../components/ui/AppLoader';
import { fetchBoardData } from '../../api/board';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { PhotoPreviewModal } from '../../components/ui/PhotoPreviewModal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TimezoneBanner } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
import {
  formatScheduledTime,
  formatTimestampInTz,
  formatTimezoneShort,
  isDue,
  minutesLate,
  parseTimeToStoreMinutes,
  shiftIsoDate,
  statusFor,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Checklist, Company, Task, TaskCompletion } from '../../types/domain';

export function ReportsScreen({
  company,
  todayStoreDate,
  now,
}: {
  company: Company;
  todayStoreDate: string;
  now: Date;
}) {
  const { colors } = useTheme();
  const [selectedDate, setSelectedDate] = useState(todayStoreDate);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [completions, setCompletions] = useState<TaskCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ path: string; title: string } | null>(null);

  const load = useCallback(
    async (isPull = false) => {
      if (!selectedDate) return;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetchBoardData(company.id, selectedDate, true);
        setChecklists(res.checklists);
        setTasks(res.tasks);
        setCompletions(res.completions);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load daily report.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [company.id, selectedDate]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  const activeChecklistIds = new Set(checklists.filter((c) => c.is_active).map((c) => c.id));
  const compByTask = new Map<string, TaskCompletion>();
  for (const c of completions) {
    if (!c.undone_at) compByTask.set(c.task_id, c);
  }

  const rows = [
    ...completions
      .filter((c) => !c.undone_at)
      .map((c) => ({
        key: c.id,
        title: c.task_title_snapshot,
        scheduledTime: c.scheduled_time_snapshot,
        comp: c as TaskCompletion | null,
      })),
    ...tasks
      .filter(
        (t) =>
          activeChecklistIds.has(t.checklist_id) &&
          !compByTask.has(t.id) &&
          isDue(t, selectedDate, company)
      )
      .map((t) => ({
        key: `${selectedDate}-${t.id}`,
        title: t.title,
        scheduledTime: t.scheduled_time,
        comp: null as TaskCompletion | null,
      })),
  ].sort(
    (a, b) =>
      parseTimeToStoreMinutes(a.scheduledTime, company.day_cutoff_hours) -
      parseTimeToStoreMinutes(b.scheduledTime, company.day_cutoff_hours)
  );

  const canGoNext = selectedDate < todayStoreDate;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.saffron} />
      }
    >
      <AppCard style={styles.dateBar}>
        <Pressable
          accessibilityLabel="Previous day"
          onPress={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
          style={[styles.navBtn, { backgroundColor: colors.secondary }]}
        >
          <ChevronLeft size={20} color={colors.ink} />
        </Pressable>
        <View style={styles.dateCenter}>
          <Calendar size={16} color={colors.saffron} />
          <Text style={[styles.dateText, { color: colors.ink }]}>{selectedDate}</Text>
        </View>
        <Pressable
          accessibilityLabel="Next day"
          disabled={!canGoNext}
          onPress={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
          style={[
            styles.navBtn,
            { backgroundColor: colors.secondary, opacity: canGoNext ? 1 : 0.35 },
          ]}
        >
          <ChevronRight size={20} color={colors.ink} />
        </Pressable>
      </AppCard>

      <TimezoneBanner timezone={company.timezone} now={now} />

      {loading ? (
        <AppLoader label="Loading report..." style={{ marginTop: 40 }} />
      ) : error ? (
        <EmptyState
          icon={<Calendar size={22} color={colors.missed} />}
          title="Couldn't load report"
          description={error}
          actionLabel="Retry"
          onAction={() => load(false)}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Calendar size={22} color={colors.muted} />}
          title="No tasks on this date"
          description="Use the arrows above to browse another store date."
        />
      ) : (
        <AppCard padded={false}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.ink }]}>Daily log</Text>
            <Text style={[styles.count, { color: colors.muted }]}>{rows.length} items</Text>
          </View>
          {rows.map((r, idx) => {
            const status = statusFor({
              scheduledTime: r.scheduledTime,
              targetStoreDate: selectedDate,
              company,
              completion: r.comp,
              now,
            });
            return (
              <View
                key={r.key}
                style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.metaRow}>
                    <Text style={[styles.time, { color: colors.muted }]}>
                      {formatScheduledTime(r.scheduledTime)}
                    </Text>
                    <StatusBadge status={status} minutesLateCount={minutesLate(r.comp)} />
                  </View>
                  <Text style={[styles.title, { color: colors.ink }]}>{r.title}</Text>
                  <Text style={[styles.sub, { color: colors.muted }]}>
                    {r.comp
                      ? `${r.comp.completed_by_name_snapshot} at ${formatTimestampInTz(r.comp.completed_at, company.timezone)} ${formatTimezoneShort(company.timezone, new Date(r.comp.completed_at))}`
                      : 'Not marked done'}
                  </Text>
                  {r.comp?.note ? (
                    <Text style={[styles.note, { color: colors.ink }]}>Note: {r.comp.note}</Text>
                  ) : null}
                </View>
                {r.comp?.photo_path ? (
                  <AppButton
                    label="Photo"
                    variant="ghost"
                    size="sm"
                    onPress={() => setPreview({ path: r.comp!.photo_path!, title: r.title })}
                    icon={<Camera size={13} color={colors.ink} />}
                  />
                ) : null}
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
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateText: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  heading: { fontSize: 16, fontWeight: '700' },
  count: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  row: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  time: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 2 },
  note: { fontSize: 12, marginTop: 3 },
});
