import { Trash2, UserCheck, UserX, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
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
import { useTheme } from '../../hooks/useTheme';
import { employeeSchema } from '../../lib/schemas';
import { RADIUS } from '../../theme/tokens';
import type { Profile } from '../../types/domain';
import { AppButton } from './AppButton';

export function EmployeeFormModal({
  visible,
  employee,
  saving,
  onSave,
  onToggleActive,
  onDelete,
  onClose,
}: {
  visible: boolean;
  employee: Profile | null;
  saving: boolean;
  onSave: (payload: { full_name: string; email: string }) => Promise<void>;
  onToggleActive: (employee: Profile) => void;
  onDelete: (employee: Profile) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !employee) return;
    setFormError(null);
    setFullName(employee.full_name);
    setEmail(employee.email);
  }, [visible, employee?.id, employee?.full_name, employee?.email]);

  const dirty =
    Boolean(employee) &&
    (fullName.trim() !== employee!.full_name || email.trim() !== employee!.email);

  const handleSubmit = async () => {
    setFormError(null);
    const parsed = employeeSchema.safeParse({ full_name: fullName, email });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check employee details.');
      return;
    }

    try {
      await onSave(parsed.data);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update employee.');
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
            <Text style={[styles.headerTitle, { color: colors.ink }]}>Edit employee</Text>
            <Pressable
              accessibilityLabel="Close edit employee dialog"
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
            <Text style={[styles.label, { color: colors.muted }]}>Full name *</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              maxLength={120}
              placeholder="e.g. Ali Khan"
              placeholderTextColor={colors.muted}
              style={[
                styles.input,
                { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
              ]}
            />

            <Text style={[styles.label, { color: colors.muted }]}>Email *</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              maxLength={160}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="ali@store.com"
              placeholderTextColor={colors.muted}
              style={[
                styles.input,
                { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
              ]}
            />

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
                label="Save changes"
                loading={saving}
                disabled={!dirty}
                onPress={handleSubmit}
                style={{ flex: 1.5 }}
              />
            </View>

            {employee ? (
              <View style={[styles.secondarySection, { borderTopColor: colors.border }]}>
                <AppButton
                  label={employee.is_active ? 'Deactivate' : 'Reactivate'}
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onPress={() => onToggleActive(employee)}
                  icon={
                    employee.is_active ? (
                      <UserX size={14} color={colors.ink} />
                    ) : (
                      <UserCheck size={14} color={colors.ink} />
                    )
                  }
                  style={{ flex: 1 }}
                />
                <AppButton
                  label="Delete"
                  variant="danger"
                  size="sm"
                  disabled={saving}
                  onPress={() => onDelete(employee)}
                  icon={<Trash2 size={14} color="#FFFFFF" />}
                  style={{ flex: 1 }}
                />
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
    maxHeight: '85%',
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
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 4,
  },
  primaryActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  secondarySection: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    paddingTop: 14,
    borderTopWidth: 1,
  },
});
