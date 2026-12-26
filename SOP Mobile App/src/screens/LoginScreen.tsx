import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Mail } from 'lucide-react-native';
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
import {
  RESET_EMAIL_SENT_MESSAGE,
  cancelCodeReset,
  completeCodeReset,
  sendCodeResetEmail,
  signInWithCredentials,
  verifyCodeResetOtp,
} from '../api/auth';
import { AppButton } from '../components/ui/AppButton';
import { AppCard } from '../components/ui/AppCard';
import { LogoMark } from '../components/ui/LogoMark';
import { useTheme } from '../hooks/useTheme';
import {
  changeCodeSchema,
  resetEmailSchema,
  signInSchema,
  verifyResetOtpSchema,
} from '../lib/schemas';
import { RADIUS } from '../theme/tokens';
import type { UserContext } from '../types/domain';

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60;
const RESEND_COOLDOWN_SECONDS = 60;
type ForgotStep = 'email' | 'otp' | 'new_code';

export function LoginScreen({
  forcedMessage,
  onClearForcedMessage,
  onSignedIn,
}: {
  forcedMessage: string | null;
  onClearForcedMessage: () => void;
  onSignedIn: (ctx: UserContext) => void;
}) {
  const { colors } = useTheme();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [lockSeconds, setLockSeconds] = useState(0);

  const [forgotStep, setForgotStep] = useState<ForgotStep | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [showNewCode, setShowNewCode] = useState(false);
  const [showConfirmCode, setShowConfirmCode] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetInfo, setResetInfo] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lockSeconds]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const id = setInterval(() => {
      setResendSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [resendSeconds]);

  const openForgotFlow = () => {
    onClearForcedMessage();
    setError(null);
    setSuccess(null);
    setResetError(null);
    setResetInfo(null);
    setOtpToken('');
    setNewCode('');
    setConfirmCode('');
    setShowNewCode(false);
    setShowConfirmCode(false);
    setResetEmail(email.trim());
    setForgotStep('email');
  };

  const exitForgotFlow = async (shouldSignOut: boolean) => {
    if (shouldSignOut) {
      await cancelCodeReset();
    }
    setForgotStep(null);
    setResetError(null);
    setResetInfo(null);
    setOtpToken('');
    setNewCode('');
    setConfirmCode('');
    setShowNewCode(false);
    setShowConfirmCode(false);
  };

  const handleSendResetEmail = async () => {
    if (resendSeconds > 0 || resetBusy) return;

    const parsed = resetEmailSchema.safeParse({ email: resetEmail });
    if (!parsed.success) {
      setResetError(parsed.error.issues[0]?.message || 'Enter a valid email address.');
      return;
    }

    setResetBusy(true);
    setResetError(null);
    setResetInfo(null);
    try {
      const res = await sendCodeResetEmail(parsed.data.email);
      if (res.error) {
        setResetError(res.error);
        return;
      }
      setResetEmail(parsed.data.email);
      setOtpToken('');
      setResendSeconds(RESEND_COOLDOWN_SECONDS);
      setResetInfo(RESET_EMAIL_SENT_MESSAGE);
      setForgotStep('otp');
    } finally {
      setResetBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (resetBusy) return;

    const parsedEmail = resetEmailSchema.safeParse({ email: resetEmail });
    if (!parsedEmail.success) {
      setForgotStep('email');
      setResetError('Enter a valid email address first.');
      return;
    }

    const parsedOtp = verifyResetOtpSchema.safeParse({ token: otpToken });
    if (!parsedOtp.success) {
      setResetError(
        parsedOtp.error.issues[0]?.message ||
          'Enter the 6- to 8-digit verification code from your email.'
      );
      return;
    }

    setResetBusy(true);
    setResetError(null);
    try {
      const res = await verifyCodeResetOtp({
        email: parsedEmail.data.email,
        token: parsedOtp.data.token,
      });
      if (res.error) {
        setResetError(res.error);
        return;
      }
      setOtpToken('');
      setNewCode('');
      setConfirmCode('');
      setResetInfo('Email verified. Choose a new sign-in code.');
      setForgotStep('new_code');
    } finally {
      setResetBusy(false);
    }
  };

  const handleCompleteReset = async () => {
    if (resetBusy) return;

    const parsed = changeCodeSchema.safeParse({ newCode, confirmCode });
    if (!parsed.success) {
      setResetError(parsed.error.issues[0]?.message || 'Check your new sign-in code.');
      return;
    }

    setResetBusy(true);
    setResetError(null);
    try {
      const res = await completeCodeReset(parsed.data.newCode);
      if (res.error) {
        if (res.sessionExpired) {
          setResetInfo(null);
          setNewCode('');
          setConfirmCode('');
          setForgotStep('email');
        }
        setResetError(res.error);
        return;
      }

      if (resetEmail.trim()) {
        setEmail(resetEmail.trim().toLowerCase());
      }
      setCode('');
      setShowCode(false);
      setForgotStep(null);
      setResetInfo(null);
      setResetError(null);
      setOtpToken('');
      setNewCode('');
      setConfirmCode('');
      setShowNewCode(false);
      setShowConfirmCode(false);
      setResendSeconds(0);
      setError(null);
      onClearForcedMessage();
      setSuccess(
        'Your sign-in code has been updated. Sign in with your name, email, and new code.'
      );
    } finally {
      setResetBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (lockSeconds > 0) return;
    onClearForcedMessage();
    setError(null);
    setSuccess(null);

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
          </View>

          <AppCard style={styles.card}>
            {forgotStep ? (
              <View>
                <View style={styles.stepRow}>
                  <Text
                    style={[
                      styles.stepItem,
                      {
                        color: forgotStep === 'email' ? colors.lateText : colors.muted,
                        fontWeight: forgotStep === 'email' ? '700' : '500',
                      },
                    ]}
                  >
                    1 Email
                  </Text>
                  <Text style={[styles.stepSep, { color: colors.muted }]}>·</Text>
                  <Text
                    style={[
                      styles.stepItem,
                      {
                        color: forgotStep === 'otp' ? colors.lateText : colors.muted,
                        fontWeight: forgotStep === 'otp' ? '700' : '500',
                      },
                    ]}
                  >
                    2 Verify
                  </Text>
                  <Text style={[styles.stepSep, { color: colors.muted }]}>·</Text>
                  <Text
                    style={[
                      styles.stepItem,
                      {
                        color: forgotStep === 'new_code' ? colors.lateText : colors.muted,
                        fontWeight: forgotStep === 'new_code' ? '700' : '500',
                      },
                    ]}
                  >
                    3 New code
                  </Text>
                </View>

                <Text style={[styles.heading, { color: colors.ink }]}>
                  {forgotStep === 'email'
                    ? 'Reset your sign-in code'
                    : forgotStep === 'otp'
                      ? 'Verify your email'
                      : 'Choose a new code'}
                </Text>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  {forgotStep === 'email'
                    ? 'Enter your account email and we will send you a verification code.'
                    : forgotStep === 'otp'
                      ? 'Enter the numeric verification code from your email to continue.'
                      : 'Create a new sign-in code (at least 6 characters). You will sign in again right after.'}
                </Text>

                {resetError ? (
                  <View
                    style={[
                      styles.alert,
                      { backgroundColor: colors.missedSoft, borderColor: colors.missed },
                    ]}
                  >
                    <AlertCircle size={18} color={colors.missedText} />
                    <Text style={[styles.alertText, { color: colors.missedText }]}>
                      {resetError}
                    </Text>
                  </View>
                ) : null}

                {resetInfo ? (
                  <View
                    style={[
                      styles.alert,
                      { backgroundColor: colors.successSoft, borderColor: colors.success },
                    ]}
                  >
                    {forgotStep === 'otp' ? (
                      <Mail size={18} color={colors.successText} />
                    ) : (
                      <CheckCircle2 size={18} color={colors.successText} />
                    )}
                    <Text style={[styles.alertText, { color: colors.successText }]}>
                      {resetInfo}
                    </Text>
                  </View>
                ) : null}

                {forgotStep === 'email' ? (
                  <>
                    <Text style={[styles.label, { color: colors.ink }]}>Account email</Text>
                    <TextInput
                      value={resetEmail}
                      onChangeText={setResetEmail}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      placeholder="you@store.com"
                      placeholderTextColor={colors.muted}
                      onSubmitEditing={handleSendResetEmail}
                      style={[
                        styles.input,
                        { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
                      ]}
                    />

                    <AppButton
                      label={
                        resendSeconds > 0
                          ? `Wait ${resendSeconds}s to send again`
                          : 'Send verification code'
                      }
                      onPress={handleSendResetEmail}
                      loading={resetBusy}
                      disabled={resendSeconds > 0}
                      style={{ marginTop: 18 }}
                    />

                    <Pressable
                      accessibilityRole="button"
                      hitSlop={8}
                      onPress={() => void exitForgotFlow(false)}
                      style={styles.backRow}
                    >
                      <ArrowLeft size={15} color={colors.muted} />
                      <Text style={[styles.backText, { color: colors.muted }]}>
                        Back to sign in
                      </Text>
                    </Pressable>

                    <Text style={[styles.helperNote, { color: colors.muted }]}>
                      Managers can also reset an employee code from the{' '}
                      <Text style={{ fontWeight: '700', color: colors.ink }}>Staff</Text> tab.
                    </Text>
                  </>
                ) : null}

                {forgotStep === 'otp' ? (
                  <>
                    <Text style={[styles.label, { color: colors.ink }]}>Verification code</Text>
                    <TextInput
                      value={otpToken}
                      onChangeText={(val: string) => setOtpToken(val.replace(/\D/g, '').slice(0, 8))}
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      maxLength={8}
                      placeholder="6-digit code from email"
                      placeholderTextColor={colors.muted}
                      onSubmitEditing={handleVerifyOtp}
                      style={[
                        styles.input,
                        styles.otpInput,
                        { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
                      ]}
                    />

                    <AppButton
                      label="Verify code"
                      onPress={handleVerifyOtp}
                      loading={resetBusy}
                      style={{ marginTop: 18 }}
                    />

                    <View style={styles.otpActionRow}>
                      <Pressable
                        accessibilityRole="button"
                        hitSlop={8}
                        disabled={resendSeconds > 0 || resetBusy}
                        onPress={() => void handleSendResetEmail()}
                      >
                        <Text
                          style={[
                            styles.forgotLink,
                            {
                              color: resendSeconds > 0 ? colors.muted : colors.lateText,
                            },
                          ]}
                        >
                          {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend code'}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        hitSlop={8}
                        onPress={() => {
                          setResetError(null);
                          setResetInfo(null);
                          setForgotStep('email');
                        }}
                      >
                        <Text style={[styles.actionLinkMuted, { color: colors.muted }]}>
                          Change email
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        hitSlop={8}
                        onPress={() => void exitForgotFlow(false)}
                      >
                        <Text style={[styles.actionLinkMuted, { color: colors.muted }]}>
                          Back to sign in
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : null}

                {forgotStep === 'new_code' ? (
                  <>
                    <Text style={[styles.label, { color: colors.ink }]}>New sign-in code</Text>
                    <View
                      style={[
                        styles.codeWrap,
                        { borderColor: colors.border, backgroundColor: colors.paper },
                      ]}
                    >
                      <TextInput
                        value={newCode}
                        onChangeText={setNewCode}
                        secureTextEntry={!showNewCode}
                        autoCapitalize="none"
                        placeholder="At least 6 characters"
                        placeholderTextColor={colors.muted}
                        style={[styles.codeInput, { color: colors.ink }]}
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={showNewCode ? 'Hide new code' : 'Show new code'}
                        hitSlop={8}
                        onPress={() => setShowNewCode((prev) => !prev)}
                        style={styles.eyeBtn}
                      >
                        {showNewCode ? (
                          <EyeOff size={18} color={colors.muted} />
                        ) : (
                          <Eye size={18} color={colors.muted} />
                        )}
                      </Pressable>
                    </View>

                    <Text style={[styles.label, { color: colors.ink }]}>Confirm new code</Text>
                    <View
                      style={[
                        styles.codeWrap,
                        { borderColor: colors.border, backgroundColor: colors.paper },
                      ]}
                    >
                      <TextInput
                        value={confirmCode}
                        onChangeText={setConfirmCode}
                        secureTextEntry={!showConfirmCode}
                        autoCapitalize="none"
                        placeholder="Re-enter your new code"
                        placeholderTextColor={colors.muted}
                        onSubmitEditing={handleCompleteReset}
                        style={[styles.codeInput, { color: colors.ink }]}
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          showConfirmCode ? 'Hide confirmation code' : 'Show confirmation code'
                        }
                        hitSlop={8}
                        onPress={() => setShowConfirmCode((prev) => !prev)}
                        style={styles.eyeBtn}
                      >
                        {showConfirmCode ? (
                          <EyeOff size={18} color={colors.muted} />
                        ) : (
                          <Eye size={18} color={colors.muted} />
                        )}
                      </Pressable>
                    </View>

                    <AppButton
                      label="Save new code"
                      onPress={handleCompleteReset}
                      loading={resetBusy}
                      style={{ marginTop: 18 }}
                    />

                    <Pressable
                      accessibilityRole="button"
                      hitSlop={8}
                      onPress={() => void exitForgotFlow(true)}
                      style={styles.backRow}
                    >
                      <ArrowLeft size={15} color={colors.muted} />
                      <Text style={[styles.backText, { color: colors.muted }]}>
                        Cancel and return to sign in
                      </Text>
                    </Pressable>
                  </>
                ) : null}
              </View>
            ) : (
              <>
                <Text style={[styles.heading, { color: colors.ink }]}>Sign in to your shift</Text>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  Enter your name, email, and the sign-in code from your manager.
                </Text>

                {success ? (
                  <View
                    style={[
                      styles.alert,
                      { backgroundColor: colors.successSoft, borderColor: colors.success },
                    ]}
                  >
                    <CheckCircle2 size={18} color={colors.successText} />
                    <Text style={[styles.alertText, { color: colors.successText }]}>{success}</Text>
                  </View>
                ) : null}

                {displayError ? (
                  <View
                    style={[
                      styles.alert,
                      { backgroundColor: colors.missedSoft, borderColor: colors.missed },
                    ]}
                  >
                    <AlertCircle size={18} color={colors.missedText} />
                    <Text style={[styles.alertText, { color: colors.missedText }]}>
                      {displayError}
                    </Text>
                  </View>
                ) : null}

                <Text style={[styles.label, { color: colors.ink }]}>Full name</Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                  placeholder="e.g. Ali Khan"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
                  ]}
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
                  style={[
                    styles.input,
                    { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
                  ]}
                />

                <View style={styles.codeLabelRow}>
                  <Text style={[styles.label, { color: colors.ink, marginTop: 12, marginBottom: 0 }]}>
                    Code
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={openForgotFlow}
                    style={{ marginTop: 12 }}
                  >
                    <Text style={[styles.forgotLink, { color: colors.lateText }]}>Forgot code?</Text>
                  </Pressable>
                </View>
                <View
                  style={[
                    styles.codeWrap,
                    { borderColor: colors.border, backgroundColor: colors.paper },
                  ]}
                >
                  <TextInput
                    value={code}
                    onChangeText={setCode}
                    secureTextEntry={!showCode}
                    autoCapitalize="none"
                    placeholder="Enter your code"
                    placeholderTextColor={colors.muted}
                    onSubmitEditing={handleSubmit}
                    style={[styles.codeInput, { color: colors.ink }]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={showCode ? 'Hide code' : 'Show code'}
                    hitSlop={8}
                    onPress={() => setShowCode((prev) => !prev)}
                    style={styles.eyeBtn}
                  >
                    {showCode ? (
                      <EyeOff size={18} color={colors.muted} />
                    ) : (
                      <Eye size={18} color={colors.muted} />
                    )}
                  </Pressable>
                </View>

                <AppButton
                  label={lockSeconds > 0 ? `Wait ${lockSeconds}s` : 'Sign in'}
                  onPress={handleSubmit}
                  loading={loading}
                  disabled={lockSeconds > 0}
                  style={{ marginTop: 20 }}
                />
              </>
            )}
          </AppCard>

          <Text style={[styles.footer, { color: colors.muted }]}>
            Powered by Elite Solution USA
          </Text>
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
  codeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  forgotLink: {
    fontSize: 12,
    fontWeight: '600',
  },
  codeWrap: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
  },
  codeInput: {
    flex: 1,
    minHeight: 48,
    fontSize: 15,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  stepItem: {
    fontSize: 12,
  },
  stepSep: {
    fontSize: 12,
  },
  otpInput: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 3,
  },
  otpActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 14,
  },
  actionLinkMuted: {
    fontSize: 12,
    fontWeight: '600',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    alignSelf: 'flex-start',
  },
  backText: {
    fontSize: 13,
    fontWeight: '500',
  },
  helperNote: {
    marginTop: 12,
    fontSize: 12,
    lineHeight: 18,
  },
  footer: {
    marginTop: 24,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '500',
  },
});
