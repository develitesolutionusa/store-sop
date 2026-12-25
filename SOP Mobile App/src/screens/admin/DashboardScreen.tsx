import { Camera, LayoutDashboard, RotateCcw } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppLoader } from '../../components/ui/AppLoader';
import { showToast } from '../../components/ui/AppToast';
import { undoCompletion } from '../../api/board';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { PhotoPreviewModal } from '../../components/ui/PhotoPreviewModal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TimezoneBanner } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
import {
  formatScheduledTime,
  formatTimestampInTz,
  formatTimezoneShort,
  isDue,
  secondsLate,
  parseTimeToStoreMinutes,
  statusFor,
} from '../../lib/time';
import type { Checklist, Company, Task, TaskCompletion } from '../../types/domain';

export function DashboardScreen({
  company,
  storeDate,
  now,
  checklists,
  tasks,
  completions,
  loading,
  refreshing,
  error,
  onRetry,
  onRefreshPull,
  onChanged,
  onOpenSettings,
}: {
  company: Company;
  storeDate: string;
  now: Date;
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRetry: () => void;
  onRefreshPull: () => void;
  onChanged: () => Promise<void>;
  onOpenSettings?: () => void;
}) {
  const { colors } = useTheme();
  const [busyUndoId, setBusyUndoId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ path: string; title: string } | null>(null);

  const compByTask = useMemo(() => {
    const map = new Map<string, TaskCompletion>();
    for (const c of completions) {
      if (!c.undone_at) map.set(c.task_id, c);
    }
    return map;
  }, [completions]);

  const activeChecklists = useMemo(
    () => checklists.filter((c) => c.is_active),
    [checklists]
  );

  const dueTasks = useMemo(() => {
    const activeIds = new Set(activeChecklists.map((c) => c.id));
    return tasks
      .filter((t) => activeIds.has(t.checklist_id) && isDue(t, storeDate, company))
      .sort(
        (a, b) =>
          parseTimeToStoreMinutes(a.scheduled_time, company.day_cutoff_hours) -
          parseTimeToStoreMinutes(b.scheduled_time, company.day_cutoff_hours)
      );
  }, [tasks, activeChecklists, storeDate, company]);

  const counts = useMemo(() => {
    let onTime = 0;
    let late = 0;
    let missed = 0;
    let pending = 0;
    for (const t of dueTasks) {
      const s = statusFor({
        scheduledTime: t.scheduled_time,
        targetStoreDate: storeDate,
        company,
        completion: compByTask.get(t.id) ?? null,
        now,
      });
      if (s === 'on_time') onTime++;
      else if (s === 'late') late++;
      else if (s === 'missed') missed++;
      else pending++;
    }
    return { onTime, late, missed, pending, total: dueTasks.length };
  }, [dueTasks, storeDate, company, compByTask, now]);

  const handleUndo = async (comp: TaskCompletion) => {
    setBusyUndoId(comp.id);
    try {
      await undoCompletion(comp.id);
      await onChanged();
      showToast.info('Check-off undone', comp.task_title_snapshot);
    } catch (err) {
      showToast.error('Could not undo', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusyUndoId(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.paper }]}>
        <AppLoader label="Loading dashboard..." />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.padded, { backgroundColor: colors.paper }]}>
        <EmptyState
          icon={<LayoutDashboard size={22} color={colors.missed} />}
          title="Couldn't load dashboard"
          description={error}
          actionLabel="Retry"
          onAction={onRetry}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefreshPull} tintColor={colors.saffron} />
      }
    >
      <TimezoneBanner
        timezone={company.timezone}
        now={now}
        actionLabel={onOpenSettings ? 'Change' : undefined}
        onAction={onOpenSettings}
      />
      <View style={styles.gridRow}>
        <StatCard label="On time" value={counts.onTime} tone="success" style={{ flex: 1 }} />
        <StatCard label="Late" value={counts.late} tone={counts.late > 0 ? 'late' : 'default'} style={{ flex: 1 }} />
      </View>
      <View style={styles.gridRow}>
        <StatCard label="Missed" value={counts.missed} tone={counts.missed > 0 ? 'missed' : 'default'} style={{ flex: 1 }} />
        <StatCard label="Pending" value={counts.pending} hint={`of ${counts.total} due`} style={{ flex: 1 }} />
      </View>

      <AppCard>
        <View style={styles.progHeader}>
          <Text style={[styles.heading, { color: colors.ink }]}>Today&apos;s completion</Text>
          <Text style={[styles.pct, { color: colors.ink }]}>
            {counts.total > 0 ? Math.round(((counts.onTime + counts.late) / counts.total) * 100) : 0}%
          </Text>
        </View>
        <View style={{ marginTop: 10 }}>
          <ProgressBar value={counts.onTime + counts.late} total={counts.total} />
        </View>
      </AppCard>

      {dueTasks.length === 0 ? (
        <EmptyState
          icon={<LayoutDashboard size={22} color={colors.muted} />}
          title="No tasks scheduled today"
          description="Create or restore tasks in the Tasks tab to start tracking today's shift."
        />
      ) : null}

      {activeChecklists.map((cl) => {
        const clTasks = dueTasks.filter((t) => t.checklist_id === cl.id);
        if (clTasks.length === 0) return null;
        return (
          <AppCard key={cl.id} padded={false}>
            <View style={[styles.clHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.heading, { color: colors.ink }]}>{cl.name}</Text>
              <Text style={[styles.countText, { color: colors.muted }]}>
                {clTasks.filter((t) => compByTask.has(t.id)).length}/{clTasks.length}
              </Text>
            </View>
            {clTasks.map((t, idx) => {
              const comp = compByTask.get(t.id) ?? null;
              const status = statusFor({
                scheduledTime: t.scheduled_time,
                targetStoreDate: storeDate,
                company,
                completion: comp,
                now,
              });
              return (
                <View
                  key={t.id}
                  style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={styles.metaRow}>
                      <Text style={[styles.time, { color: colors.muted }]}>
                        {formatScheduledTime(t.scheduled_time)}
                      </Text>
                      <StatusBadge
                        status={status}
                        secondsLateCount={secondsLate(comp, {
                          timezone: company.timezone,
                          dayCutoffHours: company.day_cutoff_hours,
                        })}
                      />
                    </View>
                    <Text style={[styles.title, { color: colors.ink }]}>{t.title}</Text>
                    <Text style={[styles.sub, { color: colors.muted }]}>
                      {comp
                        ? `${comp.completed_by_name_snapshot} at ${formatTimestampInTz(comp.completed_at, company.timezone)} ${formatTimezoneShort(company.timezone, new Date(comp.completed_at))}`
                        : 'Not marked done'}
                    </Text>
                    {comp?.note ? (
                      <Text style={[styles.note, { color: colors.ink }]}>Note: {comp.note}</Text>
                    ) : null}
                  </View>
                  {comp ? (
                    <View style={styles.actions}>
                      {comp.photo_path ? (
                        <AppButton
                          label="Photo"
                          variant="ghost"
                          size="sm"
                          onPress={() => setPreview({ path: comp.photo_path!, title: t.title })}
                          icon={<Camera size={13} color={colors.ink} />}
                        />
                      ) : null}
                      <AppButton
                        label="Undo"
                        variant="ghost"
                        size="sm"
                        loading={busyUndoId === comp.id}
                        onPress={() => handleUndo(comp)}
                        icon={<RotateCcw size={13} color={colors.ink} />}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </AppCard>
        );
      })}

      <PhotoPreviewModal
        photoPath={preview?.path ?? null}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  padded: { flex: 1, padding: 16 },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  gridRow: { flexDirection: 'row', gap: 12 },
  progHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 16, fontWeight: '700' },
  pct: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  clHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  countText: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  row: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  time: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 2 },
  note: { fontSize: 12, marginTop: 3 },
  actions: { alignItems: 'flex-end', gap: 6 },
});
