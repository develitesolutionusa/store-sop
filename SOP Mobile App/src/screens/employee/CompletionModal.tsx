import { FileText, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../../components/ui/AppButton';
import { useTheme } from '../../hooks/useTheme';
import { parseMonthlySchedule } from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Task } from '../../types/domain';

export function CompletionModal({
  task,
  onClose,
  onSubmit,
}: {
  task: Task | null;
  onClose: () => void;
  onSubmit: (payload: { note: string | null }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!task) return null;

  const handleSubmit = async () => {
    setError(null);
    if (task.requires_note && !note.trim()) {
      setError('A note is required to complete this task.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({ note: note.trim() || null });
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={Boolean(task)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.ink }]}>{task.title}</Text>
            <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          {(() => {
            const cleanInst = parseMonthlySchedule(task.instructions).cleanInstructions;
            return cleanInst ? (
              <Text style={[styles.desc, { color: colors.muted }]}>{cleanInst}</Text>
            ) : null;
          })()}

          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
            <View style={styles.section}>
              <View style={styles.labelRow}>
                <FileText size={16} color={colors.saffron} />
                <Text style={[styles.label, { color: colors.ink }]}>
                  Note {task.requires_note ? '(required)' : '(optional)'}
                </Text>
              </View>
              <TextInput
                value={note}
                onChangeText={setNote}
                multiline
                maxLength={500}
                placeholder="e.g. Sanitizer at 200 ppm, fridge at 38°F"
                placeholderTextColor={colors.muted}
                style={[
                  styles.textarea,
                  { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
                ]}
              />
            </View>

            {error ? <Text style={[styles.error, { color: colors.missed }]}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <AppButton
              label="Cancel"
              variant="ghost"
              onPress={onClose}
              disabled={submitting}
              style={{ flex: 1 }}
            />
            <AppButton
              label="Mark done"
              onPress={handleSubmit}
              loading={submitting}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 27, 31, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: {
    fontSize: 13,
    marginBottom: 12,
  },
  section: {
    marginTop: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  textarea: {
    minHeight: 88,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  error: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
});
