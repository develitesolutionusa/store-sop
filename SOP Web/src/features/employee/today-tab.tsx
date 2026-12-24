import { useEffect, useMemo, useState } from 'react';
import { AppLoader } from '@/src/components/ui/loader';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Megaphone,
  RotateCcw,
} from 'lucide-react';
import { recordCompletion, undoCompletion } from '@/src/api/board';
import { getSignedPhotoUrl } from '@/src/api/photos';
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
import { CompletionDialog } from '@/src/features/employee/completion-dialog';
import type { Checklist, Company, Task, TaskCompletion } from '@/src/types/domain';

type FilterMode = 'all' | 'todo' | 'done';

function PhotoThumb({
  path,
  label,
  onOpen,
}: {
  path: string;
  label: string;
  onOpen: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getSignedPhotoUrl(path)
      .then((signed) => {
        if (active) setUrl(signed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [path]);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`View photo for ${label}`}
      className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-secondary)] px-2.5 text-xs font-medium text-[var(--text-ink)] hover:border-[#E8A317] cursor-pointer"
    >
      {url ? (
        <img
          src={url}
          alt={label}
          className="h-7 w-7 rounded object-cover"
        />
      ) : (
        <Camera className="h-4 w-4 text-[var(--text-muted)]" />
      )}
      <span>Photo</span>
    </button>
  );
}

