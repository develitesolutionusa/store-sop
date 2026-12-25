import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Camera, RotateCcw, Users } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import { undoCompletion } from '@/src/api/board';
import { fetchCompanyEmployees } from '@/src/api/employees';
import { fetchCompletionsRange } from '@/src/api/reports';
import {
  formatScheduledTime,
  formatTimestampInTz,
  formatTimezoneShort,
  isDue,
  secondsLate,
  parseTimeToStoreMinutes,
  shiftIsoDate,
  statusFor,
} from '@/src/lib/time';
import { StatCard } from '@/src/components/ui/stat-card';
import { Card } from '@/src/components/ui/card';
import { ProgressBar } from '@/src/components/ui/progress-bar';
import { StatusIconCircle, StatusPill } from '@/src/components/ui/status-badge';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import { PhotoPreviewDialog } from '@/src/components/ui/photo-preview-dialog';
import { TimezoneBanner } from '@/src/components/ui/timezone-bar';
import { useToast } from '@/src/components/ui/toast';
import type { Checklist, Company, Profile, Task, TaskCompletion } from '@/src/types/domain';

export function AdminDashboardTab({
  company,
  storeDate,
  now,
  checklists,
  tasks,
  completions,
  loading,
  error,
  onRetry,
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
  error: string | null;
  onRetry: () => void;
  onChanged: () => Promise<void>;
  onOpenSettings?: () => void;
}) {
  const { pushToast } = useToast();
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [weekCompletions, setWeekCompletions] = useState<TaskCompletion[]>([]);
  const [scoreLoading, setScoreLoading] = useState(true);
  const [busyUndoId, setBusyUndoId] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ path: string; title: string } | null>(
    null
  );

  useEffect(() => {
    if (!storeDate) return;
    let active = true;
    setScoreLoading(true);
    const fromDate = shiftIsoDate(storeDate, -6);
    Promise.all([
      fetchCompanyEmployees(company.id),
      fetchCompletionsRange(company.id, fromDate, storeDate),
    ])
      .then(([emps, comps]) => {
        if (!active) return;
        setEmployees(emps.filter((e) => e.is_active));
        setWeekCompletions(comps);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setScoreLoading(false);
      });

    return () => {
      active = false;
    };
  }, [company.id, storeDate, completions.length]);

  const completionByTaskId = useMemo(() => {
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

  const checklistNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of checklists) m.set(c.id, c.name);
    return m;
  }, [checklists]);

  const metrics = useMemo(() => {
    let done = 0;
    let late = 0;
    let missed = 0;
    const attentionList: Task[] = [];

    for (const task of dueTasks) {
      const comp = completionByTaskId.get(task.id) ?? null;
      const st = statusFor({
        scheduledTime: task.scheduled_time,
        targetStoreDate: storeDate,
        company,
        completion: comp,
        now,
      });
      if (comp) {
        done += 1;
        if (st === 'late') late += 1;
      } else if (st === 'missed') {
        missed += 1;
        attentionList.push(task);
      }
    }

    const stillToDo = Math.max(0, dueTasks.length - done);
    return { done, late, missed, stillToDo, attentionList };
  }, [dueTasks, completionByTaskId, storeDate, company, now]);

  const scorecard = useMemo(() => {
    return employees.map((emp) => {
      const mine = weekCompletions.filter((c) => c.completed_by === emp.id);
      const total = mine.length;
      const lateCount = mine.filter(
        (c) => c.minutes_after_scheduled > company.grace_minutes
      ).length;
      const onTimePct = total > 0 ? Math.round(((total - lateCount) / total) * 100) : 100;
      return {
        id: emp.id,
        name: emp.full_name,
        total,
        lateCount,
        onTimePct,
      };
    });
  }, [employees, weekCompletions, company.grace_minutes]);

  const handleUndo = async (comp: TaskCompletion) => {
    setBusyUndoId(comp.id);
    try {
      await undoCompletion(comp.id);
      await onChanged();
      pushToast({ tone: 'info', message: `Undid "${comp.task_title_snapshot}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not undo check-off.',
      });
    } finally {
      setBusyUndoId(null);
    }
  };

  if (loading) {
    return (
      <div className="card-surface flex h-72 items-center justify-center">
        <AppLoader label="Loading dashboard..." />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<AlertTriangle className="h-6 w-6" />}
        title="Couldn't load today's dashboard"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <TimezoneBanner
        timezone={company.timezone}
        now={now}
        actionLabel={onOpenSettings ? 'Change' : undefined}
        onAction={onOpenSettings}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Done today"
          value={metrics.done}
          tone="success"
          hint={`Out of ${dueTasks.length} scheduled`}
        />
        <StatCard
          label="Late"
          value={metrics.late}
          tone={metrics.late > 0 ? 'late' : 'default'}
          hint={`After ${company.grace_minutes} min grace`}
        />
        <StatCard
          label="Missed"
          value={metrics.missed}
          tone={metrics.missed > 0 ? 'missed' : 'default'}
          hint="Past due & unmarked"
        />
        <StatCard
          label="Still to do today"
          value={metrics.stillToDo}
          hint="Remaining tasks"
        />
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-line)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-[#C0392B]" />
            <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
              Needs attention now
            </h2>
          </div>
          <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
            {metrics.attentionList.length} overdue
          </span>
        </div>

        {metrics.attentionList.length === 0 ? (
          <div className="px-5 py-6 text-sm text-[var(--text-muted)]">
            No missed tasks right now. Everything scheduled earlier today is on track.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-line)]">
            {metrics.attentionList.map((task) => (
              <li
                key={task.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <StatusIconCircle status="missed" />
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-[var(--text-ink)]">{task.title}</p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {checklistNameById.get(task.checklist_id) || 'Checklist'}
                      <span aria-hidden="true"> · </span>
                      Due {formatScheduledTime(task.scheduled_time)}
                    </p>
                  </div>
                </div>
                <StatusPill status="missed" />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="space-y-5">
        {activeChecklists.map((checklist) => {
          const listTasks = dueTasks.filter((t) => t.checklist_id === checklist.id);
          const doneCount = listTasks.filter((t) => completionByTaskId.has(t.id)).length;

          return (
            <Card key={checklist.id} padding="none" className="overflow-hidden">
              <div className="border-b border-[var(--border-line)] p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
                    {checklist.name}
                  </h2>
                  <span className="text-sm font-medium text-[var(--text-muted)] tabular-nums">
                    {doneCount}/{listTasks.length} done
                  </span>
                </div>
                <div className="mt-3">
                  <ProgressBar done={doneCount} total={listTasks.length} />
                </div>
              </div>

              {listTasks.length === 0 ? (
                <div className="px-5 py-6 text-sm text-[var(--text-muted)]">
                  No tasks scheduled in this checklist today.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-line)]">
                  {listTasks.map((task) => {
                    const comp = completionByTaskId.get(task.id) ?? null;
                    const status = statusFor({
                      scheduledTime: task.scheduled_time,
                      targetStoreDate: storeDate,
                      company,
                      completion: comp,
                      now,
                    });

                    return (
                      <li
                        key={task.id}
                        className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <StatusIconCircle status={status} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                                {formatScheduledTime(task.scheduled_time)}
                              </span>
                              <StatusPill
                                status={status}
                                secondsLateCount={secondsLate(comp, {
                                  timezone: company.timezone,
                                  dayCutoffHours: company.day_cutoff_hours,
                                })}
                              />
                            </div>
                            <p className="mt-0.5 text-sm font-medium text-[var(--text-ink)]">
                              {task.title}
                            </p>
                            {comp && (
                              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                {comp.completed_by_name_snapshot} at{' '}
                                <span className="tabular-nums">
                                  {formatTimestampInTz(comp.completed_at, company.timezone)}{' '}
                                  <span className="opacity-75">
                                    {formatTimezoneShort(
                                      company.timezone,
                                      new Date(comp.completed_at)
                                    )}
                                  </span>
                                </span>
                                {comp.note ? ` · "${comp.note}"` : ''}
                              </p>
                            )}
                          </div>
                        </div>

                        {comp && (
                          <div className="flex items-center gap-2 shrink-0">
                            {comp.photo_path && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setPreviewPhoto({
                                    path: comp.photo_path!,
                                    title: task.title,
                                  })
                                }
                              >
                                <Camera className="h-3.5 w-3.5" />
                                Photo
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              loading={busyUndoId === comp.id}
                              onClick={() => handleUndo(comp)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Undo
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          );
        })}
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-[var(--border-line)] px-5 py-4">
          <Users className="h-5 w-5 text-[#E8A317]" />
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
              Last 7 days scorecard
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Active employees from {shiftIsoDate(storeDate, -6)} to {storeDate}
            </p>
          </div>
        </div>

        {scoreLoading ? (
          <div className="flex items-center justify-center p-8">
            <AppLoader variant="ring" size={24} label="Loading scorecard..." />
          </div>
        ) : scorecard.length === 0 ? (
          <div className="p-5 text-sm text-[var(--text-muted)]">
            No active employees yet. Add staff in the Employees tab.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-line)] bg-[var(--bg-secondary)] text-xs text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 sm:px-5 py-3 font-medium whitespace-nowrap">Employee</th>
                  <th className="px-4 sm:px-5 py-3 font-medium text-right whitespace-nowrap">Tasks done</th>
                  <th className="px-4 sm:px-5 py-3 font-medium text-right whitespace-nowrap">Late count</th>
                  <th className="px-4 sm:px-5 py-3 font-medium text-right whitespace-nowrap">On-time rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-line)]">
                {scorecard.map((row) => {
                  const rateTone =
                    row.total === 0
                      ? 'text-[var(--text-muted)]'
                      : row.onTimePct >= 90
                        ? 'text-[#2F8F5B] dark:text-[#57CF8D] font-semibold'
                        : row.onTimePct >= 75
                          ? 'text-[#D9822B] dark:text-[#F2A65A] font-semibold'
                          : 'text-[#C0392B] dark:text-[#F4766A] font-semibold';
                  const rateLabel =
                    row.total === 0
                      ? 'No check-offs'
                      : row.onTimePct >= 90
                        ? `${row.onTimePct}% (Strong)`
                        : row.onTimePct >= 75
                          ? `${row.onTimePct}% (Watch)`
                          : `${row.onTimePct}% (Needs coaching)`;

                  return (
                    <tr key={row.id}>
                      <td className="px-4 sm:px-5 py-3 font-medium text-[var(--text-ink)] whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="px-4 sm:px-5 py-3 text-right tabular-nums text-[var(--text-ink)] whitespace-nowrap">
                        {row.total}
                      </td>
                      <td className="px-4 sm:px-5 py-3 text-right tabular-nums text-[var(--text-ink)] whitespace-nowrap">
                        {row.lateCount}
                      </td>
                      <td className={`px-4 sm:px-5 py-3 text-right tabular-nums whitespace-nowrap ${rateTone}`}>
                        {rateLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <PhotoPreviewDialog
        photoPath={previewPhoto?.path ?? null}
        title={previewPhoto?.title}
        onClose={() => setPreviewPhoto(null)}
      />
    </div>
  );
}
