import { Archive, RotateCcw, Trash2, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';
import { taskSchema } from '../../lib/schemas';
import {
  applyMonthlySchedule,
  formatOrdinalDay,
  formatScheduledTime,
  getSchedulePreset,
  parseMonthlySchedule,
  presetToDays,
  type SchedulePreset,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Checklist, Task } from '../../types/domain';
import { AppButton } from './AppButton';

const DAY_LABELS: Array<{ day: number; label: string }> = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
];

const MONTH_DAYS: number[] = Array.from({ length: 31 }, (_, i) => i + 1);

export interface TaskFormPayload {
  checklist_id: string;
  title: string;
  instructions: string | null;
  scheduled_time: string;
  days_of_week: number[];
  requires_note: boolean;
}

type TimePeriod = 'AM' | 'PM';

function to12HourParts(hhmm24: string): { time12: string; period: TimePeriod } {
  const match = hhmm24.trim().match(/^(\d{1,2}):(\d{1,2})/);
  if (!match) return { time12: '9:00', period: 'AM' };
  const h24 = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h24) || !Number.isFinite(m) || h24 < 0 || h24 > 23 || m < 0 || m > 59) {
    return { time12: '9:00', period: 'AM' };
  }
  const period: TimePeriod = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    time12: `${h12}:${String(m).padStart(2, '0')}`,
    period,
  };
}

