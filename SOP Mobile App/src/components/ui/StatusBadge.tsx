import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { formatLateDuration } from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { TaskStatus } from '../../types/domain';

export function StatusBadge({
  status,
  minutesLateCount = 0,
  secondsLateCount,
}: {
  status: TaskStatus;
  minutesLateCount?: number;
  secondsLateCount?: number;
}) {
  const { colors } = useTheme();

  if (status === 'on_time') {
    return (
      <View style={[styles.pill, { backgroundColor: colors.successSoft }]}>
        <CheckCircle2 size={13} color={colors.successText} />
        <Text style={[styles.text, { color: colors.successText }]}>On time</Text>
      </View>
    );
  }
  if (status === 'late') {
    const totalSecs =
      secondsLateCount !== undefined
        ? Math.max(0, secondsLateCount)
        : Math.max(0, minutesLateCount * 60);
    return (
      <View style={[styles.pill, { backgroundColor: colors.lateSoft }]}>
        <AlertTriangle size={13} color={colors.lateText} />
        <Text style={[styles.text, { color: colors.lateText }]}>
          Late by {formatLateDuration(totalSecs)}
        </Text>
      </View>
    );
  }
  if (status === 'missed') {
    return (
      <View style={[styles.pill, { backgroundColor: colors.missedSoft }]}>
        <XCircle size={13} color={colors.missedText} />
        <Text style={[styles.text, { color: colors.missedText }]}>Missed</Text>
      </View>
    );
  }
  return (
    <View style={[styles.pill, { backgroundColor: colors.pendingSoft }]}>
      <Clock size={13} color={colors.pendingText} />
      <Text style={[styles.text, { color: colors.pendingText }]}>Pending</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
