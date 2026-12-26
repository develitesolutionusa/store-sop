import { ChevronRight, Globe, Megaphone, ScrollText, Sliders } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { updateCompanySettings } from '../../api/reports';
import { AccountView } from '../../components/AccountView';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { showToast } from '../../components/ui/AppToast';
import { AuditLogModal } from '../../components/ui/AuditLogModal';
import { TimezonePickerModal } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
import { companySettingsSchema } from '../../lib/schemas';
import { formatClockInTz } from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Company, UserContext } from '../../types/domain';

export function AdminMoreScreen({
  context,
  company,
  onCompanyUpdated,
  onSignOut,
}: {
  context: UserContext;
  company: Company;
  onCompanyUpdated: () => Promise<void>;
  onSignOut: () => void;
}) {
  const { colors } = useTheme();
  const [timezone, setTimezone] = useState(company.timezone);
  const [tzPickerOpen, setTzPickerOpen] = useState(false);
  const [grace, setGrace] = useState(String(company.grace_minutes));
  const [undo, setUndo] = useState(String(company.undo_minutes));
  const [cutoff, setCutoff] = useState(String(company.day_cutoff_hours));
  const [notice, setNotice] = useState(company.notice || '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingNotice, setSavingNotice] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);

  useEffect(() => {
    setTimezone(company.timezone);
    setGrace(String(company.grace_minutes));
    setUndo(String(company.undo_minutes));
    setCutoff(String(company.day_cutoff_hours));
    setNotice(company.notice || '');
  }, [
    company.timezone,
    company.grace_minutes,
    company.undo_minutes,
    company.day_cutoff_hours,
    company.notice,
  ]);

  const parseWholeNumber = (raw: string, label: string): number | null => {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      showToast.error('Check settings', `${label} must be a whole number.`);
      return null;
    }
    return Number(trimmed);
  };

  const handleSaveSettings = async () => {
    const graceVal = parseWholeNumber(grace, 'Grace minutes');
    if (graceVal === null) return;
    const undoVal = parseWholeNumber(undo, 'Undo minutes');
    if (undoVal === null) return;
    const cutoffVal = parseWholeNumber(cutoff, 'Day cutoff hours');
    if (cutoffVal === null) return;

    const parsed = companySettingsSchema.safeParse({
      timezone,
      grace_minutes: graceVal,
      undo_minutes: undoVal,
      day_cutoff_hours: cutoffVal,
      notice: company.notice ?? null,
    });
    if (!parsed.success) {
      showToast.error('Check settings', parsed.error.issues[0]?.message || 'Invalid values.');
      return;
    }
    setSavingSettings(true);
    try {
      await updateCompanySettings(company.id, parsed.data);
      await onCompanyUpdated();
      showToast.success('Saved', 'Store timing rules updated.');
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveNotice = async (nextNotice: string | null) => {
    const parsed = companySettingsSchema.safeParse({
      timezone: company.timezone,
      grace_minutes: company.grace_minutes,
      undo_minutes: company.undo_minutes,
      day_cutoff_hours: company.day_cutoff_hours,
      notice: nextNotice,
    });
    if (!parsed.success) {
      showToast.error('Check announcement', parsed.error.issues[0]?.message || 'Invalid text.');
      return;
    }
    setSavingNotice(true);
    try {
      await updateCompanySettings(company.id, parsed.data);
      await onCompanyUpdated();
      setNotice(nextNotice || '');
      showToast.success(
        nextNotice ? 'Announcement posted' : 'Announcement cleared',
        nextNotice ? 'Staff will see this on their Today screen.' : 'Removed from staff view.'
      );
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not update announcement.');
    } finally {
      setSavingNotice(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
    >
      <AppCard>
        <View style={styles.titleRow}>
          <Sliders size={18} color={colors.saffron} />
          <Text style={[styles.heading, { color: colors.ink }]}>Store timing rules</Text>
        </View>
        <Text style={[styles.label, { color: colors.muted, marginTop: 12 }]}>Store time zone</Text>
        <Pressable
          onPress={() => setTzPickerOpen(true)}
          style={[
            styles.tzBtn,
            { backgroundColor: colors.paper, borderColor: colors.border },
          ]}
        >
          <Globe size={16} color={colors.saffron} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.tzValue, { color: colors.ink }]} numberOfLines={1}>
              {timezone}
            </Text>
            <Text style={[styles.tzPreview, { color: colors.muted }]}>
              Current time: {formatClockInTz(new Date(), timezone)}
            </Text>
          </View>
          <Text style={[styles.tzChange, { color: colors.lateText }]}>Change</Text>
        </Pressable>

        <View style={styles.row3}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Grace (m)</Text>
            <TextInput
              value={grace}
              onChangeText={setGrace}
              keyboardType="number-pad"
              style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Undo (m)</Text>
            <TextInput
              value={undo}
              onChangeText={setUndo}
              keyboardType="number-pad"
              style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Cutoff (h)</Text>
            <TextInput
              value={cutoff}
              onChangeText={setCutoff}
              keyboardType="number-pad"
              style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
            />
          </View>
        </View>

        <AppButton
          label="Save settings"
          loading={savingSettings}
          onPress={handleSaveSettings}
          style={{ marginTop: 12 }}
        />
      </AppCard>

      <AppCard>
        <View style={styles.titleRow}>
          <Megaphone size={18} color={colors.saffron} />
          <Text style={[styles.heading, { color: colors.ink }]}>Staff announcement</Text>
        </View>
        <TextInput
          value={notice}
          onChangeText={setNotice}
          multiline
          maxLength={500}
          placeholder="Shown on every employee's Today screen"
          placeholderTextColor={colors.muted}
          style={[styles.textarea, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
        />
        <View style={styles.btnRow}>
          <AppButton
            label="Post"
            loading={savingNotice}
            onPress={() => handleSaveNotice(notice.trim() || null)}
            style={{ flex: 1 }}
          />
          {company.notice ? (
            <AppButton
              label="Clear"
              variant="ghost"
              loading={savingNotice}
              onPress={() => handleSaveNotice(null)}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </AppCard>

      <AppCard>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAuditOpen(true)}
          style={styles.auditTrigger}
        >
          <View style={[styles.auditIconWrap, { backgroundColor: colors.paper, borderColor: colors.border }]}>
            <ScrollText size={18} color={colors.saffron} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.heading, { color: colors.ink }]}>Company audit log</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              View recent changes to tasks, staff, settings, and undo actions.
            </Text>
          </View>
          <ChevronRight size={18} color={colors.muted} />
        </Pressable>
      </AppCard>

      <AccountView context={context} onSignOut={onSignOut} embedded />

      <TimezonePickerModal
        visible={tzPickerOpen}
        title="Store time zone"
        selected={timezone}
        onSelect={setTimezone}
        onClose={() => setTzPickerOpen(false)}
      />

      <AuditLogModal
        visible={auditOpen}
        company={company}
        onClose={() => setAuditOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 24 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 4 },
  tzBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 50,
  },
  tzValue: { fontSize: 14, fontWeight: '600' },
  tzPreview: { fontSize: 11, marginTop: 1, fontVariant: ['tabular-nums'] },
  tzChange: { fontSize: 12, fontWeight: '700' },
  row3: { flexDirection: 'row', gap: 8, marginTop: 10 },
  label: { fontSize: 11, fontWeight: '600', marginBottom: 4 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  textarea: {
    minHeight: 80,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    fontSize: 14,
    marginTop: 10,
    textAlignVertical: 'top',
  },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  auditTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  auditIconWrap: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
