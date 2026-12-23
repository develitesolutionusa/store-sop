import React, { useEffect, useState } from 'react';
import { Archive, Eye, EyeOff, ListChecks, Plus, RotateCcw, Save } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import {
  archiveTask,
  createChecklist,
  createTask,
  restoreTask,
  updateChecklist,
  updateTask,
} from '@/src/api/tasks';
import { checklistSchema, taskSchema } from '@/src/lib/schemas';
import {
  formatDaysSummary,
  formatScheduledTime,
  getSchedulePreset,
  parseTimeToStoreMinutes,
  presetToDays,
} from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import { useToast } from '@/src/components/ui/toast';
import type { Checklist, Company, Task } from '@/src/types/domain';

function TaskEditRow({
  task,
  storeDate,
  onChanged,
}: {
  task: Task;
  storeDate: string;
  onChanged: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [time, setTime] = useState(task.scheduled_time.slice(0, 5));
  const [title, setTitle] = useState(task.title);
  const [instructions, setInstructions] = useState(task.instructions || '');
  const [days, setDays] = useState<number[]>(task.days_of_week);
  const [requiresPhoto, setRequiresPhoto] = useState(task.requires_photo);
  const [requiresNote, setRequiresNote] = useState(task.requires_note);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    setTime(task.scheduled_time.slice(0, 5));
    setTitle(task.title);
    setInstructions(task.instructions || '');
    setDays(task.days_of_week);
    setRequiresPhoto(task.requires_photo);
    setRequiresNote(task.requires_note);
  }, [task]);

  const preset = getSchedulePreset(days);

  const dirty =
    time !== task.scheduled_time.slice(0, 5) ||
    title.trim() !== task.title ||
    (instructions.trim() || null) !== (task.instructions || null) ||
    days.join(',') !== task.days_of_week.join(',') ||
    requiresPhoto !== task.requires_photo ||
    requiresNote !== task.requires_note;

  const handleSave = async () => {
    const parsed = taskSchema.safeParse({
      title,
      instructions: instructions.trim() || undefined,
      scheduled_time: time,
      days_of_week: days,
      requires_note: requiresNote,
      requires_photo: requiresPhoto,
    });
    if (!parsed.success) {
      pushToast({
        tone: 'error',
        message: parsed.error.issues[0]?.message || 'Check task fields.',
      });
      return;
    }

    setSaving(true);
    try {
      await updateTask(task.id, {
        title: parsed.data.title,
        instructions: parsed.data.instructions || null,
        scheduled_time: `${parsed.data.scheduled_time.slice(0, 5)}:00`,
        days_of_week: parsed.data.days_of_week,
        requires_note: parsed.data.requires_note,
        requires_photo: parsed.data.requires_photo,
      });
      await onChanged();
      pushToast({ tone: 'success', message: `Saved "${parsed.data.title}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not save task.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    setArchiving(true);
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
      setArchiving(false);
    }
  };

  return (
    <li className="p-4 sm:p-5 space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[128px_1fr_160px]">
        <div>
          <label
            htmlFor={`task-time-${task.id}`}
            className="block text-xs font-medium text-[var(--text-muted)]"
          >
            Time
          </label>
          <input
            id={`task-time-${task.id}`}
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
          />
        </div>

        <div>
          <label
            htmlFor={`task-title-${task.id}`}
            className="block text-xs font-medium text-[var(--text-muted)]"
          >
            Task name
          </label>
          <input
            id={`task-title-${task.id}`}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
          />
        </div>

        <div>
          <label
            htmlFor={`task-days-${task.id}`}
            className="block text-xs font-medium text-[var(--text-muted)]"
          >
            Days
          </label>
          <select
            id={`task-days-${task.id}`}
            value={preset}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'everyday' || val === 'weekdays' || val === 'weekends') {
                setDays(presetToDays(val));
              }
            }}
            className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
          >
            <option value="everyday">Every day</option>
            <option value="weekdays">Weekdays</option>
            <option value="weekends">Weekends</option>
            {preset === 'custom' && (
              <option value="custom">{formatDaysSummary(days)}</option>
            )}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <input
          aria-label="Task instructions (optional)"
          type="text"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Optional instructions for staff"
          className="w-full min-w-0 md:flex-1 min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-ink)]"
        />

        <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
          <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-[var(--text-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={requiresPhoto}
              onChange={(e) => setRequiresPhoto(e.target.checked)}
              className="h-4 w-4 accent-[#E8A317]"
            />
            Photo required
          </label>

          <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-[var(--text-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={requiresNote}
              onChange={(e) => setRequiresNote(e.target.checked)}
              className="h-4 w-4 accent-[#E8A317]"
            />
            Note required
          </label>

          <Button
            variant={dirty ? 'primary' : 'ghost'}
            size="sm"
            disabled={!dirty}
            loading={saving}
            onClick={handleSave}
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </Button>

          <Button
            variant="ghost"
            size="sm"
            loading={archiving}
            onClick={handleArchive}
          >
            <Archive className="h-3.5 w-3.5" />
            Archive
          </Button>
        </div>
      </div>
    </li>
  );
}

function ChecklistEditorCard({
  checklist,
  tasks,
  company,
  storeDate,
  onChanged,
}: {
  checklist: Checklist;
  tasks: Task[];
  company: Company;
  storeDate: string;
  onChanged: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [name, setName] = useState(checklist.name);
  const [savingName, setSavingName] = useState(false);

  // Add task form
  const [newTime, setNewTime] = useState('10:30');
  const [newTitle, setNewTitle] = useState('');
  const [newInstructions, setNewInstructions] = useState('');
  const [newPreset, setNewPreset] = useState<'everyday' | 'weekdays' | 'weekends'>('everyday');
  const [newPhoto, setNewPhoto] = useState(false);
  const [newNote, setNewNote] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    setName(checklist.name);
  }, [checklist.name]);

  const activeTasks = tasks
    .filter((t) => !t.archived_on)
    .sort(
      (a, b) =>
        parseTimeToStoreMinutes(a.scheduled_time, company.day_cutoff_hours) -
        parseTimeToStoreMinutes(b.scheduled_time, company.day_cutoff_hours)
    );

  const archivedTasks = tasks
    .filter((t) => Boolean(t.archived_on))
    .sort(
      (a, b) =>
        parseTimeToStoreMinutes(a.scheduled_time, company.day_cutoff_hours) -
        parseTimeToStoreMinutes(b.scheduled_time, company.day_cutoff_hours)
    );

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
    const days = presetToDays(newPreset);
    const parsed = taskSchema.safeParse({
      title: newTitle,
      instructions: newInstructions.trim() || undefined,
      scheduled_time: newTime,
      days_of_week: days,
      requires_note: newNote,
      requires_photo: newPhoto,
    });
    if (!parsed.success) {
      pushToast({
        tone: 'error',
        message: parsed.error.issues[0]?.message || 'Check new task details.',
      });
      return;
    }

    const highestSort = tasks.reduce((max, t) => Math.max(max, t.sort_order), 0);
    setAddingTask(true);
    try {
      await createTask({
        companyId: company.id,
        checklistId: checklist.id,
        title: parsed.data.title,
        instructions: parsed.data.instructions,
        scheduled_time: `${parsed.data.scheduled_time}:00`,
        days_of_week: parsed.data.days_of_week,
        requires_note: parsed.data.requires_note,
        requires_photo: parsed.data.requires_photo,
        sort_order: highestSort + 10,
      });
      setNewTitle('');
      setNewInstructions('');
      setNewPhoto(false);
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

  const handleRestore = async (task: Task) => {
    setRestoringId(task.id);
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
      setRestoringId(null);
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

        <Button variant="ghost" size="sm" onClick={handleToggleVisible}>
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
      </div>

      {activeTasks.length === 0 ? (
        <div className="px-5 py-6 text-sm text-[var(--text-muted)]">
          No active tasks in {checklist.name}. Add one below.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-line)]">
          {activeTasks.map((task) => (
            <TaskEditRow
              key={task.id}
              task={task}
              storeDate={storeDate}
              onChanged={onChanged}
            />
          ))}
        </ul>
      )}

      <form
        onSubmit={handleAddTask}
        className="border-t border-[var(--border-line)] bg-[var(--bg-secondary)]/40 p-4 sm:p-5 space-y-3"
      >
        <p className="text-xs font-semibold text-[var(--text-ink)]">
          Add task to {checklist.name}
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[128px_1fr_160px]">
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
              setNewPreset(e.target.value as 'everyday' | 'weekdays' | 'weekends')
            }
            className="min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
          >
            <option value="everyday">Every day</option>
            <option value="weekdays">Weekdays</option>
            <option value="weekends">Weekends</option>
          </select>
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <input
            aria-label="New task instructions"
            type="text"
            value={newInstructions}
            onChange={(e) => setNewInstructions(e.target.value)}
            placeholder="Optional instructions"
            className="w-full min-w-0 md:flex-1 min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-ink)]"
          />

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
            <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-[var(--text-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={newPhoto}
                onChange={(e) => setNewPhoto(e.target.checked)}
                className="h-4 w-4 accent-[#E8A317]"
              />
              Photo required
            </label>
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

      {archivedTasks.length > 0 && (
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
                <Button
                  variant="ghost"
                  size="sm"
                  loading={restoringId === t.id}
                  onClick={() => handleRestore(t)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </Button>
              </li>
            ))}
          </ul>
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

      {checklists.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="h-6 w-6" />}
          title="No checklists yet"
          description="Create your first checklist above to begin adding daily tasks."
        />
      ) : (
        <div className="space-y-6">
          {checklists.map((cl) => (
            <ChecklistEditorCard
              key={cl.id}
              checklist={cl}
              tasks={tasks.filter((t) => t.checklist_id === cl.id)}
              company={company}
              storeDate={storeDate}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}
    </div>
  );
}
