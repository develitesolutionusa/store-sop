import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast, { type ToastConfig, type ToastConfigParams } from 'react-native-toast-message';
import { useTheme } from '../../hooks/useTheme';
import { RADIUS } from '../../theme/tokens';

export type ToastTone = 'success' | 'error' | 'info';

export interface ShowToastOptions {
  tone: ToastTone;
  title: string;
  message?: string;
  duration?: number;
}

export function showToast({ tone, title, message, duration }: ShowToastOptions) {
  Toast.show({
    type: tone,
    text1: title,
    text2: message,
    position: 'top',
    visibilityTime: duration ?? (tone === 'error' ? 5000 : 3200),
  });
}

showToast.success = (title: string, message?: string) =>
  showToast({ tone: 'success', title, message });

showToast.error = (title: string, message?: string) =>
  showToast({ tone: 'error', title, message });

showToast.info = (title: string, message?: string) =>
  showToast({ tone: 'info', title, message });

function ToastCard({
  tone,
  text1,
  text2,
  onPress,
}: {
  tone: ToastTone;
  text1?: string;
  text2?: string;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const accent =
    tone === 'success' ? colors.success : tone === 'error' ? colors.missed : colors.saffron;

  return (
    <Pressable
      onPress={() => {
        Toast.hide();
        onPress?.();
      }}
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderLeftColor: accent,
        },
      ]}
    >
      <View style={styles.iconWrap}>
        {tone === 'success' ? (
          <CheckCircle2 size={20} color={colors.success} />
        ) : tone === 'error' ? (
          <AlertCircle size={20} color={colors.missed} />
        ) : (
          <Info size={20} color={colors.saffron} />
        )}
      </View>
      <View style={styles.textWrap}>
        {text1 ? (
          <Text style={[styles.title, { color: colors.ink }]} numberOfLines={2}>
            {text1}
          </Text>
        ) : null}
        {text2 ? (
          <Text style={[styles.message, { color: colors.muted }]} numberOfLines={3}>
            {text2}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function AppToastHost() {
  const insets = useSafeAreaInsets();

  const config: ToastConfig = useMemo(
    () => ({
      success: (props: ToastConfigParams<unknown>) => (
        <ToastCard tone="success" text1={props.text1} text2={props.text2} onPress={props.onPress} />
      ),
      error: (props: ToastConfigParams<unknown>) => (
        <ToastCard tone="error" text1={props.text1} text2={props.text2} onPress={props.onPress} />
      ),
      info: (props: ToastConfigParams<unknown>) => (
        <ToastCard tone="info" text1={props.text1} text2={props.text2} onPress={props.onPress} />
      ),
    }),
    []
  );

  return <Toast config={config} topOffset={Math.max(insets.top + 8, 24)} />;
}

const styles = StyleSheet.create({
  card: {
    width: '92%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  iconWrap: {
    marginTop: 1,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  message: {
    fontSize: 12,
    lineHeight: 17,
  },
});
