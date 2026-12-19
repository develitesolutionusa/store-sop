import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { RADIUS } from '../../theme/tokens';

export function StatCard({
  label,
  value,
  hint,
  tone = 'default',
  style,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'success' | 'late' | 'missed';
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const valueColor =
    tone === 'success'
      ? colors.success
      : tone === 'late'
        ? colors.late
        : tone === 'missed'
          ? colors.missed
          : colors.ink;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      <View style={[styles.bar, { backgroundColor: colors.saffron }]} />
      <View style={styles.body}>
        <Text numberOfLines={1} style={[styles.label, { color: colors.muted }]}>
          {label}
        </Text>
        <Text style={[styles.value, { color: valueColor }]}>{value}</Text>
        {hint ? (
          <Text numberOfLines={1} style={[styles.hint, { color: colors.muted }]}>
            {hint}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  bar: {
    height: 3,
    width: '100%',
  },
  body: {
    padding: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
  },
  value: {
    marginTop: 4,
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    marginTop: 2,
    fontSize: 11,
  },
});
