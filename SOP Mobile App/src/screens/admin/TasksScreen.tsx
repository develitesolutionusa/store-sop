import { Archive, ListChecks, Plus, RotateCcw } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppLoader } from '../../components/ui/AppLoader';
import { archiveTask, createChecklist, createTask, restoreTask } from '../../api/tasks';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { useTheme } from '../../hooks/useTheme';
import { checklistSchema, taskSchema } from '../../lib/schemas';
import {
  formatDaysSummary,
  formatScheduledTime,
  parseTimeToStoreMinutes,
  presetToDays,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Checklist, Company, Task } from '../../types/domain';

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
  const [newClName, setNewClName] = useState('');
  const [addingCl, setAddingCl] = useState(false);

  const [selectedClId, setSelectedClId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [preset, setPreset] = useState<'everyday' | 'weekdays' | 'weekends'>('everyday');
  const [reqPhoto, setReqPhoto] = useState(false);
  const [reqNote, setReqNote] = useState(false);
  const [addingTask, setAddingTask] = useState(false);

  const activeClId = selectedClId || checklists[0]?.id || '';

  const handleAddChecklist = async () => {
    const parsed = checklistSchema.safeParse({ name: newClName });
    if (!parsed.success) {
      Alert.alert('Check name', parsed.error.issues[0]?.message || 'Enter a checklist name.');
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
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not create checklist.');
    } finally {
      setAddingCl(false);
    }
  };

  const handleAddTask = async () => {
    if (!activeClId) return;
    const parsed = taskSchema.safeParse({
      title,
      scheduled_time: time,
      days_of_week: presetToDays(preset),
      requires_note: reqNote,
      requires_photo: reqPhoto,
    });
    if (!parsed.success) {
      Alert.alert('Check task details', parsed.error.issues[0]?.message || 'Invalid task input.');
      return;
    }
    setAddingTask(true);
    try {
      const maxSort = tasks.reduce((m, t) => Math.max(m, t.sort_order), 0);
      await createTask({
        companyId: company.id,
        checklistId: activeClId,
        title: parsed.data.title,
        scheduled_time: `${parsed.data.scheduled_time.slice(0, 5)}:00`,
        days_of_week: parsed.data.days_of_week,
        requires_note: parsed.data.requires_note,
        requires_photo: parsed.data.requires_photo,
        sort_order: maxSort + 10,
      });
      setTitle('');
      setReqPhoto(false);
      setReqNote(false);
      await onChanged();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not add task.');
    } finally {
      setAddingTask(false);
    }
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
      <AppCard>
        <Text style={[styles.heading, { color: colors.ink }]}>New checklist</Text>
        <View style={styles.inlineRow}>
          <TextInput
            value={newClName}
            onChangeText={setNewClName}
            placeholder="e.g. Mid-day Prep"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              { flex: 1, color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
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
      </AppCard>

      {checklists.length > 0 ? (
        <AppCard>
          <Text style={[styles.heading, { color: colors.ink }]}>Add task</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {checklists.map((cl) => {
              const active = cl.id === activeClId;
              return (
                <Pressable
                  key={cl.id}
                  onPress={() => setSelectedClId(cl.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.ink : colors.secondary,
                      borderColor: active ? colors.ink : colors.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: active ? colors.paper : colors.ink }}>
                    {cl.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Task title (e.g. Check walk-in fridge temp)"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
            ]}
          />
          <TextInput
            value={time}
            onChangeText={setTime}
            placeholder="Time (HH:MM, 24h)"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
            ]}
          />

          <View style={styles.presetRow}>
            {(['everyday', 'weekdays', 'weekends'] as const).map((p) => {
              const active = preset === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPreset(p)}
                  style={[
                    styles.presetBtn,
                    {
                      backgroundColor: active ? colors.ink : colors.paper,
                      borderColor: active ? colors.ink : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: active ? colors.paper : colors.ink,
                    }}
                  >
                    {p === 'everyday' ? 'Every day' : p === 'weekdays' ? 'Weekdays' : 'Weekends'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: colors.ink }]}>Require photo</Text>
            <Switch value={reqPhoto} onValueChange={setReqPhoto} trackColor={{ true: colors.saffron }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: colors.ink }]}>Require note</Text>
            <Switch value={reqNote} onValueChange={setReqNote} trackColor={{ true: colors.saffron }} />
          </View>

          <AppButton
            label="Add task"
            onPress={handleAddTask}
            loading={addingTask}
            style={{ marginTop: 10 }}
          />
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
      ) : (
        checklists.map((cl) => {
          const clTasks = tasks
            .filter((t) => t.checklist_id === cl.id)
            .sort(
              (a, b) =>
                parseTimeToStoreMinutes(a.scheduled_time, company.day_cutoff_hours) -
                parseTimeToStoreMinutes(b.scheduled_time, company.day_cutoff_hours)
            );
          return (
            <AppCard key={cl.id} padded={false}>
              <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <Text style={[styles.heading, { color: colors.ink }]}>{cl.name}</Text>
                <Text style={[styles.count, { color: colors.muted }]}>{clTasks.length} tasks</Text>
              </View>
              {clTasks.map((t, idx) => (
                <View
                  key={t.id}
                  style={[
                    styles.taskRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    t.archived_on && { opacity: 0.6 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.taskTitle, { color: colors.ink }]}>{t.title}</Text>
                    <Text style={[styles.taskMeta, { color: colors.muted }]}>
                      {formatScheduledTime(t.scheduled_time)} · {formatDaysSummary(t.days_of_week)}
                      {t.requires_photo ? ' · Photo' : ''}
                      {t.requires_note ? ' · Note' : ''}
                      {t.archived_on ? ` · Archived ${t.archived_on}` : ''}
                    </Text>
                  </View>
                  {t.archived_on ? (
                    <AppButton
                      label="Restore"
                      variant="ghost"
                      size="sm"
                      onPress={async () => {
                        await restoreTask(t.id);
                        await onChanged();
                      }}
                      icon={<RotateCcw size={13} color={colors.ink} />}
                    />
                  ) : (
                    <AppButton
                      label="Archive"
                      variant="ghost"
                      size="sm"
                      onPress={async () => {
                        await archiveTask(t.id, storeDate);
                        await onChanged();
                      }}
                      icon={<Archive size={13} color={colors.ink} />}
                    />
                  )}
                </View>
              ))}
            </AppCard>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, gap: 14, paddingBottom: 32 },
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
  chips: { gap: 8, marginTop: 10, marginBottom: 4 },
  chip: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  presetRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  presetBtn: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  switchLabel: { fontSize: 14, fontWeight: '500' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  count: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  taskRow: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  taskTitle: { fontSize: 14, fontWeight: '600' },
  taskMeta: { fontSize: 12, marginTop: 2 },
});
