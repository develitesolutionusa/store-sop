import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  type ViewStyle,
} from 'react-native';
import { ButtonSpinner } from './AppLoader';
import { useTheme } from '../../hooks/useTheme';
import { RADIUS } from '../../theme/tokens';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
}

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  style,
}: AppButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;

  const bg =
    variant === 'primary'
      ? colors.saffron
      : variant === 'danger'
        ? colors.missed
        : variant === 'secondary'
          ? colors.ink
          : 'transparent';

  const textColor =
    variant === 'primary'
      ? colors.saffronText
      : variant === 'danger'
        ? '#FFFFFF'
        : variant === 'secondary'
          ? colors.paper
          : colors.ink;

  const borderColor = variant === 'ghost' ? colors.border : 'transparent';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'sm' ? styles.sm : styles.md,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'ghost' ? 1 : 0,
          opacity: isDisabled ? 0.55 : pressed ? 0.86 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ButtonSpinner size={18} color={textColor} />
      ) : (
        <>
          {icon}
          <Text style={[styles.text, size === 'sm' ? styles.textSm : styles.textMd, { color: textColor }]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
  },
  md: {
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  sm: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  text: {
    fontWeight: '600',
  },
  textMd: {
    fontSize: 15,
  },
  textSm: {
    fontSize: 13,
  },
});