function to24HourTime(raw12: string, period: TimePeriod): string | null {
  const trimmed = raw12.trim();
  const match = trimmed.match(/^(\d{1,2})(?::(\d{1,2}))?$/);
  if (!match) return null;
  const h12 = Number(match[1]);
  const m = match[2] !== undefined ? Number(match[2]) : 0;
  if (!Number.isFinite(h12) || !Number.isFinite(m) || h12 < 1 || h12 > 12 || m < 0 || m > 59) {
    return null;
  }
  let h24 = h12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function TaskFormModal({
  visible,
  mode,
  checklists,
  initialChecklistId,
  task,
  saving,
  onSave,
  onArchiveToggle,
  onDelete,
  onClose,
}: {
  visible: boolean;
  mode: 'create' | 'edit';
  checklists: Checklist[];
  initialChecklistId?: string;
  task?: Task | null;
  saving: boolean;
  onSave: (payload: TaskFormPayload) => Promise<void>;
  onArchiveToggle?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [checklistId, setChecklistId] = useState('');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('9:00');
  const [period, setPeriod] = useState<TimePeriod>('AM');
  const [instructions, setInstructions] = useState('');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [isMonthly, setIsMonthly] = useState(false);
  const [monthlyDay, setMonthlyDay] = useState(1);
  const [reqNote, setReqNote] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const defaultChecklistId = initialChecklistId || checklists[0]?.id || '';

  useEffect(() => {
    if (!visible) return;
    setFormError(null);
    if (mode === 'edit' && task) {
      const parsedSchedule = parseMonthlySchedule(task.instructions);
      const parts = to12HourParts(task.scheduled_time);
      setChecklistId(task.checklist_id);
      setTitle(task.title);
      setTime(parts.time12);
      setPeriod(parts.period);
      setInstructions(parsedSchedule.cleanInstructions);
      setIsMonthly(parsedSchedule.monthlyDay !== null);
      setMonthlyDay(parsedSchedule.monthlyDay ?? 1);
      setDays([...task.days_of_week].sort((a, b) => a - b));
      setReqNote(task.requires_note);
    } else {
      setChecklistId(defaultChecklistId);
      setTitle('');
      setTime('9:00');
      setPeriod('AM');
      setInstructions('');
      setIsMonthly(false);
      setMonthlyDay(1);
      setDays([0, 1, 2, 3, 4, 5, 6]);
      setReqNote(false);
    }
    // Only reset draft when opening modal or switching target task/mode/checklist
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mode, task?.id, defaultChecklistId]);

  const activePreset: SchedulePreset | 'monthly' = isMonthly
    ? 'monthly'
    : getSchedulePreset(days);
  const normalizedTime = to24HourTime(time, period);
  const validTimePreview = normalizedTime ? formatScheduledTime(normalizedTime) : null;

  const toggleDay = (day: number) => {
    setIsMonthly(false);
    setDays((prev) => {
      if (prev.includes(day)) {
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSubmit = async () => {
    setFormError(null);
    if (!checklistId) {
      setFormError('Select a checklist for this task.');
      return;
    }

    if (!normalizedTime) {
      setFormError('Enter a valid time between 1:00 and 12:59, then choose AM or PM.');
      return;
    }

    const effectiveDays = isMonthly ? [0, 1, 2, 3, 4, 5, 6] : days;
    const parsed = taskSchema.safeParse({
      title,
      instructions: instructions.trim() || undefined,
      scheduled_time: normalizedTime,
      days_of_week: effectiveDays,
      requires_note: reqNote,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check task details.');
      return;
    }

    try {
      await onSave({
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
      setFormError(err instanceof Error ? err.message : 'Could not save task.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={saving ? undefined : onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.headerTitle, { color: colors.ink }]}>
              {mode === 'edit' ? 'Edit task' : 'New task'}
            </Text>
            <Pressable
              accessibilityLabel="Close task form"
              disabled={saving}
              onPress={onClose}
              hitSlop={10}
              style={styles.closeBtn}
            >
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.label, { color: colors.muted }]}>Checklist</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {checklists.map((cl) => {
                const active = cl.id === checklistId;
                return (
                  <Pressable
                    key={cl.id}
                    onPress={() => setChecklistId(cl.id)}
                    style={[
                      styles.chip,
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
                      {cl.name}
                      {!cl.is_active ? ' (Hidden)' : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.label, { color: colors.muted }]}>Task title *</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              maxLength={160}
              placeholder="e.g. Check walk-in fridge temp"
              placeholderTextColor={colors.muted}
              style={[
                styles.input,
                { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
              ]}
            />

            <View style={styles.timeLabelRow}>
              <Text style={[styles.label, { color: colors.muted, marginTop: 0 }]}>
                Scheduled time *
              </Text>
              {validTimePreview ? (
                <Text style={[styles.timePreview, { color: colors.saffron }]}>
                  {validTimePreview}
                </Text>
              ) : null}
            </View>
            <View style={styles.timeInputRow}>
              <TextInput
                value={time}
                onChangeText={setTime}
                maxLength={5}
                keyboardType="numbers-and-punctuation"
                placeholder="9:00"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  styles.timeTextInput,
                  {
                    color: colors.ink,
                    borderColor: colors.border,
                    backgroundColor: colors.paper,
                    fontVariant: ['tabular-nums'],
                  },
                ]}
              />
              <View
                style={[
                  styles.periodToggle,
                  { borderColor: colors.border, backgroundColor: colors.paper },
                ]}
              >
                {(['AM', 'PM'] as const).map((p) => {
                  const active = period === p;
                  return (
                    <Pressable
                      key={p}
                      accessibilityRole="button"
                      accessibilityLabel={`Select ${p}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => setPeriod(p)}
                      style={[
                        styles.periodBtn,
                        {
                          backgroundColor: active ? colors.saffron : 'transparent',
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: active ? colors.saffronText : colors.muted,
                        }}
                      >
                        {p}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Text style={[styles.label, { color: colors.muted }]}>Instructions (optional)</Text>
            <TextInput
              value={instructions}
              onChangeText={setInstructions}
              maxLength={480}
              multiline
              placeholder="Helpful steps or criteria shown to staff..."
              placeholderTextColor={colors.muted}
              style={[
                styles.textarea,
                { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
              ]}
            />

            <Text style={[styles.label, { color: colors.muted }]}>Schedule days *</Text>
            <View style={styles.presetRow}>
              {(['everyday', 'weekends', 'monthly'] as const).map((p) => {
                const active = activePreset === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => {
                      if (p === 'monthly') {
                        setIsMonthly(true);
                      } else {
                        setIsMonthly(false);
                        setDays(presetToDays(p));
                      }
                    }}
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
                      {p === 'everyday' ? 'Every day' : p === 'weekends' ? 'Weekends' : 'Monthly'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {isMonthly ? (
              <View
                style={[
                  styles.monthlyBox,
                  { borderColor: colors.border, backgroundColor: colors.paper },
                ]}
              >
                <Text style={[styles.monthlyTitle, { color: colors.ink }]}>
                  Day of month: {formatOrdinalDay(monthlyDay)}
                </Text>
                <View style={styles.monthGrid}>
                  {MONTH_DAYS.map((d) => {
                    const selected = monthlyDay === d;
                    return (
                      <Pressable
                        key={d}
                        onPress={() => setMonthlyDay(d)}
                        style={[
                          styles.monthDayPill,
                          {
                            backgroundColor: selected ? colors.saffron : colors.secondary,
                            borderColor: selected ? colors.saffron : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: selected ? colors.saffronText : colors.ink,
                            fontVariant: ['tabular-nums'],
                          }}
                        >
                          {d}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.monthlyHint, { color: colors.muted }]}>
                  Days 29–31 run on the last day of shorter months.
                </Text>
              </View>
            ) : (
              <View style={styles.daysRow}>
                {DAY_LABELS.map(({ day, label }) => {
                  const selected = days.includes(day);
                  return (
                    <Pressable
                      key={day}
                      onPress={() => toggleDay(day)}
                      style={[
                        styles.dayPill,
                        {
                          backgroundColor: selected ? colors.saffron : colors.secondary,
                          borderColor: selected ? colors.saffron : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: selected ? colors.saffronText : colors.ink,
                        }}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={[styles.switchBox, { borderColor: colors.border, backgroundColor: colors.paper }]}>
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: colors.ink }]}>Require note</Text>
                <Switch
                  value={reqNote}
                  onValueChange={setReqNote}
                  trackColor={{ true: colors.saffron }}
                />
              </View>
            </View>

            {formError ? (
              <Text style={[styles.errorText, { color: colors.missed }]}>{formError}</Text>
            ) : null}

            <View style={styles.primaryActions}>
              <AppButton
                label="Cancel"
                variant="ghost"
                disabled={saving}
                onPress={onClose}
                style={{ flex: 1 }}
              />
              <AppButton
                label={mode === 'edit' ? 'Save changes' : 'Create task'}
                loading={saving}
                onPress={handleSubmit}
                style={{ flex: 1.5 }}
              />
            </View>

            {mode === 'edit' && task ? (
              <View style={[styles.secondarySection, { borderTopColor: colors.border }]}>
                {onArchiveToggle ? (
                  <AppButton
                    label={task.archived_on ? 'Restore task' : 'Archive task'}
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onPress={() => onArchiveToggle(task)}
                    icon={
                      task.archived_on ? (
                        <RotateCcw size={14} color={colors.ink} />
                      ) : (
                        <Archive size={14} color={colors.ink} />
                      )
                    }
                    style={{ flex: 1 }}
                  />
                ) : null}
                {onDelete ? (
                  <AppButton
                    label="Delete"
                    variant="danger"
                    size="sm"
                    disabled={saving}
                    onPress={() => onDelete(task)}
                    icon={<Trash2 size={14} color="#FFFFFF" />}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: { padding: 4 },
  body: {
    padding: 16,
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  timeLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  timePreview: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  timeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timeTextInput: {
    flex: 1,
  },
  periodToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 3,
    minHeight: 44,
    gap: 3,
  },
  periodBtn: {
    minWidth: 54,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  chips: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textarea: {
    minHeight: 74,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    minHeight: 36,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daysRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
  },
  dayPill: {
    flex: 1,
    minHeight: 36,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthlyBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 10,
    marginTop: 2,
  },
  monthlyTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  monthDayPill: {
    width: 38,
    height: 36,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthlyHint: {
    fontSize: 11,
    lineHeight: 15,
  },
  switchBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    marginTop: 6,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 46,
  },
  switchDivider: {
    height: 1,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 4,
  },
  primaryActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  secondarySection: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    paddingTop: 14,
    borderTopWidth: 1,
  },
});
