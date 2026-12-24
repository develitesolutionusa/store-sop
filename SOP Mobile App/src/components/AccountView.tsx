import Constants from 'expo-constants';
import { Globe, KeyRound, LogOut, Moon, RefreshCw, Sun } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { updateMyCode } from '../api/auth';
import { fetchEmployeeSummaryStats } from '../api/board';
import {
  checkForOtaUpdateManual,
  getUpdateChannelLabel,
  getUpdateIdShort,
  reloadForUpdate,
} from '../hooks/useOtaUpdates';
import { useTheme } from '../hooks/useTheme';
import { changeCodeSchema } from '../lib/schemas';
import { formatClockInTz, formatTimezoneShort } from '../lib/time';
import { RADIUS } from '../theme/tokens';
import type { UserContext } from '../types/domain';
import { AppButton } from './ui/AppButton';
import { AppCard } from './ui/AppCard';
import { showToast } from './ui/AppToast';
import { StatCard } from './ui/StatCard';
import { TimezonePickerModal } from './ui/TimezoneBar';

export function AccountView({
  context,
  displayTimezone,
  onDisplayTimezoneChange,
  onSignOut,
  embedded = false,
}: {
  context: UserContext;
  displayTimezone?: string;
  onDisplayTimezoneChange?: (nextTimezone: string) => void;
  onSignOut: () => void;
  embedded?: boolean;
}) {
  const { colors, isDark, toggleTheme } = useTheme();
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tzPickerOpen, setTzPickerOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const updateChannel = getUpdateChannelLabel();
  const updateId = getUpdateIdShort();
  const storeTz = context.company?.timezone ?? 'America/Chicago';
  const activeTz = displayTimezone ?? storeTz;
  const [stats, setStats] = useState<{ total: number; onTimePct: number; lateCount: number } | null>(
    null
  );

  const companyId = context.company?.id ?? null;
  const companyGraceMinutes = context.company?.grace_minutes ?? 0;

  useEffect(() => {
    if (context.role !== 'employee' || !companyId) return;
    let active = true;
    fetchEmployeeSummaryStats(context.user_id, companyGraceMinutes)
      .then((res) => {
        if (active) setStats(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [context.role, context.user_id, companyId, companyGraceMinutes]);

  const roleLabel =
    context.role === 'super_admin'
      ? 'Super admin'
      : context.role === 'admin'
        ? 'Admin'
        : 'Employee';

  const handleSaveCode = async () => {
    setError(null);
    const parsed = changeCodeSchema.safeParse({ newCode, confirmCode });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your new code.');
      return;
    }
    setSaving(true);
    try {
      const res = await updateMyCode(parsed.data.newCode);
      if (res.error) {
        setError(res.error);
        return;
      }
      setNewCode('');
      setConfirmCode('');
      showToast.success('Code updated', 'Your sign-in code has been changed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await checkForOtaUpdateManual();
      if (res.status === 'updated') {
        Alert.alert('Update ready', res.message, [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Restart now',
            onPress: () => {
              reloadForUpdate().catch(() => {});
            },
          },
        ]);
      } else if (res.status === 'error') {
        showToast.error('Update check failed', res.message);
      } else {
        showToast.info(res.status === 'disabled' ? 'Updates unavailable' : 'Up to date', res.message);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const content = (
    <>
      {context.role === 'employee' && stats ? (
        <View style={styles.statsRow}>
          <StatCard label="Completed" value={stats.total} hint="All-time" style={{ flex: 1 }} />
          <StatCard
            label="On-time"
            value={`${stats.onTimePct}%`}
            tone={stats.onTimePct >= 85 ? 'success' : 'late'}
            hint="Within grace"
            style={{ flex: 1 }}
          />
          <StatCard
            label="Late"
            value={stats.lateCount}
            tone={stats.lateCount > 0 ? 'late' : 'default'}
            hint="Past grace"
            style={{ flex: 1 }}
          />
        </View>
      ) : null}

      <AppCard>
        <Text style={[styles.heading, { color: colors.ink }]}>Account details</Text>
        <View style={styles.detailList}>
          <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.dt, { color: colors.muted }]}>Full name</Text>
            <Text style={[styles.dd, { color: colors.ink }]}>{context.full_name}</Text>
          </View>
          <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.dt, { color: colors.muted }]}>Email</Text>
            <Text style={[styles.dd, { color: colors.ink }]}>{context.email}</Text>
          </View>
          <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.dt, { color: colors.muted }]}>Role</Text>
            <Text style={[styles.dd, { color: colors.ink }]}>{roleLabel}</Text>
          </View>
          <View style={styles.detailRowLast}>
            <Text style={[styles.dt, { color: colors.muted }]}>Company</Text>
            <Text style={[styles.dd, { color: colors.ink }]}>
              {context.company ? context.company.name : 'Store SOP Platform'}
            </Text>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <Pressable
          accessibilityRole="button"
          onPress={toggleTheme}
          style={[styles.themeRow, { borderColor: colors.border, backgroundColor: colors.secondary }]}
        >
          {isDark ? <Sun size={18} color={colors.saffron} /> : <Moon size={18} color={colors.ink} />}
          <Text style={[styles.themeText, { color: colors.ink }]}>
            {isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          </Text>
        </Pressable>

        <AppButton
          label="Sign out"
          variant="ghost"
          onPress={onSignOut}
          icon={<LogOut size={16} color={colors.ink} />}
          style={{ marginTop: 12 }}
        />
      </AppCard>

      {onDisplayTimezoneChange ? (
        <AppCard>
          <View style={styles.titleRow}>
            <Globe size={18} color={colors.saffron} />
            <Text style={[styles.heading, { color: colors.ink }]}>My time zone</Text>
          </View>
          <Text style={[styles.sub, { color: colors.muted }]}>
            {context.role === 'super_admin'
              ? 'Search any country, city, or area for Activity logs. To change an individual store, use Companies.'
              : 'Search any country, city, or area. Your clock, check-in/check-out times, overdue, and late checks automatically update to match.'}
          </Text>

          <Pressable
            onPress={() => setTzPickerOpen(true)}
            style={[
              styles.tzRow,
              { backgroundColor: colors.paper, borderColor: colors.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.tzValue, { color: colors.ink }]} numberOfLines={1}>
                {activeTz}
              </Text>
              <Text style={[styles.tzPreview, { color: colors.muted }]}>
                Current time: {formatClockInTz(new Date(), activeTz)}
              </Text>
            </View>
            <Text style={[styles.tzChange, { color: colors.lateText }]}>Change</Text>
          </Pressable>

          {activeTz !== storeTz ? (
            <AppButton
              label={context.company ? 'Reset to store time zone' : 'Reset to default time zone'}
              variant="ghost"
              size="sm"
              onPress={() => {
                onDisplayTimezoneChange(storeTz);
                showToast.info(
                  'Time zone reset',
                  context.company
                    ? `Showing store time zone (${storeTz}).`
                    : `Showing default time zone (${storeTz}).`
                );
              }}
              style={{ marginTop: 10 }}
            />
          ) : null}
        </AppCard>
      ) : null}

      <AppCard>
        <View style={styles.titleRow}>
          <KeyRound size={18} color={colors.saffron} />
          <Text style={[styles.heading, { color: colors.ink }]}>Change my code</Text>
        </View>
        <Text style={[styles.sub, { color: colors.muted }]}>
          Choose a new sign-in code with at least 6 characters.
        </Text>

        <Text style={[styles.label, { color: colors.ink }]}>New code</Text>
        <TextInput
          value={newCode}
          onChangeText={setNewCode}
          secureTextEntry
          placeholder="Minimum 6 characters"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
        />

        <Text style={[styles.label, { color: colors.ink }]}>Confirm new code</Text>
        <TextInput
          value={confirmCode}
          onChangeText={setConfirmCode}
          secureTextEntry
          placeholder="Re-enter your new code"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
        />

        {error ? <Text style={[styles.error, { color: colors.missed }]}>{error}</Text> : null}

        <AppButton
          label="Update code"
          onPress={handleSaveCode}
          loading={saving}
          style={{ marginTop: 14 }}
        />
      </AppCard>

      <AppCard>
        <View style={styles.titleRow}>
          <RefreshCw size={18} color={colors.saffron} />
          <Text style={[styles.heading, { color: colors.ink }]}>App updates</Text>
        </View>
        <Text style={[styles.sub, { color: colors.muted }]}>
          Updates download automatically when you open the app. You can also check manually anytime.
        </Text>
        <View style={styles.detailList}>
          <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.dt, { color: colors.muted }]}>Version</Text>
            <Text style={[styles.dd, { color: colors.ink }]}>v{appVersion}</Text>
          </View>
          <View style={styles.detailRowLast}>
            <Text style={[styles.dt, { color: colors.muted }]}>Channel</Text>
            <Text style={[styles.dd, { color: colors.ink }]}>
              {updateId ? `${updateChannel} · ${updateId}` : updateChannel}
            </Text>
          </View>
        </View>
        <AppButton
          label="Check for updates"
          variant="ghost"
          onPress={handleCheckUpdate}
          loading={checkingUpdate}
          icon={<RefreshCw size={16} color={colors.ink} />}
          style={{ marginTop: 10 }}
        />
      </AppCard>

      {onDisplayTimezoneChange ? (
        <TimezonePickerModal
          visible={tzPickerOpen}
          title="My time zone"
          selected={activeTz}
          onClose={() => setTzPickerOpen(false)}
          onSelect={(nextTz) => {
            onDisplayTimezoneChange(nextTz);
            showToast.success(
              'Time zone updated',
              `Showing times in ${nextTz} (${formatTimezoneShort(nextTz)}).`
            );
          }}
        />
      ) : null}
    </>
  );

  if (embedded) {
    return <View style={styles.embeddedContainer}>{content}</View>;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
    >
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  embeddedContainer: {
    gap: 14,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heading: {
    fontSize: 17,
    fontWeight: '700',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sub: {
    marginTop: 4,
    fontSize: 12,
    marginBottom: 12,
  },
  detailList: {
    marginTop: 10,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  detailRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 12,
  },
  dt: {
    fontSize: 13,
  },
  dd: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  divider: {
    height: 1,
    marginVertical: 14,
  },
  themeRow: {
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  themeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  error: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '500',
  },
  tzRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 50,
  },
  tzValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  tzPreview: {
    fontSize: 11,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  tzChange: {
    fontSize: 12,
    fontWeight: '700',
  },
});
