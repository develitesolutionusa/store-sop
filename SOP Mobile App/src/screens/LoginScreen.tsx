import { AlertCircle, Moon, Sun } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signInWithCredentials } from '../api/auth';
import { AppButton } from '../components/ui/AppButton';
import { AppCard } from '../components/ui/AppCard';
import { LogoMark } from '../components/ui/LogoMark';
import { useTheme } from '../hooks/useTheme';
import { signInSchema } from '../lib/schemas';
import { RADIUS } from '../theme/tokens';
import type { UserContext } from '../types/domain';

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60;

export function LoginScreen({
  forcedMessage,
  onClearForcedMessage,
  onSignedIn,
}: {
  forcedMessage: string | null;
  onClearForcedMessage: () => void;
  onSignedIn: (ctx: UserContext) => void;
}) {
  const { colors, isDark, toggleTheme } = useTheme();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lockSeconds]);

  const handleSubmit = async () => {
    if (lockSeconds > 0) return;
    onClearForcedMessage();
    setError(null);

    const parsed = signInSchema.safeParse({ fullName, email, code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your sign-in details.');
      return;
    }

    setLoading(true);
    try {
      const res = await signInWithCredentials(parsed.data);
      if (res.context) {
        setAttempts(0);
        onSignedIn(res.context);
        return;
      }

      if (res.lockoutTrigger) {
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        if (nextAttempts >= MAX_ATTEMPTS) {
          setLockSeconds(LOCKOUT_SECONDS);
          setAttempts(0);
          setError('Too many failed attempts. Please wait 60 seconds and try again.');
          return;
        }
      }
      setError(res.error || "Name, email and code don't match. Check with your manager.");
    } finally {
      setLoading(false);
    }
  };

  const displayError = error || forcedMessage;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.topRow}>
            <View style={styles.brandRow}>
              <LogoMark size={38} />
              <View>
                <Text style={[styles.brandTitle, { color: colors.ink }]}>Store SOP</Text>
                <Text style={[styles.brandSub, { color: colors.muted }]}>
                  Opening &amp; closing checklists
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityLabel={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              onPress={toggleTheme}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              {isDark ? <Sun size={18} color={colors.ink} /> : <Moon size={18} color={colors.ink} />}
            </Pressable>
          </View>

          <AppCard style={styles.card}>
            <Text style={[styles.heading, { color: colors.ink }]}>Sign in to your shift</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              Enter your name, email, and the sign-in code from your manager.
            </Text>

            {displayError ? (
              <View
                style={[
                  styles.alert,
                  { backgroundColor: colors.missedSoft, borderColor: colors.missed },
                ]}
              >
                <AlertCircle size={18} color={colors.missedText} />
                <Text style={[styles.alertText, { color: colors.missedText }]}>{displayError}</Text>
              </View>
            ) : null}

            <Text style={[styles.label, { color: colors.ink }]}>Full name</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              placeholder="e.g. Ali Khan"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
            />

            <Text style={[styles.label, { color: colors.ink }]}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="you@store.com"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
            />

            <Text style={[styles.label, { color: colors.ink }]}>Code</Text>
            <TextInput
              value={code}
              onChangeText={setCode}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Enter your code"
              placeholderTextColor={colors.muted}
              onSubmitEditing={handleSubmit}
              style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
            />

            <AppButton
              label={lockSeconds > 0 ? `Wait ${lockSeconds}s` : 'Sign in'}
              onPress={handleSubmit}
              loading={loading}
              disabled={lockSeconds > 0}
              style={{ marginTop: 20 }}
            />
          </AppCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  brandSub: {
    fontSize: 12,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    padding: 22,
  },
  heading: {
    fontSize: 24,
    fontWeight: '700',
  },
  sub: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 14,
  },
  alertText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 15,
  },
});
