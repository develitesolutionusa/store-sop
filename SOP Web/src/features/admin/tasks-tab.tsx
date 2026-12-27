import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FileText,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import {
  archiveTask,
  compareTasksByOrder,
  createChecklist,
  createTask,
  deleteChecklist,
  deleteTask,
  duplicateChecklist,
  duplicateTask,
  moveChecklist,
  moveTask,
  restoreTask,
  updateChecklist,
  updateTask,
} from '@/src/api/tasks';
import { checklistSchema, taskSchema } from '@/src/lib/schemas';
import {
  applyMonthlySchedule,
  formatDaysSummary,
  formatOrdinalDay,
  formatScheduledTime,
  getSchedulePreset,
  parseMonthlySchedule,
  presetToDays,
} from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import { useToast } from '@/src/components/ui/toast';
import type { Checklist, Company, Task } from '@/src/types/domain';

type StatusFilter = 'active' | 'archived' | 'all';

const DAY_OPTIONS: Array<{ day: number; label: string }> = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
];

const MONTH_DAYS: number[] = Array.from({ length: 31 }, (_, i) => i + 1);

function TaskEditModal({
  task,
  checklists,
  saving,
  onSave,
  onClose,
}: {
  task: Task | null;
  checklists: Checklist[];
  saving: boolean;
  onSave: (
    taskId: string,
    patch: {
      checklist_id: string;
      title: string;
      instructions: string | null;
      scheduled_time: string;
      days_of_week: number[];
      requires_note: boolean;
    }
  ) => Promise<void>;
  onClose: () => void;
}) {
  const [checklistId, setChecklistId] = useState('');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [instructions, setInstructions] = useState('');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [isMonthly, setIsMonthly] = useState(false);
  const [monthlyDay, setMonthlyDay] = useState(1);
  const [requiresNote, setRequiresNote] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!task) return;
    const parsedSchedule = parseMonthlySchedule(task.instructions);
    setFormError(null);
    setChecklistId(task.checklist_id);
    setTitle(task.title);
    setTime(task.scheduled_time.slice(0, 5));
    setInstructions(parsedSchedule.cleanInstructions);
    setIsMonthly(parsedSchedule.monthlyDay !== null);
    setMonthlyDay(parsedSchedule.monthlyDay ?? 1);
    setDays([...task.days_of_week].sort((a, b) => a - b));
    setRequiresNote(task.requires_note);
    // Only reset draft when switching which task is being edited
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);

  useEffect(() => {
    if (!task) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [task, saving, onClose]);

  if (!task || typeof document === 'undefined') return null;

  const preset = isMonthly ? 'monthly' : getSchedulePreset(days);
  const timePreview = /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ? formatScheduledTime(time)
    : null;

  const toggleDay = (day: number) => {
    setIsMonthly(false);
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const effectiveDays = isMonthly ? [0, 1, 2, 3, 4, 5, 6] : days;
    const parsed = taskSchema.safeParse({
      title,
      instructions: instructions.trim() || undefined,
      scheduled_time: time,
      days_of_week: effectiveDays,
      requires_note: requiresNote,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check task details.');
      return;
    }

    try {
      await onSave(task.id, {
        checklist_id: checklistId,
        title: parsed.data.title,
        instructions: applyMonthlySchedule(
          parsed.data.instructions,
          isMonthly ? monthlyDay : null
        ),
        scheduled_time: `${parsed.data.scheduled_time.slice(0, 5)}:00`,
        days_of_week: effectiveDays,
        requires_note: parsed.data.requires_note,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update task.');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1B1F]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-task-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[16px] border border-[var(--border-line)] bg-[var(--bg-card)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-line)] px-5 py-4">
          <div>
            <h3
              id="edit-task-modal-title"
              className="font-display text-lg font-semibold text-[var(--text-ink)]"
            >
              Edit task
            </h3>
            {task.archived_on && (
              <p className="text-xs text-[var(--text-muted)]">
                Archived on {task.archived_on}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close edit task dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <label
              htmlFor="edit-task-checklist"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Checklist
            </label>
            <select
              id="edit-task-checklist"
              value={checklistId}
              onChange={(e) => setChecklistId(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
            >
              {checklists.map((cl) => (
                <option key={cl.id} value={cl.id}>
                  {cl.name}
                  {!cl.is_active ? ' (Hidden)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_150px]">
            <div>
              <label
                htmlFor="edit-task-title"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Task title *
              </label>
              <input
                id="edit-task-title"
                type="text"
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Check walk-in fridge temp"
                className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="edit-task-time"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Time *
                </label>
                {timePreview && (
                  <span className="text-[11px] font-semibold text-[#D48E0D] tabular-nums">
                    {timePreview}
                  </span>
                )}
              </div>
              <input
                id="edit-task-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-task-instructions"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Instructions (optional)
            </label>
            <textarea
              id="edit-task-instructions"
              rows={3}
              maxLength={480}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Optional steps or criteria shown to staff..."
              className="mt-1 w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 py-2.5 text-sm text-[var(--text-ink)]"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--text-muted)]">
              Scheduled days *
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'everyday', label: 'Every day' },
                  { key: 'weekends', label: 'Weekends' },
                  { key: 'monthly', label: 'Monthly' },
                ] as const
              ).map((opt) => {
                const active = preset === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      if (opt.key === 'monthly') {
                        setIsMonthly(true);
                      } else {
                        setIsMonthly(false);
                        setDays(presetToDays(opt.key));
                      }
                    }}
                    className={`min-h-[36px] rounded-[10px] border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#10303A] bg-[#10303A] text-white dark:border-[#EEF4F2] dark:bg-[#EEF4F2] dark:text-[#0B1B1F]'
                        : 'border-[var(--border-line)] bg-[var(--bg-secondary)] text-[var(--text-ink)] hover:bg-[var(--bg-card)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {isMonthly ? (
              <div className="rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-secondary)]/40 p-3 space-y-1.5">
                <label
                  htmlFor="edit-task-monthly-day"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Day of month
                </label>
                <select
                  id="edit-task-monthly-day"
                  value={monthlyDay}
                  onChange={(e) => setMonthlyDay(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
                >
                  {MONTH_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {formatOrdinalDay(d)} of every month
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Days 29–31 run on the last day of shorter months.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {DAY_OPTIONS.map(({ day, label }) => {
                  const selected = days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`min-h-[36px] rounded-[10px] border text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#E8A317] bg-[#E8A317] text-[#10303A]'
                          : 'border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-5 rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-secondary)]/40 px-4 py-2.5">
            <label className="inline-flex min-h-[36px] items-center gap-2 text-sm font-medium text-[var(--text-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={requiresNote}
                onChange={(e) => setRequiresNote(e.target.checked)}
                className="h-4 w-4 accent-[#E8A317]"
              />
              Note required
            </label>
          </div>

          {formError && (
            <p role="alert" className="text-sm font-medium text-[#C0392B]">
              {formError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-line)] px-5 py-4">
          <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            <Save className="h-4 w-4" />
            Save changes
          </Button>
        </div>
      </form>
    </div>,
    document.body
  );
}

function ConfirmDeleteTaskModal({
  task,
  busy,
  onConfirm,
  onClose,
}: {
  task: Task | null;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!task) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [task, busy, onClose]);

  if (!task || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1B1F]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="del-task-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-[16px] border border-[var(--border-line)] bg-[var(--bg-card)] p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3
            id="del-task-title"
            className="font-display text-lg font-semibold text-[var(--text-ink)]"
          >
            Delete task permanently?
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm text-[var(--text-muted)] leading-relaxed">
          Permanently delete <strong>{task.title}</strong>? This action cannot be undone.
        </p>
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" loading={busy} onClick={onConfirm}>
            Delete
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function ConfirmDeleteChecklistModal({
  checklist,
  taskCount,
  busy,
  onConfirm,
  onClose,
}: {
  checklist: Checklist | null;
  taskCount: number;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!checklist) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="del-checklist-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-[16px] border border-[var(--border-line)] bg-[var(--bg-card)] p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3
            id="del-checklist-title"
            className="font-display text-lg font-semibold text-[var(--text-ink)]"
          >
            Delete checklist permanently?
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm text-[var(--text-muted)] leading-relaxed">
          Permanently delete <strong>{checklist.name}</strong>
          {taskCount > 0
            ? ` and its ${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}`
            : ''}
          ? This action cannot be undone.
        </p>
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" loading={busy} onClick={onConfirm}>
            Delete
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function ChecklistEditorCard({
  checklist,
  tasks,
  company,
  storeDate,
  filter,
  searchQuery,
  isFirst,
  isLast,
  checklistBusy,
  onMoveChecklist,
  onDuplicateChecklist,
  onDeleteChecklist,
  onEditTask,
  onDeleteTask,
  onChanged,
}: {
  checklist: Checklist;
  tasks: Task[];
  company: Company;
  storeDate: string;
  filter: StatusFilter;
  searchQuery: string;
  isFirst: boolean;
  isLast: boolean;
  checklistBusy: boolean;
  onMoveChecklist: (checklistId: string, direction: 'up' | 'down') => Promise<void>;
  onDuplicateChecklist: (checklist: Checklist, activeTasksInOrder: Task[]) => Promise<void>;
  onDeleteChecklist: (checklist: Checklist, taskCount: number) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onChanged: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [name, setName] = useState(checklist.name);
  const [savingName, setSavingName] = useState(false);

  // Add task form
  const [newTime, setNewTime] = useState('10:30');
  const [newTitle, setNewTitle] = useState('');
  const [newInstructions, setNewInstructions] = useState('');
  const [newPreset, setNewPreset] = useState<'everyday' | 'weekends' | 'monthly'>('everyday');
  const [newMonthlyDay, setNewMonthlyDay] = useState(1);
  const [newNote, setNewNote] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  useEffect(() => {
    setName(checklist.name);
  }, [checklist.name]);

  const matchSearch = (t: Task) => {
    if (!searchQuery) return true;
    const cleanInst = parseMonthlySchedule(t.instructions).cleanInstructions;
    return `${t.title} ${cleanInst}`.toLowerCase().includes(searchQuery);
  };

  const allActiveTasksOrdered = useMemo(
    () =>
      tasks
        .filter((t) => !t.archived_on)
        .sort((a, b) => compareTasksByOrder(a, b, company.day_cutoff_hours)),
    [tasks, company.day_cutoff_hours]
  );

  const activeTasks = allActiveTasksOrdered.filter(matchSearch);

  const archivedTasks = tasks
    .filter((t) => Boolean(t.archived_on) && matchSearch(t))
    .sort((a, b) => compareTasksByOrder(a, b, company.day_cutoff_hours));

  const showActive = filter === 'active' || filter === 'all';
  const showArchived = filter === 'archived' || filter === 'all';

  const handleRename = async () => {
    const parsed = checklistSchema.safeParse({ name });
    if (!parsed.success) {
      pushToast({ tone: 'error', message: parsed.error.issues[0]?.message || 'Enter a name.' });
      return;
    }
    setSavingName(true);
    try {
      await updateChecklist(checklist.id, { name: parsed.data.name });
      await onChanged();
      pushToast({ tone: 'success', message: 'Checklist renamed.' });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not rename checklist.',
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleToggleVisible = async () => {
    try {
      await updateChecklist(checklist.id, { is_active: !checklist.is_active });
      await onChanged();
      pushToast({
        tone: 'info',
        message: checklist.is_active
          ? `"${checklist.name}" hidden from staff.`
          : `"${checklist.name}" shown to staff.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not update checklist.',
      });
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const days = newPreset === 'monthly' ? [0, 1, 2, 3, 4, 5, 6] : presetToDays(newPreset);
    const parsed = taskSchema.safeParse({
      title: newTitle,
      instructions: newInstructions.trim() || undefined,
      scheduled_time: newTime,
      days_of_week: days,
      requires_note: newNote,
    });
    if (!parsed.success) {
      pushToast({
        tone: 'error',
        message: parsed.error.issues[0]?.message || 'Check new task details.',
      });
      return;
    }

    const encodedInstructions = applyMonthlySchedule(
      parsed.data.instructions,
      newPreset === 'monthly' ? newMonthlyDay : null
    );
    const highestSort = tasks.reduce((max, t) => Math.max(max, t.sort_order), 0);
    setAddingTask(true);
    try {
      await createTask({
        companyId: company.id,
        checklistId: checklist.id,
        title: parsed.data.title,
        instructions: encodedInstructions ?? undefined,
        scheduled_time: `${parsed.data.scheduled_time.slice(0, 5)}:00`,
        days_of_week: parsed.data.days_of_week,
        requires_note: parsed.data.requires_note,
        requires_photo: false,
        sort_order: highestSort + 10,
      });
      setNewTitle('');
      setNewInstructions('');
      setNewNote(false);
      await onChanged();
      pushToast({ tone: 'success', message: `Added "${parsed.data.title}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not add task.',
      });
    } finally {
      setAddingTask(false);
    }
  };

  const handleArchive = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      await archiveTask(task.id, storeDate);
      await onChanged();
      pushToast({ tone: 'info', message: `Archived "${task.title}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not archive task.',
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleRestore = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      await restoreTask(task.id);
      await onChanged();
      pushToast({ tone: 'success', message: `Restored "${task.title}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not restore task.',
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleMoveTask = async (task: Task, direction: 'up' | 'down') => {
    setBusyTaskId(task.id);
    try {
      const moved = await moveTask(allActiveTasksOrdered, task.id, direction);
      if (moved) {
        await onChanged();
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not reorder task.',
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDuplicateTask = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      const created = await duplicateTask(task, allActiveTasksOrdered);
      await onChanged();
      pushToast({ tone: 'success', message: `Duplicated as "${created.title}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not duplicate task.',
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <Card padding="none" className={`overflow-hidden ${checklist.is_active ? '' : 'opacity-75'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-line)] px-4 sm:px-5 py-4 bg-[var(--bg-secondary)]/50">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <input
            aria-label="Checklist name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full sm:w-auto min-w-0 sm:min-w-[220px] min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 font-display text-lg font-semibold text-[var(--text-ink)]"
          />
          {name.trim() !== checklist.name && (
            <Button size="sm" loading={savingName} onClick={handleRename}>
              Save name
            </Button>
          )}
          {!checklist.is_active && (
            <span className="text-xs font-medium text-[var(--text-muted)]">Hidden</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            disabled={isFirst || checklistBusy}
            aria-label={`Move ${checklist.name} up`}
            title="Move checklist up"
            onClick={() => void onMoveChecklist(checklist.id, 'up')}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={isLast || checklistBusy}
            aria-label={`Move ${checklist.name} down`}
            title="Move checklist down"
            onClick={() => void onMoveChecklist(checklist.id, 'down')}
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={checklistBusy}
            title="Duplicate checklist and its active tasks"
            onClick={() => void onDuplicateChecklist(checklist, allActiveTasksOrdered)}
          >
            <Copy className="h-4 w-4" />
            Duplicate
          </Button>
          <Button variant="ghost" size="sm" disabled={checklistBusy} onClick={handleToggleVisible}>
            {checklist.is_active ? (
              <>
                <EyeOff className="h-4 w-4" />
                Hide checklist
              </>
            ) : (
              <>
                <Eye className="h-4 w-4" />
                Show checklist
              </>
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={checklistBusy}
            aria-label={`Delete ${checklist.name}`}
            title="Delete checklist permanently"
            onClick={() => onDeleteChecklist(checklist, tasks.length)}
            className="text-[#C0392B] hover:bg-[#C0392B]/10"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {showActive && (
        activeTasks.length === 0 ? (
          <div className="px-5 py-6 text-sm text-[var(--text-muted)]">
            {searchQuery
              ? 'No matching active tasks in this checklist.'
              : `No active tasks in ${checklist.name}. Add one below.`}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-line)]">
            {activeTasks.map((task, idx) => {
              const isBusy = busyTaskId === task.id;
              const { cleanInstructions } = parseMonthlySchedule(task.instructions);
              const canReorder = !searchQuery && allActiveTasksOrdered.length > 1;
              return (
                <li
                  key={task.id}
                  className="p-4 sm:px-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between hover:bg-[var(--bg-secondary)]/25 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[#D48E0D] tabular-nums">
                        {formatScheduledTime(task.scheduled_time)}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {formatDaysSummary(task.days_of_week, task.instructions)}
                      </span>
                      {task.requires_note && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-ink)]">
                          <FileText className="h-3 w-3" />
                          Note
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[var(--text-ink)]">{task.title}</p>
                    {cleanInstructions && (
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                        {cleanInstructions}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {canReorder && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isBusy || idx === 0}
                          aria-label={`Move ${task.title} up`}
                          title="Move up"
                          onClick={() => void handleMoveTask(task, 'up')}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isBusy || idx === activeTasks.length - 1}
                          aria-label={`Move ${task.title} down`}
                          title="Move down"
                          onClick={() => void handleMoveTask(task, 'down')}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      aria-label={`Duplicate ${task.title}`}
                      title="Duplicate task"
                      onClick={() => void handleDuplicateTask(task)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => onEditTask(task)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={isBusy}
                      onClick={() => handleArchive(task)}
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      aria-label={`Delete ${task.title}`}
                      onClick={() => onDeleteTask(task)}
                      className="text-[#C0392B] hover:text-[#9F2B1F]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      )}

      {showActive && (
        <form
          onSubmit={handleAddTask}
          className="border-t border-[var(--border-line)] bg-[var(--bg-secondary)]/40 p-4 sm:p-5 space-y-3"
        >
          <p className="text-xs font-semibold text-[var(--text-ink)]">
            Add task to {checklist.name}
          </p>
          <div
            className={`grid grid-cols-1 gap-3 ${
              newPreset === 'monthly'
                ? 'md:grid-cols-[128px_1fr_140px_130px]'
                : 'md:grid-cols-[128px_1fr_160px]'
            }`}
          >
            <input
              aria-label="New task scheduled time"
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
            />
            <input
              aria-label="New task title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Task title (e.g. Check walk-in fridge temp)"
              className="min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
            />
            <select
              aria-label="New task scheduled days"
              value={newPreset}
              onChange={(e) =>
                setNewPreset(e.target.value as 'everyday' | 'weekends' | 'monthly')
              }
              className="min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
            >
              <option value="everyday">Every day</option>
              <option value="weekends">Weekends</option>
              <option value="monthly">Monthly</option>
            </select>
            {newPreset === 'monthly' && (
              <select
                aria-label="Day of month"
                value={newMonthlyDay}
                onChange={(e) => setNewMonthlyDay(Number(e.target.value))}
                className="min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
              >
                {MONTH_DAYS.map((d) => (
                  <option key={d} value={d}>
                    Day {d} ({formatOrdinalDay(d)})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <input
              aria-label="New task instructions"
              type="text"
              maxLength={480}
              value={newInstructions}
              onChange={(e) => setNewInstructions(e.target.value)}
              placeholder="Optional instructions"
              className="w-full min-w-0 md:flex-1 min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-ink)]"
            />

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
              <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-[var(--text-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newNote}
                  onChange={(e) => setNewNote(e.target.checked)}
                  className="h-4 w-4 accent-[#E8A317]"
                />
                Note required
              </label>
              <Button type="submit" size="sm" loading={addingTask}>
                <Plus className="h-4 w-4" />
                Add task
              </Button>
            </div>
          </div>
        </form>
      )}

      {showArchived && archivedTasks.length > 0 && (
        <div className="border-t border-[var(--border-line)] px-5 py-4 bg-[var(--bg-secondary)]/25">
          <p className="text-xs font-semibold text-[var(--text-muted)] mb-2">
            Archived ({archivedTasks.length})
          </p>
          <ul className="space-y-2">
            {archivedTasks.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="text-[var(--text-muted)]">
                  <span className="tabular-nums">{formatScheduledTime(t.scheduled_time)}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{t.title}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="text-xs">Archived {t.archived_on}</span>
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onEditTask(t)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={busyTaskId === t.id}
                    onClick={() => handleRestore(t)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${t.title}`}
                    onClick={() => onDeleteTask(t)}
                    className="text-[#C0392B] hover:text-[#9F2B1F]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {filter === 'archived' && archivedTasks.length === 0 && (
        <div className="px-5 py-5 text-sm text-[var(--text-muted)]">
          No archived tasks in {checklist.name}.
        </div>
      )}
    </Card>
  );
}

export function AdminTasksTab({
  company,
  storeDate,
  checklists,
  tasks,
  loading,
  error,
  onRetry,
  onChanged,
}: {
  company: Company;
  storeDate: string;
  checklists: Checklist[];
  tasks: Task[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onChanged: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [newChecklistName, setNewChecklistName] = useState('');
  const [creatingChecklist, setCreatingChecklist] = useState(false);

  const [filter, setFilter] = useState<StatusFilter>('active');
  const [search, setSearch] = useState('');

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [savingTask, setSavingTask] = useState(false);

  const [pendingDeleteTask, setPendingDeleteTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState(false);
  const [pendingDeleteChecklist, setPendingDeleteChecklist] = useState<{
    checklist: Checklist;
    taskCount: number;
  } | null>(null);
  const [deletingChecklist, setDeletingChecklist] = useState(false);
  const [busyChecklistId, setBusyChecklistId] = useState<string | null>(null);

  const activeCount = useMemo(() => tasks.filter((t) => !t.archived_on).length, [tasks]);
  const archivedCount = useMemo(() => tasks.filter((t) => Boolean(t.archived_on)).length, [tasks]);
  const searchQuery = search.trim().toLowerCase();

  const handleMoveChecklist = async (checklistId: string, direction: 'up' | 'down') => {
    setBusyChecklistId(checklistId);
    try {
      const moved = await moveChecklist(checklists, checklistId, direction);
      if (moved) {
        await onChanged();
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not reorder checklist.',
      });
    } finally {
      setBusyChecklistId(null);
    }
  };

  const handleDuplicateChecklist = async (
    source: Checklist,
    activeTasksInOrder: Task[]
  ) => {
    setBusyChecklistId(source.id);
    try {
      const { checklist, copiedTaskCount } = await duplicateChecklist({
        source,
        orderedChecklists: checklists,
        activeTasksInOrder,
      });
      await onChanged();
      pushToast({
        tone: 'success',
        message:
          copiedTaskCount > 0
            ? `Duplicated "${checklist.name}" with ${copiedTaskCount} task${copiedTaskCount === 1 ? '' : 's'}.`
            : `Duplicated "${checklist.name}".`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not duplicate checklist.',
      });
    } finally {
      setBusyChecklistId(null);
    }
  };

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = checklistSchema.safeParse({ name: newChecklistName });
    if (!parsed.success) {
      pushToast({
        tone: 'error',
        message: parsed.error.issues[0]?.message || 'Enter a checklist name.',
      });
      return;
    }

    const maxSort = checklists.reduce((m, c) => Math.max(m, c.sort_order), 0);
    setCreatingChecklist(true);
    try {
      await createChecklist({
        companyId: company.id,
        name: parsed.data.name,
        sortOrder: maxSort + 10,
      });
      setNewChecklistName('');
      await onChanged();
      pushToast({ tone: 'success', message: `Created checklist "${parsed.data.name}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not create checklist.',
      });
    } finally {
      setCreatingChecklist(false);
    }
  };

  const handleSaveTask = async (
    taskId: string,
    patch: {
      checklist_id: string;
      title: string;
      instructions: string | null;
      scheduled_time: string;
      days_of_week: number[];
      requires_note: boolean;
    }
  ) => {
    setSavingTask(true);
    try {
      await updateTask(taskId, patch);
      setEditingTask(null);
      await onChanged();
      pushToast({ tone: 'success', message: `Saved "${patch.title}".` });
    } finally {
      setSavingTask(false);
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!pendingDeleteTask) return;
    setDeletingTask(true);
    try {
      await deleteTask(pendingDeleteTask.id);
      const title = pendingDeleteTask.title;
      setPendingDeleteTask(null);
      await onChanged();
      pushToast({ tone: 'success', message: `Deleted "${title}".` });
    } catch (err) {
      setPendingDeleteTask(null);
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not delete task.',
      });
    } finally {
      setDeletingTask(false);
    }
  };

  const handleConfirmDeleteChecklist = async () => {
    if (!pendingDeleteChecklist) return;
    setDeletingChecklist(true);
    try {
      await deleteChecklist(pendingDeleteChecklist.checklist.id);
      const clName = pendingDeleteChecklist.checklist.name;
      setPendingDeleteChecklist(null);
      await onChanged();
      pushToast({ tone: 'success', message: `Deleted checklist "${clName}".` });
    } catch (err) {
      setPendingDeleteChecklist(null);
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not delete checklist.',
      });
    } finally {
      setDeletingChecklist(false);
    }
  };

  if (loading) {
    return (
      <div className="card-surface flex h-64 items-center justify-center">
        <AppLoader label="Loading checklists & tasks..." />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<ListChecks className="h-6 w-6" />}
        title="Couldn't load checklists"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card padding="md">
        <form
          onSubmit={handleAddChecklist}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="new-checklist-name"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Add a new checklist
            </label>
            <input
              id="new-checklist-name"
              type="text"
              value={newChecklistName}
              onChange={(e) => setNewChecklistName(e.target.value)}
              placeholder="e.g. Mid-day Prep"
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3.5 text-sm text-[var(--text-ink)]"
            />
          </div>
          <Button type="submit" loading={creatingChecklist}>
            <Plus className="h-4 w-4" />
            Add checklist
          </Button>
        </form>
      </Card>

      {checklists.length > 0 && (
        <Card padding="md">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks or instructions..."
                className="w-full min-h-[42px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] pl-9 pr-9 text-sm text-[var(--text-ink)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(
                [
                  { key: 'active', label: `Active (${activeCount})` },
                  { key: 'archived', label: `Archived (${archivedCount})` },
                  { key: 'all', label: `All (${tasks.length})` },
                ] as Array<{ key: StatusFilter; label: string }>
              ).map((opt) => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFilter(opt.key)}
                    className={`min-h-[38px] rounded-[10px] border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#E8A317] bg-[#E8A317] text-[#10303A]'
                        : 'border-[var(--border-line)] bg-[var(--bg-secondary)] text-[var(--text-ink)] hover:bg-[var(--bg-card)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {checklists.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="h-6 w-6" />}
          title="No checklists yet"
          description="Create your first checklist above to begin adding daily tasks."
        />
      ) : (
        <div className="space-y-6">
          {checklists.map((cl, idx) => (
            <ChecklistEditorCard
              key={cl.id}
              checklist={cl}
              tasks={tasks.filter((t) => t.checklist_id === cl.id)}
              company={company}
              storeDate={storeDate}
              filter={filter}
              searchQuery={searchQuery}
              isFirst={idx === 0}
              isLast={idx === checklists.length - 1}
              checklistBusy={busyChecklistId === cl.id}
              onMoveChecklist={handleMoveChecklist}
              onDuplicateChecklist={handleDuplicateChecklist}
              onDeleteChecklist={(checklist, taskCount) =>
                setPendingDeleteChecklist({ checklist, taskCount })
              }
              onEditTask={setEditingTask}
              onDeleteTask={setPendingDeleteTask}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}

      <TaskEditModal
        task={editingTask}
        checklists={checklists}
        saving={savingTask}
        onSave={handleSaveTask}
        onClose={() => {
          if (!savingTask) setEditingTask(null);
        }}
      />

      <ConfirmDeleteTaskModal
        task={pendingDeleteTask}
        busy={deletingTask}
        onConfirm={handleConfirmDeleteTask}
        onClose={() => {
          if (!deletingTask) setPendingDeleteTask(null);
        }}
      />

      <ConfirmDeleteChecklistModal
        checklist={pendingDeleteChecklist?.checklist ?? null}
        taskCount={pendingDeleteChecklist?.taskCount ?? 0}
        busy={deletingChecklist}
        onConfirm={handleConfirmDeleteChecklist}
        onClose={() => {
          if (!deletingChecklist) setPendingDeleteChecklist(null);
        }}
      />
    </div>
  );
}
