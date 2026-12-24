import { Camera, Check, CheckSquare, FileText, Megaphone, RotateCcw } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppLoader } from '../../components/ui/AppLoader';
import { showToast } from '../../components/ui/AppToast';
import { recordCompletion, undoCompletion } from '../../api/board';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TimezoneBanner } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
import {
  canUndoCompletion,
  formatScheduledTime,
  formatTimestampInTz,
  formatTimezoneShort,
  isDue,
  minutesLate,
  parseMonthlySchedule,
  parseTimeToStoreMinutes,
  statusFor,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Checklist, Company, Task, TaskCompletion } from '../../types/domain';
import { CompletionModal } from './CompletionModal';

export function TodayScreen({
  company,
  userId,
  storeDate,
  now,
  displayTimezone,
  checklists,
  tasks,
  completions,
  loading,
  refreshing,
  error,
  onRetry,
  onRefreshPull,
  onChanged,
  onOpenAccount,
}: {
  company: Company;
  userId: string;
  storeDate: string;
  now: Date;
  displayTimezone?: string;
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRetry: () => void;
  onRefreshPull: () => void;
  onChanged: () => Promise<void>;
  onOpenAccount?: () => void;
}) {
  const activeTz = displayTimezone || company.timezone;
  const effectiveCompany = useMemo(
    () => ({ ...company, timezone: activeTz }),
    [company, activeTz]
  );
  const useTzCalc = activeTz !== company.timezone;
  const { colors } = useTheme();
  const [selectedChecklistId, setSelectedChecklistId] = useState<string>('all');
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [busyUndoId, setBusyUndoId] = useState<string | null>(null);
  const [modalTask, setModalTask] = useState<Task | null>(null);

  const completionByTask = useMemo(() => {
    const map = new Map<string, TaskCompletion>();
    for (const c of completions) {
      if (!c.undone_at) map.set(c.task_id, c);
    }
    return map;
  }, [completions]);

  const activeChecklistIds = useMemo(
    () => new Set(checklists.filter((c) => c.is_active).map((c) => c.id)),
    [checklists]
  );

  const dueTasks = useMemo(
    () =>
      tasks
        .filter((t) => activeChecklistIds.has(t.checklist_id) && isDue(t, storeDate, company))
        .sort(
          (a, b) =>
            parseTimeToStoreMinutes(a.scheduled_time, company.day_cutoff_hours) -
            parseTimeToStoreMinutes(b.scheduled_time, company.day_cutoff_hours)
        ),
    [tasks, activeChecklistIds, storeDate, company]
  );

  const totalDue = dueTasks.length;
  const doneCount = dueTasks.filter((t) => completionByTask.has(t.id)).length;
  const nextTask = dueTasks.find((t) => !completionByTask.has(t.id));

  const visibleChecklists = checklists.filter(
    (c) => c.is_active && (selectedChecklistId === 'all' || c.id === selectedChecklistId)
  );

  const handleTapTask = async (task: Task) => {
    if (completionByTask.has(task.id)) return;
    if (task.requires_photo || task.requires_note) {
      setModalTask(task);
      return;
    }
    setBusyTaskId(task.id);
    try {
      await recordCompletion({ taskId: task.id });
      await onChanged();
      showToast.success('Task completed', task.title);
    } catch (err) {
      showToast.error('Could not complete task', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleUndo = async (comp: TaskCompletion) => {
    setBusyUndoId(comp.id);
    try {
      await undoCompletion(comp.id);
      await onChanged();
      showToast.info('Check-off undone', comp.task_title_snapshot);
    } catch (err) {
      showToast.error('Could not undo', err instanceof Error ? err.message : 'Window may have expired.');
    } finally {
      setBusyUndoId(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.paper }]}>
        <AppLoader label="Loading today's checklist..." />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.padded, { backgroundColor: colors.paper }]}>
        <EmptyState
          icon={<CheckSquare size={22} color={colors.missed} />}
          title="Couldn't load today's checklists"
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
        timezone={activeTz}
        storeTimezone={company.timezone}
        now={now}
        label={activeTz !== company.timezone ? 'My time' : 'Store time'}
        actionLabel={onOpenAccount ? 'Change' : undefined}
        onAction={onOpenAccount}
      />

      {company.notice ? (
        <View
          style={[
            styles.notice,
            { backgroundColor: colors.lateSoft, borderColor: colors.saffron },
          ]}
        >
          <Megaphone size={18} color={colors.lateText} />
          <Text style={[styles.noticeText, { color: colors.ink }]}>{company.notice}</Text>
        </View>
      ) : null}

      <View style={styles.statsGrid}>
        <StatCard
          label="Done today"
          value={`${doneCount}/${totalDue}`}
          tone={doneCount === totalDue && totalDue > 0 ? 'success' : 'default'}
          hint={totalDue > 0 ? `${Math.round((doneCount / totalDue) * 100)}% complete` : 'No tasks due'}
          style={{ flex: 1 }}
        />
        <StatCard
          label="Remaining"
          value={Math.max(0, totalDue - doneCount)}
          tone={totalDue - doneCount === 0 && totalDue > 0 ? 'success' : 'late'}
          hint={nextTask ? `Next: ${formatScheduledTime(nextTask.scheduled_time)}` : 'All done'}
          style={{ flex: 1 }}
        />
      </View>

      {checklists.filter((c) => c.is_active).length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[{ id: 'all', name: 'All checklists' }, ...checklists.filter((c) => c.is_active)].map(
            (item) => {
              const active = selectedChecklistId === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setSelectedChecklistId(item.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.ink : colors.card,
                      borderColor: active ? colors.ink : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.paper : colors.ink },
                    ]}
                  >
                    {item.name}
                  </Text>
                </Pressable>
              );
            }
          )}
        </ScrollView>
      ) : null}

      {dueTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare size={22} color={colors.muted} />}
          title="No tasks scheduled today"
          description="Your manager hasn't scheduled any checklist items for today."
        />
      ) : (
        visibleChecklists.map((cl) => {
          const clTasks = dueTasks.filter((t) => t.checklist_id === cl.id);
          if (clTasks.length === 0) return null;
          const clDone = clTasks.filter((t) => completionByTask.has(t.id)).length;

          return (
            <AppCard key={cl.id} padded={false}>
              <View style={[styles.clHeader, { borderBottomColor: colors.border }]}>
                <View style={styles.clTitleRow}>
                  <Text style={[styles.clTitle, { color: colors.ink }]}>{cl.name}</Text>
                  <Text style={[styles.clCount, { color: colors.muted }]}>
                    {clDone}/{clTasks.length}
                  </Text>
                </View>
                <ProgressBar value={clDone} total={clTasks.length} />
              </View>

              {clTasks.map((task, idx) => {
                const comp = completionByTask.get(task.id) ?? null;
                const status = statusFor({
                  scheduledTime: task.scheduled_time,
                  targetStoreDate: storeDate,
                  company: effectiveCompany,
                  completion: comp,
                  now,
                  useTimezoneForCompletion: useTzCalc,
                });
                const lateMins = useTzCalc
                  ? minutesLate(comp, {
                      timezone: activeTz,
                      dayCutoffHours: company.day_cutoff_hours,
                    })
                  : minutesLate(comp);
                const isDone = Boolean(comp);
                const allowUndo =
                  comp && canUndoCompletion(comp, userId, 'employee', company.undo_minutes, now);

                return (
                  <View
                    key={task.id}
                    style={[
                      styles.taskRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={styles.taskInfo}>
                      <View style={styles.metaRow}>
                        <Text style={[styles.time, { color: colors.muted }]}>
                          {formatScheduledTime(task.scheduled_time)}
                        </Text>
                        <StatusBadge status={status} minutesLateCount={lateMins} />
                      </View>
                      <Text
                        style={[
                          styles.taskTitle,
                          { color: colors.ink },
                          isDone && styles.taskTitleDone,
                        ]}
                      >
                        {task.title}
                      </Text>
                      {(() => {
                        const cleanInst = parseMonthlySchedule(
                          task.instructions
                        ).cleanInstructions;
                        return cleanInst ? (
                          <Text style={[styles.inst, { color: colors.muted }]}>{cleanInst}</Text>
                        ) : null;
                      })()}
                      {!isDone && (task.requires_photo || task.requires_note) ? (
                        <View style={styles.reqRow}>
                          {task.requires_photo ? (
                            <View style={styles.reqItem}>
                              <Camera size={12} color={colors.muted} />
                              <Text style={[styles.reqText, { color: colors.muted }]}>Photo</Text>
                            </View>
                          ) : null}
                          {task.requires_note ? (
                            <View style={styles.reqItem}>
                              <FileText size={12} color={colors.muted} />
                              <Text style={[styles.reqText, { color: colors.muted }]}>Note</Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                      {comp ? (
                        <Text style={[styles.doneBy, { color: colors.muted }]}>
                          Done by {comp.completed_by_name_snapshot} at{' '}
                          {formatTimestampInTz(comp.completed_at, activeTz)}{' '}
                          {formatTimezoneShort(activeTz, new Date(comp.completed_at))}
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.taskAction}>
                      {isDone && comp ? (
                        allowUndo ? (
                          <AppButton
                            label="Undo"
                            variant="ghost"
                            size="sm"
                            loading={busyUndoId === comp.id}
                            onPress={() => handleUndo(comp)}
                            icon={<RotateCcw size={14} color={colors.ink} />}
                          />
                        ) : (
                          <View style={[styles.doneIcon, { backgroundColor: colors.successSoft }]}>
                            <Check size={18} color={colors.successText} />
                          </View>
                        )
                      ) : (
                        <AppButton
                          label="Done"
                          size="sm"
                          loading={busyTaskId === task.id}
                          onPress={() => handleTapTask(task)}
                        />
                      )}
                    </View>
                  </View>
                );
              })}
            </AppCard>
          );
        })
      )}

      <CompletionModal
        task={modalTask}
        companyId={company.id}
        userId={userId}
        storeDate={storeDate}
        onClose={() => setModalTask(null)}
        onSubmit={async ({ note, photoPath }) => {
          if (!modalTask) return;
          const title = modalTask.title;
          await recordCompletion({ taskId: modalTask.id, note, photoPath });
          setModalTask(null);
          await onChanged();
          showToast.success('Task completed', title);
        }}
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
  padded: {
    flex: 1,
    padding: 16,
  },
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  chips: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  clHeader: {
    padding: 16,
    gap: 10,
    borderBottomWidth: 1,
  },
  clTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  clCount: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  taskInfo: {
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  time: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  taskTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  taskTitleDone: {
    opacity: 0.72,
  },
  inst: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 17,
  },
  reqRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  reqItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reqText: {
    fontSize: 11,
    fontWeight: '500',
  },
  doneBy: {
    marginTop: 4,
    fontSize: 11,
  },
  taskAction: {
    minWidth: 74,
    alignItems: 'flex-end',
  },
  doneIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
