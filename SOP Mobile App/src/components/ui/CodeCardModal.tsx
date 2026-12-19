import { KeyRound } from 'lucide-react-native';
import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { RADIUS } from '../../theme/tokens';
import type { CodeCardPayload } from '../../types/domain';
import { AppButton } from './AppButton';

export function CodeCardModal({
  payload,
  onClose,
}: {
  payload: CodeCardPayload | null;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  if (!payload) return null;

  return (
    <Modal visible={Boolean(payload)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.headerRow}>
            <KeyRound size={20} color={colors.saffron} />
            <Text style={[styles.title, { color: colors.ink }]}>{payload.title}</Text>
          </View>
          <Text style={[styles.note, { color: colors.muted }]}>
            Share these credentials directly. For security, this one-time sign-in code will not be shown again.
          </Text>

          <View style={[styles.card, { backgroundColor: colors.paper, borderColor: colors.ink }]}>
            <Text style={[styles.company, { color: colors.muted }]}>{payload.companyName}</Text>
            <View style={styles.row}>
              <Text style={[styles.k, { color: colors.muted }]}>Name</Text>
              <Text style={[styles.v, { color: colors.ink }]}>{payload.fullName}</Text>
            </View>
            <View style={styles.row}>
              <Text style={[styles.k, { color: colors.muted }]}>Email</Text>
              <Text style={[styles.v, { color: colors.ink }]}>{payload.email}</Text>
            </View>
            <View style={[styles.codeBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.k, { color: colors.muted }]}>Sign-in code</Text>
              <Text selectable style={[styles.code, { color: colors.ink }]}>
                {payload.code}
              </Text>
            </View>
          </View>

          <AppButton label="Done" onPress={onClose} style={styles.btn} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 27, 31, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
  },
  note: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    marginTop: 16,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    padding: 16,
    gap: 10,
  },
  company: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  k: {
    fontSize: 12,
  },
  v: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  codeBox: {
    marginTop: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
  },
  code: {
    marginTop: 4,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 4,
    fontVariant: ['tabular-nums'],
  },
  btn: {
    marginTop: 16,
  },
});
