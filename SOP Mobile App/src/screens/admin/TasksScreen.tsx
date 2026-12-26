import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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
} from '../../api/tasks';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { AppLoader } from '../../components/ui/AppLoader';
import { showToast } from '../../components/ui/AppToast';
import { EmptyState } from '../../components/ui/EmptyState';
import { TaskFormModal, type TaskFormPayload } from '../../components/ui/TaskFormModal';
import { useTheme } from '../../hooks/useTheme';
import { checklistSchema } from '../../lib/schemas';
import {
  formatDaysSummary,
  formatScheduledTime,
  parseMonthlySchedule,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Checklist, Company, Task } from '../../types/domain';

type StatusFilter = 'active' | 'archived' | 'all';

export function TasksScreen({
  company,
  storeDate,
  checklists,
  tasks,
  loading,
  refreshing,
  error,
  onRetry,
  onRefreshPull,
  onChanged,
}: {
  company: Company;
  storeDate: string;
  checklists: Checklist[];
  tasks: Task[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRetry: () => void;
  onRefreshPull: () => void;
  onChanged: () => Promise<void>;
}) {
  const { colors } = useTheme();

  // Checklist create / rename state
  const [newClName, setNewClName] = useState('');
  const [addingCl, setAddingCl] = useState(false);
  const [editingClId, setEditingClId] = useState<string | null>(null);
  const [editingClName, setEditingClName] = useState('');
  const [busyClId, setBusyClId] = useState<string | null>(null);

  // Filter & search
  const [filter, setFilter] = useState<StatusFilter>('active');
  const [search, setSearch] = useState('');

  // Task CRUD modal & busy state
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [modalChecklistId, setModalChecklistId] = useState<string | undefined>(undefined);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [savingTask, setSavingTask] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const activeCount = useMemo(() => tasks.filter((t) => !t.archived_on).length, [tasks]);
  const archivedCount = useMemo(() => tasks.filter((t) => Boolean(t.archived_on)).length, [tasks]);
  const normalizedSearch = search.trim().toLowerCase();

  const openCreateTask = (checklistId?: string) => {
    if (checklists.length === 0) {
      showToast.info('Create a checklist first', 'Add a checklist before creating tasks.');
      return;
    }
    setModalMode('create');
    setEditingTask(null);
    setModalChecklistId(checklistId || checklists[0]?.id);
    setModalVisible(true);
  };

  const openEditTask = (task: Task) => {
    setModalMode('edit');
    setEditingTask(task);
    setModalChecklistId(task.checklist_id);
    setModalVisible(true);
  };

  const closeModal = () => {
    if (savingTask) return;
    setModalVisible(false);
    setEditingTask(null);
  };

  // --- Checklist CRUD ---
  const handleAddChecklist = async () => {
    const parsed = checklistSchema.safeParse({ name: newClName });
    if (!parsed.success) {
      showToast.error('Check name', parsed.error.issues[0]?.message || 'Enter a checklist name.');
      return;
    }
    setAddingCl(true);
    try {
      const maxSort = checklists.reduce((m, c) => Math.max(m, c.sort_order), 0);
      await createChecklist({
        companyId: company.id,
        name: parsed.data.name,
        sortOrder: maxSort + 10,
      });
      setNewClName('');
      await onChanged();
      showToast.success('Checklist created', `Added "${parsed.data.name}".`);
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not create checklist.');
    } finally {
      setAddingCl(false);
    }
  };

  const startRenameChecklist = (cl: Checklist) => {
    setEditingClId(cl.id);
    setEditingClName(cl.name);
  };

  const handleSaveChecklistName = async (cl: Checklist) => {
    const parsed = checklistSchema.safeParse({ name: editingClName });
    if (!parsed.success) {
      showToast.error('Check name', parsed.error.issues[0]?.message || 'Enter a checklist name.');
      return;
    }
    setBusyClId(cl.id);
    try {
      await updateChecklist(cl.id, { name: parsed.data.name });
      setEditingClId(null);
      await onChanged();
      showToast.success('Checklist renamed', `Renamed to "${parsed.data.name}".`);
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not rename checklist.');
    } finally {
      setBusyClId(null);
    }
  };

  const handleToggleChecklistActive = async (cl: Checklist) => {
    setBusyClId(cl.id);
    try {
      await updateChecklist(cl.id, { is_active: !cl.is_active });
      await onChanged();
      showToast.info(
        cl.is_active ? 'Checklist hidden' : 'Checklist visible',
        cl.is_active ? `"${cl.name}" hidden from staff.` : `"${cl.name}" shown to staff.`
      );
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not update checklist.');
    } finally {
      setBusyClId(null);
    }
  };

  const confirmDeleteChecklist = (cl: Checklist, clTaskCount: number) => {
    Alert.alert(
      'Delete checklist?',
      clTaskCount > 0
        ? `"${cl.name}" has ${clTaskCount} task${clTaskCount === 1 ? '' : 's'}. You can hide it to keep history safe, or try permanent deletion if empty/allowed.`
        : `Permanently delete "${cl.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusyClId(cl.id);
            try {
              await deleteChecklist(cl.id);
              await onChanged();
              showToast.success('Checklist deleted', `Deleted "${cl.name}".`);
            } catch (err) {
              showToast.error(
                'Cannot delete checklist',
                err instanceof Error ? err.message : 'Could not delete checklist.'
              );
            } finally {
              setBusyClId(null);
            }
          },
        },
      ]
    );
  };

  const handleMoveChecklist = async (checklistId: string, direction: 'up' | 'down') => {
    setBusyClId(checklistId);
    try {
      const moved = await moveChecklist(checklists, checklistId, direction);
      if (moved) await onChanged();
    } catch (err) {
      showToast.error(
        'Error',
        err instanceof Error ? err.message : 'Could not reorder checklist.'
      );
    } finally {
      setBusyClId(null);
    }
  };

  const handleDuplicateChecklist = async (cl: Checklist, activeTasksInOrder: Task[]) => {
    setBusyClId(cl.id);
    try {
      const { checklist, copiedTaskCount } = await duplicateChecklist({
        source: cl,
        orderedChecklists: checklists,
        activeTasksInOrder,
      });
      await onChanged();
      showToast.success(
        'Checklist duplicated',
        copiedTaskCount > 0
          ? `Created "${checklist.name}" with ${copiedTaskCount} task${copiedTaskCount === 1 ? '' : 's'}.`
          : `Created "${checklist.name}".`
      );
    } catch (err) {
      showToast.error(
        'Error',
        err instanceof Error ? err.message : 'Could not duplicate checklist.'
      );
    } finally {
      setBusyClId(null);
    }
  };

  const handleMoveTask = async (
    orderedActiveTasks: Task[],
    taskId: string,
    direction: 'up' | 'down'
  ) => {
    setBusyTaskId(taskId);
    try {
      const moved = await moveTask(orderedActiveTasks, taskId, direction);
      if (moved) await onChanged();
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not reorder task.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDuplicateTask = async (task: Task, orderedActiveTasks: Task[]) => {
    setBusyTaskId(task.id);
    try {
      const created = await duplicateTask(task, orderedActiveTasks);
      await onChanged();
      showToast.success('Task duplicated', `Added "${created.title}".`);
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not duplicate task.');
    } finally {
      setBusyTaskId(null);
    }
  };

  // --- Task CRUD ---
  const handleSaveTaskModal = async (payload: TaskFormPayload) => {
    setSavingTask(true);
    try {
      if (modalMode === 'edit' && editingTask) {
        await updateTask(editingTask.id, {
          checklist_id: payload.checklist_id,
          title: payload.title,
          instructions: payload.instructions,
          scheduled_time: payload.scheduled_time,
          days_of_week: payload.days_of_week,
          requires_note: payload.requires_note,
        });
      } else {
        const maxSort = tasks.reduce((m, t) => Math.max(m, t.sort_order), 0);
        await createTask({
          companyId: company.id,
          checklistId: payload.checklist_id,
          title: payload.title,
          instructions: payload.instructions ?? undefined,
          scheduled_time: payload.scheduled_time,
          days_of_week: payload.days_of_week,
          requires_note: payload.requires_note,
          requires_photo: false,
          sort_order: maxSort + 10,
        });
      }
      setModalVisible(false);
      setEditingTask(null);
      await onChanged();
      showToast.success(
        modalMode === 'edit' ? 'Task updated' : 'Task created',
        `${modalMode === 'edit' ? 'Saved' : 'Added'} "${payload.title}".`
      );
    } finally {
      setSavingTask(false);
    }
  };

  const handleArchiveToggle = (task: Task, closeAfter = false) => {
    if (task.archived_on) {
      setBusyTaskId(task.id);
      restoreTask(task.id)
        .then(async () => {
          if (closeAfter) {
            setModalVisible(false);
            setEditingTask(null);
          }
          await onChanged();
          showToast.success('Task restored', `Restored "${task.title}".`);
        })
        .catch((err) => {
          showToast.error('Error', err instanceof Error ? err.message : 'Could not restore task.');
        })
        .finally(() => setBusyTaskId(null));
      return;
    }

    Alert.alert(
      'Archive task?',
      `"${task.title}" will be hidden from today's checklist and future days. Past reports remain intact.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          onPress: async () => {
            setBusyTaskId(task.id);
            try {
              await archiveTask(task.id, storeDate);
              if (closeAfter) {
                setModalVisible(false);
                setEditingTask(null);
              }
              await onChanged();
              showToast.info('Task archived', `Archived "${task.title}".`);
            } catch (err) {
              showToast.error('Error', err instanceof Error ? err.message : 'Could not archive task.');
            } finally {
              setBusyTaskId(null);
            }
          },
        },
      ]
    );
  };

  const confirmDeleteTask = (task: Task, closeAfter = false) => {
    Alert.alert(
      'Delete task permanently?',
      `Delete "${task.title}"? If this task has past completion history, you should Archive it instead to preserve reports.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusyTaskId(task.id);
            try {
              await deleteTask(task.id);
              if (closeAfter) {
                setModalVisible(false);
                setEditingTask(null);
              }
              await onChanged();
              showToast.success('Task deleted', `Deleted "${task.title}".`);
            } catch (err) {
              showToast.error(
                'Cannot delete task',
                err instanceof Error ? err.message : 'Could not delete task.'
              );
            } finally {
              setBusyTaskId(null);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.paper }]}>
        <AppLoader label="Loading checklists & tasks..." />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefreshPull} tintColor={colors.saffron} />
      }
    >
      {/* Quick actions: New checklist + New task */}
      <AppCard style={styles.topCard}>
        <Text style={[styles.heading, { color: colors.ink }]}>New checklist</Text>
        <View style={styles.inlineRow}>
          <TextInput
            value={newClName}
            onChangeText={setNewClName}
            placeholder="e.g. Mid-day Prep"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              {
                flex: 1,
                marginTop: 0,
                color: colors.ink,
                borderColor: colors.border,
                backgroundColor: colors.paper,
              },
            ]}
          />
          <AppButton
            label="Add"
            size="sm"
            loading={addingCl}
            onPress={handleAddChecklist}
            icon={<Plus size={15} color={colors.saffronText} />}
          />
        </View>

        {checklists.length > 0 ? (
          <AppButton
            label="New task"
            onPress={() => openCreateTask()}
            icon={<Plus size={16} color={colors.saffronText} />}
            style={{ marginTop: 12 }}
          />
        ) : null}
      </AppCard>

      {/* Search & Status filter */}
      {checklists.length > 0 ? (
        <AppCard style={styles.filterCard}>
          <View style={[styles.searchBox, { backgroundColor: colors.paper, borderColor: colors.border }]}>
            <Search size={16} color={colors.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search tasks or instructions..."
              placeholderTextColor={colors.muted}
              style={[styles.searchInput, { color: colors.ink }]}
            />
            {search ? (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <X size={16} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filterRow}>
            {(
              [
                { key: 'active', label: `Active (${activeCount})` },
                { key: 'archived', label: `Archived (${archivedCount})` },
                { key: 'all', label: `All (${tasks.length})` },
              ] as Array<{ key: StatusFilter; label: string }>
            ).map((opt) => {
              const active = filter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setFilter(opt.key)}
                  style={[
                    styles.filterBtn,
                    {
                      backgroundColor: active ? colors.saffron : colors.secondary,
                      borderColor: active ? colors.saffron : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: active ? colors.saffronText : colors.ink,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </AppCard>
      ) : null}

      {error ? (
        <EmptyState
          icon={<ListChecks size={22} color={colors.missed} />}
          title="Couldn't load checklists"
          description={error}
          actionLabel="Retry"
          onAction={onRetry}
        />
      ) : checklists.length === 0 ? (
        <EmptyState
          icon={<ListChecks size={22} color={colors.muted} />}
          title="No checklists yet"
          description="Create your first checklist above to begin adding daily tasks."
        />
      ) : (
        checklists.map((cl, clIdx) => {
          const allClTasks = tasks.filter((t) => t.checklist_id === cl.id);
          const allActiveClTasks = allClTasks
            .filter((t) => !t.archived_on)
            .sort((a, b) => compareTasksByOrder(a, b, company.day_cutoff_hours));
          const filteredClTasks = allClTasks
            .filter((t) => {
              if (filter === 'active' && t.archived_on) return false;
              if (filter === 'archived' && !t.archived_on) return false;
              if (normalizedSearch) {
                const cleanInst = parseMonthlySchedule(t.instructions).cleanInstructions;
                const hay = `${t.title} ${cleanInst}`.toLowerCase();
                if (!hay.includes(normalizedSearch)) return false;
              }
              return true;
            })
            .sort((a, b) => {
              if (Boolean(a.archived_on) !== Boolean(b.archived_on)) {
                return a.archived_on ? 1 : -1;
              }
              return compareTasksByOrder(a, b, company.day_cutoff_hours);
            });

          const isRenaming = editingClId === cl.id;
          const clBusy = busyClId === cl.id;
          const isFirstCl = clIdx === 0;
          const isLastCl = clIdx === checklists.length - 1;

          return (
            <AppCard
              key={cl.id}
              padded={false}
              style={!cl.is_active ? { opacity: 0.78 } : undefined}
            >
              {/* Checklist Header */}
              <View style={[styles.clHeader, { borderBottomColor: colors.border }]}>
                {isRenaming ? (
                  <View style={styles.renameRow}>
                    <TextInput
                      value={editingClName}
                      onChangeText={setEditingClName}
                      autoFocus
                      maxLength={80}
                      placeholder="Checklist name"
                      placeholderTextColor={colors.muted}
                      style={[
                        styles.renameInput,
                        { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
                      ]}
                    />
                    <Pressable
                      accessibilityLabel="Save checklist name"
                      disabled={clBusy}
                      onPress={() => handleSaveChecklistName(cl)}
                      style={[styles.iconSquare, { backgroundColor: colors.saffron }]}
                    >
                      <Check size={16} color={colors.saffronText} />
                    </Pressable>
                    <Pressable
                      accessibilityLabel="Cancel rename"
                      disabled={clBusy}
                      onPress={() => setEditingClId(null)}
                      style={[styles.iconSquare, { backgroundColor: colors.secondary }]}
                    >
                      <X size={16} color={colors.ink} />
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.clTitleBlock}>
                    <View style={styles.clTitleRow}>
                      <Text style={[styles.heading, { color: colors.ink }]}>{cl.name}</Text>
                      {!cl.is_active ? (
                        <View style={[styles.hiddenBadge, { backgroundColor: colors.secondary }]}>
                          <Text style={[styles.hiddenBadgeText, { color: colors.muted }]}>Hidden</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.count, { color: colors.muted }]}>
                      {filteredClTasks.length} shown · {allClTasks.length} total
                    </Text>
                  </View>
                )}

                {!isRenaming ? (
                  <View style={styles.clActionsRow}>
                    <Pressable
                      accessibilityLabel="Add task to checklist"
                      disabled={clBusy}
                      onPress={() => openCreateTask(cl.id)}
                      style={[
                        styles.clActionPill,
                        { backgroundColor: colors.saffron, borderColor: colors.saffron },
                      ]}
                    >
                      <Plus size={13} color={colors.saffronText} />
                      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.saffronText }}>
                        Task
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`Move ${cl.name} up`}
                      disabled={clBusy || isFirstCl}
                      onPress={() => void handleMoveChecklist(cl.id, 'up')}
                      style={[
                        styles.clActionIcon,
                        {
                          backgroundColor: colors.secondary,
                          borderColor: colors.border,
                          opacity: clBusy || isFirstCl ? 0.4 : 1,
                        },
                      ]}
                    >
                      <ArrowUp size={14} color={colors.ink} />
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`Move ${cl.name} down`}
                      disabled={clBusy || isLastCl}
                      onPress={() => void handleMoveChecklist(cl.id, 'down')}
                      style={[
                        styles.clActionIcon,
                        {
                          backgroundColor: colors.secondary,
                          borderColor: colors.border,
                          opacity: clBusy || isLastCl ? 0.4 : 1,
                        },
                      ]}
                    >
                      <ArrowDown size={14} color={colors.ink} />
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`Duplicate ${cl.name}`}
                      disabled={clBusy}
                      onPress={() => void handleDuplicateChecklist(cl, allActiveClTasks)}
                      style={[
                        styles.clActionIcon,
                        { backgroundColor: colors.secondary, borderColor: colors.border },
                      ]}
                    >
                      <Copy size={14} color={colors.ink} />
                    </Pressable>
                    <Pressable
                      accessibilityLabel="Rename checklist"
                      disabled={clBusy}
                      onPress={() => startRenameChecklist(cl)}
                      style={[
                        styles.clActionIcon,
                        { backgroundColor: colors.secondary, borderColor: colors.border },
                      ]}
                    >
                      <Pencil size={14} color={colors.ink} />
                    </Pressable>
                    <Pressable
                      accessibilityLabel={cl.is_active ? 'Hide checklist' : 'Show checklist'}
                      disabled={clBusy}
                      onPress={() => handleToggleChecklistActive(cl)}
                      style={[
                        styles.clActionIcon,
                        { backgroundColor: colors.secondary, borderColor: colors.border },
                      ]}
                    >
                      {cl.is_active ? (
                        <EyeOff size={14} color={colors.ink} />
                      ) : (
                        <Eye size={14} color={colors.ink} />
                      )}
                    </Pressable>
                    <Pressable
                      accessibilityLabel="Delete checklist"
                      disabled={clBusy}
                      onPress={() => confirmDeleteChecklist(cl, allClTasks.length)}
                      style={[
                        styles.clActionIcon,
                        { backgroundColor: colors.secondary, borderColor: colors.border },
                      ]}
                    >
                      <Trash2 size={14} color={colors.missed} />
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* Tasks list */}
              {filteredClTasks.length === 0 ? (
                <View style={styles.emptyCl}>
                  <Text style={[styles.emptyClText, { color: colors.muted }]}>
                    {normalizedSearch
                      ? 'No matching tasks in this checklist.'
                      : filter === 'archived'
                        ? 'No archived tasks here.'
                        : 'No active tasks yet. Tap "+ Task" to add one.'}
                  </Text>
                </View>
              ) : (
                filteredClTasks.map((t, idx) => {
                  const isBusy = busyTaskId === t.id;
                  const { cleanInstructions } = parseMonthlySchedule(t.instructions);
                  const activeIdx = t.archived_on
                    ? -1
                    : allActiveClTasks.findIndex((item) => item.id === t.id);
                  const canReorderTask =
                    !t.archived_on && !normalizedSearch && allActiveClTasks.length > 1;
                  return (
                    <View
                      key={t.id}
                      style={[
                        styles.taskRow,
                        idx > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : null,
                        t.archived_on ? { opacity: 0.68 } : null,
                      ]}
                    >
                      <Pressable onPress={() => openEditTask(t)} style={{ gap: 2 }}>
                        <View style={styles.taskTopLine}>
                          <Text style={[styles.taskTime, { color: colors.saffron }]}>
                            {formatScheduledTime(t.scheduled_time)}
                          </Text>
                          <Text style={[styles.taskMeta, { color: colors.muted }]}>
                            {formatDaysSummary(t.days_of_week, t.instructions)}
                            {t.requires_note ? ' · Note' : ''}
                            {t.archived_on ? ` · Archived ${t.archived_on}` : ''}
                          </Text>
                        </View>
                        <Text style={[styles.taskTitle, { color: colors.ink }]}>{t.title}</Text>
                        {cleanInstructions ? (
                          <Text
                            style={[styles.taskInstructions, { color: colors.muted }]}
                            numberOfLines={2}
                          >
                            {cleanInstructions}
                          </Text>
                        ) : null}
                      </Pressable>

                      {!t.archived_on ? (
                        <View style={styles.taskUtilityRow}>
                          {canReorderTask ? (
                            <>
                              <Pressable
                                accessibilityLabel={`Move ${t.title} up`}
                                disabled={isBusy || activeIdx <= 0}
                                onPress={() => void handleMoveTask(allActiveClTasks, t.id, 'up')}
                                style={[
                                  styles.taskUtilBtn,
                                  {
                                    borderColor: colors.border,
                                    backgroundColor: colors.secondary,
                                    opacity: isBusy || activeIdx <= 0 ? 0.35 : 1,
                                  },
                                ]}
                              >
                                <ArrowUp size={14} color={colors.ink} />
                              </Pressable>
                              <Pressable
                                accessibilityLabel={`Move ${t.title} down`}
                                disabled={isBusy || activeIdx >= allActiveClTasks.length - 1}
                                onPress={() => void handleMoveTask(allActiveClTasks, t.id, 'down')}
                                style={[
                                  styles.taskUtilBtn,
                                  {
                                    borderColor: colors.border,
                                    backgroundColor: colors.secondary,
                                    opacity:
                                      isBusy || activeIdx >= allActiveClTasks.length - 1 ? 0.35 : 1,
                                  },
                                ]}
                              >
                                <ArrowDown size={14} color={colors.ink} />
                              </Pressable>
                            </>
                          ) : null}
                          <Pressable
                            accessibilityLabel={`Duplicate ${t.title}`}
                            disabled={isBusy}
                            onPress={() => void handleDuplicateTask(t, allActiveClTasks)}
                            style={[
                              styles.taskCopyBtn,
                              {
                                borderColor: colors.border,
                                backgroundColor: colors.secondary,
                                opacity: isBusy ? 0.5 : 1,
                              },
                            ]}
                          >
                            <Copy size={13} color={colors.ink} />
                            <Text style={[styles.taskCopyText, { color: colors.ink }]}>Copy</Text>
                          </Pressable>
                        </View>
                      ) : null}

                      <View style={styles.taskActionsRow}>
                        <AppButton
                          label="Edit"
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          onPress={() => openEditTask(t)}
                          icon={<Pencil size={13} color={colors.ink} />}
                          style={{ flex: 1 }}
                        />
                        <AppButton
                          label={t.archived_on ? 'Restore' : 'Archive'}
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          loading={isBusy}
                          onPress={() => handleArchiveToggle(t)}
                          icon={
                            t.archived_on ? (
                              <RotateCcw size={13} color={colors.ink} />
                            ) : (
                              <Archive size={13} color={colors.ink} />
                            )
                          }
                          style={{ flex: 1 }}
                        />
                        <Pressable
                          accessibilityLabel={`Delete ${t.title}`}
                          disabled={isBusy}
                          onPress={() => confirmDeleteTask(t)}
                          style={[
                            styles.deleteIconBtn,
                            {
                              borderColor: colors.border,
                              backgroundColor: colors.paper,
                              opacity: isBusy ? 0.5 : 1,
                            },
                          ]}
                        >
                          <Trash2 size={15} color={colors.missed} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </AppCard>
          );
        })
      )}

      <TaskFormModal
        visible={modalVisible}
        mode={modalMode}
        checklists={checklists}
        initialChecklistId={modalChecklistId}
        task={editingTask}
        saving={savingTask}
        onSave={handleSaveTaskModal}
        onArchiveToggle={(task) => handleArchiveToggle(task, true)}
        onDelete={(task) => confirmDeleteTask(task, true)}
        onClose={closeModal}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  topCard: { gap: 2 },
  heading: { fontSize: 16, fontWeight: '700' },
  inlineRow: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 14,
    marginTop: 8,
  },
  filterCard: { gap: 10 },
  searchBox: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterBtn: {
    flex: 1,
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clHeader: {
    padding: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  clTitleBlock: { gap: 2 },
  clTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  hiddenBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  hiddenBadgeText: { fontSize: 11, fontWeight: '600' },
  count: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  clActionsRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  clActionPill: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: 'auto',
  },
  clActionIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  renameInput: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
  },
  iconSquare: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCl: { padding: 16 },
  emptyClText: { fontSize: 13 },
  taskRow: { padding: 14, gap: 10 },
  taskTopLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  taskTime: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  taskTitle: { fontSize: 14, fontWeight: '600' },
  taskMeta: { fontSize: 11, fontWeight: '500' },
  taskInstructions: { fontSize: 12, marginTop: 2 },
  taskUtilityRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  taskUtilBtn: {
    height: 32,
    width: 34,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskCopyBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  taskCopyText: { fontSize: 12, fontWeight: '600' },
  taskActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deleteIconBtn: {
    minHeight: 44,
    width: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