export function EmployeeTodayTab({
  company,
  userId,
  storeDate,
  now,
  displayTimezone,
  checklists,
  tasks,
  completions,
  loading,
  error,
  isOnline,
  onRetry,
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
  error: string | null;
  isOnline: boolean;
  onRetry: () => void;
  onChanged: () => Promise<void>;
  onOpenAccount?: () => void;
}) {
  const activeTz = displayTimezone || company.timezone;
  const effectiveCompany = useMemo(
    () => ({ ...company, timezone: activeTz }),
    [company, activeTz]
  );
  const useTzCalc = activeTz !== company.timezone;
  const { pushToast } = useToast();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [dialogTask, setDialogTask] = useState<Task | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ path: string; title: string } | null>(
    null
  );

  const completionByTaskId = useMemo(() => {
    const map = new Map<string, TaskCompletion>();
    for (const c of completions) {
      if (!c.undone_at) {
        map.set(c.task_id, c);
      }
    }
    return map;
  }, [completions]);

  const dueTasks = useMemo(() => {
    return tasks
      .filter((t) => isDue(t, storeDate, company))
      .sort(
        (a, b) =>
          parseTimeToStoreMinutes(a.scheduled_time, company.day_cutoff_hours) -
          parseTimeToStoreMinutes(b.scheduled_time, company.day_cutoff_hours)
      );
  }, [tasks, storeDate, company]);

  const stats = useMemo(() => {
    let todo = 0;
    let overdue = 0;
    let nextTaskTime: string | null = null;

    for (const task of dueTasks) {
      const comp = completionByTaskId.get(task.id);
      if (!comp) {
        todo += 1;
        const st = statusFor({
          scheduledTime: task.scheduled_time,
          targetStoreDate: storeDate,
          company: effectiveCompany,
          completion: null,
          now,
        });
        if (st === 'missed') {
          overdue += 1;
        } else if (!nextTaskTime) {
          nextTaskTime = formatScheduledTime(task.scheduled_time);
        }
      }
    }

    return { todo, overdue, nextTaskTime };
  }, [dueTasks, completionByTaskId, storeDate, effectiveCompany, now]);

  const handleQuickComplete = async (task: Task) => {
    if (!isOnline) {
      pushToast({
        tone: 'error',
        message: "You're offline. Reconnect before marking tasks done.",
      });
      return;
    }

    if (task.requires_note || task.requires_photo) {
      setDialogTask(task);
      return;
    }

    setBusyTaskId(task.id);
    try {
      await recordCompletion({ taskId: task.id });
      await onChanged();
      pushToast({ tone: 'success', message: `Marked "${task.title}" done.` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not mark task done.',
        onRetry: () => handleQuickComplete(task),
      });
      await onChanged();
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleUndo = async (completion: TaskCompletion, title: string) => {
    setBusyTaskId(completion.task_id);
    try {
      await undoCompletion(completion.id);
      await onChanged();
      pushToast({ tone: 'info', message: `Undid "${title}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not undo check-off.',
      });
      await onChanged();
    } finally {
      setBusyTaskId(null);
    }
  };

  if (loading) {
    return (
      <div className="card-surface flex h-72 items-center justify-center">
        <AppLoader label="Loading today's checklist..." />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<ClipboardCheck className="h-6 w-6" />}
        title="Couldn't load today's checklists"
        description={error}
        action={<Button onClick={onRetry}>Try again</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <TimezoneBanner
        timezone={activeTz}
        storeTimezone={company.timezone}
        now={now}
        label={activeTz !== company.timezone ? 'My time' : 'Store time'}
        actionLabel={onOpenAccount ? 'Change' : undefined}
        onAction={onOpenAccount}
      />

      {company.notice && (
        <div
          role="region"
          aria-label="Store announcement"
          className="card-surface flex items-start gap-3 border-[#E8A317]/40 bg-[#E8A317]/10 p-4"
        >
          <Megaphone className="h-5 w-5 shrink-0 text-[#B36416] dark:text-[#F2BC4B] mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[var(--text-ink)]">
              Announcement from management
            </p>
            <p className="mt-0.5 text-sm text-[var(--text-ink)] whitespace-pre-wrap">
              {company.notice}
            </p>
            {company.notice_at && (
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Posted {formatTimestampInTz(company.notice_at, activeTz)}{' '}
                {formatTimezoneShort(activeTz, new Date(company.notice_at))}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          label="To do today"
          value={stats.todo}
          hint={stats.todo === 0 ? 'Everything done' : 'Remaining tasks'}
        />
        <StatCard
          label="Overdue"
          value={stats.overdue}
          tone={stats.overdue > 0 ? 'missed' : 'default'}
          hint={stats.overdue > 0 ? 'Past grace window' : 'None overdue'}
        />
        <div className="col-span-2 sm:col-span-1">
          <StatCard
            label="Next task"
            value={stats.nextTaskTime ?? 'All clear'}
            tone={stats.nextTaskTime ? 'default' : 'success'}
            hint="Upcoming scheduled time"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-secondary)] p-1">
          {(['all', 'todo', 'done'] as const).map((mode) => {
            const active = filter === mode;
            const label = mode === 'all' ? 'All' : mode === 'todo' ? 'To do' : 'Done';
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`min-h-[44px] rounded-[9px] px-4 text-sm font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--bg-card)] text-[var(--text-ink)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {checklists.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="No active checklists"
          description="Your manager hasn't enabled any checklists yet. Check back soon."
        />
      ) : (
        <div className="space-y-6">
          {checklists.map((checklist) => {
            const checklistTasks = dueTasks.filter((t) => t.checklist_id === checklist.id);
            const doneCount = checklistTasks.filter((t) =>
              completionByTaskId.has(t.id)
            ).length;

            const visibleTasks = checklistTasks.filter((t) => {
              const isDone = completionByTaskId.has(t.id);
              if (filter === 'todo') return !isDone;
              if (filter === 'done') return isDone;
              return true;
            });

            return (
              <Card key={checklist.id} padding="none" className="overflow-hidden">
                <div className="border-b border-[var(--border-line)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-semibold text-[var(--text-ink)]">
                      {checklist.name}
                    </h2>
                    <span className="text-sm font-medium text-[var(--text-muted)] tabular-nums">
                      {doneCount}/{checklistTasks.length} done
                    </span>
                  </div>
                  <div className="mt-3">
                    <ProgressBar done={doneCount} total={checklistTasks.length} />
                  </div>
                </div>

                {visibleTasks.length === 0 ? (
                  <div className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">
                    {checklistTasks.length === 0
                      ? 'No tasks scheduled in this checklist today.'
                      : filter === 'todo'
                        ? 'All tasks in this checklist are finished!'
                        : 'No completed tasks in this checklist yet.'}
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border-line)]">
                    {visibleTasks.map((task) => {
                      const comp = completionByTaskId.get(task.id) ?? null;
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
                      const canUndo =
                        comp !== null &&
                        canUndoCompletion(
                          comp,
                          userId,
                          'employee',
                          company.undo_minutes,
                          now
                        );
                      const isBusy = busyTaskId === task.id;

                      return (
                        <li
                          key={task.id}
                          className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                        >
                          <div className="flex items-start gap-3.5 min-w-0 flex-1">
                            <StatusIconCircle status={status} />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                                  {formatScheduledTime(task.scheduled_time)}
                                </span>
                                <StatusPill status={status} minutesLateCount={lateMins} />
                                {task.requires_photo && !comp && (
                                  <span className="text-xs text-[var(--text-muted)]">
                                    Photo required
                                  </span>
                                )}
                                {task.requires_note && !comp && (
                                  <span className="text-xs text-[var(--text-muted)]">
                                    Note required
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-base font-medium text-[var(--text-ink)]">
                                {task.title}
                              </p>
                              {(() => {
                                const cleanInst = parseMonthlySchedule(
                                  task.instructions
                                ).cleanInstructions;
                                return cleanInst ? (
                                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                    {cleanInst}
                                  </p>
                                ) : null;
                              })()}

                              {comp && (
                                <div className="mt-2 space-y-1.5">
                                  <p className="text-xs text-[var(--text-muted)]">
                                    {comp.completed_by_name_snapshot} marked done at{' '}
                                    <span className="tabular-nums font-medium text-[var(--text-ink)]">
                                      {formatTimestampInTz(comp.completed_at, activeTz)}{' '}
                                      <span className="font-normal text-[var(--text-muted)]">
                                        {formatTimezoneShort(
                                          activeTz,
                                          new Date(comp.completed_at)
                                        )}
                                      </span>
                                    </span>
                                  </p>
                                  {comp.note && (
                                    <p className="text-xs text-[var(--text-ink)] rounded-[8px] bg-[var(--bg-secondary)] px-2.5 py-1.5 inline-block">
                                      Note: {comp.note}
                                    </p>
                                  )}
                                  {comp.photo_path && (
                                    <div>
                                      <PhotoThumb
                                        path={comp.photo_path}
                                        label={task.title}
                                        onOpen={() =>
                                          setPreviewPhoto({
                                            path: comp.photo_path!,
                                            title: task.title,
                                          })
                                        }
                                      />
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 sm:ml-4">
                            {!comp ? (
                              <Button
                                onClick={() => handleQuickComplete(task)}
                                disabled={!isOnline || isBusy}
                                loading={isBusy}
                                className="w-full sm:w-auto"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Mark done
                              </Button>
                            ) : canUndo ? (
                              <Button
                                variant="ghost"
                                onClick={() => handleUndo(comp, task.title)}
                                disabled={!isOnline || isBusy}
                                loading={isBusy}
                              >
                                <RotateCcw className="h-4 w-4" />
                                Undo
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <CompletionDialog
        task={dialogTask}
        companyId={company.id}
        userId={userId}
        storeDate={storeDate}
        onClose={() => setDialogTask(null)}
        onSubmit={async ({ note, photoPath }) => {
          if (!dialogTask) return;
          await recordCompletion({
            taskId: dialogTask.id,
            note,
            photoPath,
          });
          const title = dialogTask.title;
          setDialogTask(null);
          await onChanged();
          pushToast({ tone: 'success', message: `Marked "${title}" done.` });
        }}
      />

      <PhotoPreviewDialog
        photoPath={previewPhoto?.path ?? null}
        title={previewPhoto?.title}
        onClose={() => setPreviewPhoto(null)}
      />
    </div>
  );
}
