import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { CircleFade, Flow } from 'react-native-animated-spinkit';
import { useTheme } from '../../hooks/useTheme';

interface AppLoaderProps {
  label?: string;
  size?: number;
  color?: string;
  variant?: 'circle' | 'dots';
  style?: StyleProp<ViewStyle>;
}

/**
 * Shared loading indicator powered by `react-native-animated-spinkit` (pure JS, OTA-safe).
 */
export function AppLoader({
  label,
  size,
  color,
  variant = 'dots',
  style,
}: AppLoaderProps) {
  const { colors } = useTheme();
  const tint = color ?? colors.saffron;

  return (
    <View style={[styles.wrap, style]} accessibilityRole="progressbar">
      {variant === 'circle' ? (
        <CircleFade size={size ?? 36} color={tint} />
      ) : (
        <Flow size={size ?? 44} color={tint} />
      )}
      {label ? <Text style={[styles.label, { color: colors.muted }]}>{label}</Text> : null}
    </View>
  );
}

/**
 * Compact spinner for buttons and inline loading actions.
 */
export function ButtonSpinner({ size = 18, color }: { size?: number; color?: string }) {
  const { colors } = useTheme();
  return <CircleFade size={size} color={color ?? colors.saffron} />;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
});
