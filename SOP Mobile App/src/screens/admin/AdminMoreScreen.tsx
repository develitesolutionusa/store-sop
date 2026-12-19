import { Megaphone, Sliders } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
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
import { useTheme } from '../../hooks/useTheme';
import { companySettingsSchema } from '../../lib/schemas';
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
  const [grace, setGrace] = useState(String(company.grace_minutes));
  const [undo, setUndo] = useState(String(company.undo_minutes));
  const [cutoff, setCutoff] = useState(String(company.day_cutoff_hours));
  const [notice, setNotice] = useState(company.notice || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (nextNotice: string | null) => {
    const parsed = companySettingsSchema.safeParse({
      timezone: company.timezone,
      grace_minutes: Number(grace),
      undo_minutes: Number(undo),
      day_cutoff_hours: Number(cutoff),
      notice: nextNotice,
    });
    if (!parsed.success) {
      Alert.alert('Check settings', parsed.error.issues[0]?.message || 'Invalid values.');
      return;
    }
    setSaving(true);
    try {
      await updateCompanySettings(company.id, parsed.data);
      await onCompanyUpdated();
      Alert.alert('Saved', 'Store settings updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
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
        <Text style={[styles.sub, { color: colors.muted }]}>Time zone: {company.timezone}</Text>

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
          loading={saving}
          onPress={() => handleSave(notice.trim() || null)}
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
            loading={saving}
            onPress={() => handleSave(notice.trim() || null)}
            style={{ flex: 1 }}
          />
          {company.notice ? (
            <AppButton
              label="Clear"
              variant="ghost"
              loading={saving}
              onPress={() => {
                setNotice('');
                handleSave(null);
              }}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </AppCard>

      <AccountView context={context} onSignOut={onSignOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 24 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 4 },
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
});
