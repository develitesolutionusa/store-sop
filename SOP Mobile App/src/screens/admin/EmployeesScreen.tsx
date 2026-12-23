import { KeyRound, UserCheck, UserPlus, Users, UserX } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppLoader } from '../../components/ui/AppLoader';
import {
  createEmployee,
  fetchCompanyEmployees,
  resetUserCode,
  setEmployeeActive,
} from '../../api/employees';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { CodeCardModal } from '../../components/ui/CodeCardModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { useTheme } from '../../hooks/useTheme';
import { employeeSchema } from '../../lib/schemas';
import { RADIUS } from '../../theme/tokens';
import type { CodeCardPayload, Company, Profile } from '../../types/domain';

export function EmployeesScreen({ company }: { company: Company }) {
  const { colors } = useTheme();
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [codeCard, setCodeCard] = useState<CodeCardPayload | null>(null);

  const load = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        setEmployees(await fetchCompanyEmployees(company.id));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load staff.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [company.id]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  const handleAdd = async () => {
    setFormError(null);
    const parsed = employeeSchema.safeParse({ full_name: newName, email: newEmail });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check name and email.');
      return;
    }
    setAdding(true);
    try {
      const res = await createEmployee(parsed.data);
      setNewName('');
      setNewEmail('');
      await load(false);
      setCodeCard({
        title: `Employee created: ${parsed.data.full_name}`,
        fullName: parsed.data.full_name,
        email: parsed.data.email,
        code: res.code,
        companyName: company.name,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add employee.');
    } finally {
      setAdding(false);
    }
  };

  const handleResetCode = async (emp: Profile) => {
    setBusyId(emp.id);
    try {
      const res = await resetUserCode(emp.id);
      setCodeCard({
        title: `New code for ${emp.full_name}`,
        fullName: emp.full_name,
        email: emp.email,
        code: res.code,
        companyName: company.name,
      });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not issue code.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (emp: Profile) => {
    setBusyId(emp.id);
    try {
      await setEmployeeActive({ user_id: emp.id, is_active: !emp.is_active });
      await load(false);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.saffron} />
      }
    >
      <AppCard>
        <View style={styles.titleRow}>
          <UserPlus size={18} color={colors.saffron} />
          <Text style={[styles.heading, { color: colors.ink }]}>Add employee</Text>
        </View>
        <TextInput
          value={newName}
          onChangeText={setNewName}
          placeholder="Full name (e.g. Ali Khan)"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
        />
        <TextInput
          value={newEmail}
          onChangeText={setNewEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Email (e.g. ali@store.com)"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
        />
        {formError ? <Text style={[styles.error, { color: colors.missed }]}>{formError}</Text> : null}
        <AppButton
          label="Add employee"
          onPress={handleAdd}
          loading={adding}
          icon={<UserPlus size={16} color={colors.saffronText} />}
          style={{ marginTop: 12 }}
        />
      </AppCard>

      {loading ? (
        <AppLoader label="Loading staff directory..." style={{ marginTop: 28 }} />
      ) : error ? (
        <EmptyState
          icon={<Users size={22} color={colors.missed} />}
          title="Couldn't load staff"
          description={error}
          actionLabel="Retry"
          onAction={() => load(false)}
        />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={<Users size={22} color={colors.muted} />}
          title="No employees yet"
          description="Add your first team member above to generate their sign-in code."
        />
      ) : (
        <AppCard padded={false}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.ink }]}>Staff directory</Text>
            <Text style={[styles.count, { color: colors.muted }]}>
              {employees.filter((e) => e.is_active).length} active
            </Text>
          </View>
          {employees.map((emp, idx) => (
            <View
              key={emp.id}
              style={[
                styles.row,
                idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                !emp.is_active && { opacity: 0.6 },
              ]}
            >
              <View style={styles.empTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.empName, { color: colors.ink }]}>
                    {emp.full_name} {!emp.is_active ? '(Inactive)' : ''}
                  </Text>
                  <Text style={[styles.empEmail, { color: colors.muted }]}>{emp.email}</Text>
                </View>
              </View>
              <View style={styles.btnRow}>
                <AppButton
                  label="New code"
                  variant="ghost"
                  size="sm"
                  disabled={busyId === emp.id}
                  onPress={() => handleResetCode(emp)}
                  icon={<KeyRound size={14} color={colors.ink} />}
                  style={{ flex: 1 }}
                />
                <AppButton
                  label={emp.is_active ? 'Deactivate' : 'Reactivate'}
                  variant="ghost"
                  size="sm"
                  disabled={busyId === emp.id}
                  onPress={() => handleToggle(emp)}
                  icon={
                    emp.is_active ? (
                      <UserX size={14} color={colors.ink} />
                    ) : (
                      <UserCheck size={14} color={colors.ink} />
                    )
                  }
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ))}
        </AppCard>
      )}

      <CodeCardModal payload={codeCard} onClose={() => setCodeCard(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  heading: { fontSize: 16, fontWeight: '700' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 14,
    marginTop: 8,
  },
  error: { marginTop: 8, fontSize: 13 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  count: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  row: { padding: 14, gap: 10 },
  empTop: { flexDirection: 'row', justifyContent: 'space-between' },
  empName: { fontSize: 15, fontWeight: '600' },
  empEmail: { fontSize: 12, marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 8 },
});
