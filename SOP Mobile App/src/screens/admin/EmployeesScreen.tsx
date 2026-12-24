import {
  KeyRound,
  Pencil,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  createEmployee,
  deleteEmployee,
  fetchCompanyEmployees,
  resetUserCode,
  setEmployeeActive,
  updateEmployee,
} from '../../api/employees';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { AppLoader } from '../../components/ui/AppLoader';
import { showToast } from '../../components/ui/AppToast';
import { CodeCardModal } from '../../components/ui/CodeCardModal';
import { EmployeeFormModal } from '../../components/ui/EmployeeFormModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { useTheme } from '../../hooks/useTheme';
import { employeeSchema } from '../../lib/schemas';
import { RADIUS } from '../../theme/tokens';
import type { CodeCardPayload, Company, Profile } from '../../types/domain';

type StatusFilter = 'active' | 'inactive' | 'all';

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

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('active');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [codeCard, setCodeCard] = useState<CodeCardPayload | null>(null);

  // Edit modal state
  const [editingEmployee, setEditingEmployee] = useState<Profile | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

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

  const activeCount = useMemo(() => employees.filter((e) => e.is_active).length, [employees]);
  const inactiveCount = employees.length - activeCount;

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (filter === 'active' && !emp.is_active) return false;
      if (filter === 'inactive' && emp.is_active) return false;
      if (q) {
        const hay = `${emp.full_name} ${emp.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [employees, filter, search]);

  const handleAdd = async () => {
    setFormError(null);
    const parsed = employeeSchema.safeParse({ full_name: newName, email: newEmail });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Check name and email.';
      setFormError(msg);
      showToast.error('Check details', msg);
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
      showToast.success('Employee added', parsed.data.full_name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not add employee.';
      setFormError(msg);
      showToast.error('Error', msg);
    } finally {
      setAdding(false);
    }
  };

  const handleSaveEdit = async (payload: { full_name: string; email: string }) => {
    if (!editingEmployee) return;
    setSavingEdit(true);
    try {
      await updateEmployee({
        user_id: editingEmployee.id,
        full_name: payload.full_name,
        email: payload.email,
      });
      setEditingEmployee(null);
      await load(false);
      showToast.success('Employee updated', `Saved ${payload.full_name}.`);
    } finally {
      setSavingEdit(false);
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
      showToast.success('New code ready', emp.full_name);
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not issue code.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = (emp: Profile, closeEditAfter = false) => {
    if (!emp.is_active) {
      setBusyId(emp.id);
      setEmployeeActive({ user_id: emp.id, is_active: true })
        .then(async () => {
          if (closeEditAfter) setEditingEmployee(null);
          await load(false);
          showToast.success('Employee reactivated', emp.full_name);
        })
        .catch((err) => {
          showToast.error('Error', err instanceof Error ? err.message : 'Could not update status.');
        })
        .finally(() => setBusyId(null));
      return;
    }

    Alert.alert(
      'Deactivate employee?',
      `${emp.full_name} will immediately lose access to Store SOP. Past reports remain intact and you can reactivate anytime.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          onPress: async () => {
            setBusyId(emp.id);
            try {
              await setEmployeeActive({ user_id: emp.id, is_active: false });
              if (closeEditAfter) setEditingEmployee(null);
              await load(false);
              showToast.info('Employee deactivated', emp.full_name);
            } catch (err) {
              showToast.error('Error', err instanceof Error ? err.message : 'Could not update status.');
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const confirmDeleteEmployee = (emp: Profile, closeEditAfter = false) => {
    Alert.alert(
      'Delete employee permanently?',
      `Permanently delete ${emp.full_name} (${emp.email})? If they have completion history or deletion is restricted, deactivate them instead.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusyId(emp.id);
            try {
              await deleteEmployee(emp.id);
              if (closeEditAfter) setEditingEmployee(null);
              await load(false);
              showToast.success('Employee deleted', emp.full_name);
            } catch (err) {
              if (closeEditAfter) setEditingEmployee(null);
              showToast.error(
                'Cannot delete employee',
                err instanceof Error ? err.message : 'Could not delete employee.'
              );
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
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

      {employees.length > 0 ? (
        <AppCard style={styles.filterCard}>
          <View style={[styles.searchBox, { backgroundColor: colors.paper, borderColor: colors.border }]}>
            <Search size={16} color={colors.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search name or email..."
              placeholderTextColor={colors.muted}
              style={[styles.searchInput, { color: colors.ink }]}
            />
            {search ? (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <X size={16} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filterRow}>
            {(
              [
                { key: 'active', label: `Active (${activeCount})` },
                { key: 'inactive', label: `Inactive (${inactiveCount})` },
                { key: 'all', label: `All (${employees.length})` },
              ] as Array<{ key: StatusFilter; label: string }>
            ).map((opt) => {
              const active = filter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setFilter(opt.key)}
                  style={[
                    styles.filterBtn,
                    {
                      backgroundColor: active ? colors.saffron : colors.secondary,
                      borderColor: active ? colors.saffron : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: active ? colors.saffronText : colors.ink,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </AppCard>
      ) : null}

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
      ) : filteredEmployees.length === 0 ? (
        <EmptyState
          icon={<Users size={22} color={colors.muted} />}
          title="No matching employees"
          description="Try clearing the search or switching the filter above."
        />
      ) : (
        <AppCard padded={false}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.ink }]}>Staff directory</Text>
            <Text style={[styles.count, { color: colors.muted }]}>
              {filteredEmployees.length} shown · {activeCount} active
            </Text>
          </View>
          {filteredEmployees.map((emp, idx) => {
            const isBusy = busyId === emp.id;
            return (
              <View
                key={emp.id}
                style={[
                  styles.row,
                  idx > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : null,
                  !emp.is_active ? { opacity: 0.68 } : null,
                ]}
              >
                <Pressable onPress={() => setEditingEmployee(emp)} style={styles.empTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.empName, { color: colors.ink }]}>
                      {emp.full_name} {!emp.is_active ? '(Inactive)' : ''}
                    </Text>
                    <Text style={[styles.empEmail, { color: colors.muted }]}>{emp.email}</Text>
                  </View>
                </Pressable>

                <View style={styles.btnRow}>
                  <AppButton
                    label="Edit"
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onPress={() => setEditingEmployee(emp)}
                    icon={<Pencil size={13} color={colors.ink} />}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    label="Code"
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onPress={() => handleResetCode(emp)}
                    icon={<KeyRound size={13} color={colors.ink} />}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    label={emp.is_active ? 'Pause' : 'Restore'}
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    loading={isBusy}
                    onPress={() => handleToggle(emp)}
                    icon={
                      emp.is_active ? (
                        <UserX size={13} color={colors.ink} />
                      ) : (
                        <UserCheck size={13} color={colors.ink} />
                      )
                    }
                    style={{ flex: 1 }}
                  />
                  <Pressable
                    accessibilityLabel={`Delete ${emp.full_name}`}
                    disabled={isBusy}
                    onPress={() => confirmDeleteEmployee(emp)}
                    style={[
                      styles.deleteIconBtn,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.paper,
                        opacity: isBusy ? 0.5 : 1,
                      },
                    ]}
                  >
                    <Trash2 size={15} color={colors.missed} />
                  </Pressable>
                </View>
              </View>
            );
          })}
        </AppCard>
      )}

      <EmployeeFormModal
        visible={Boolean(editingEmployee)}
        employee={editingEmployee}
        saving={savingEdit}
        onSave={handleSaveEdit}
        onToggleActive={(emp) => handleToggle(emp, true)}
        onDelete={(emp) => confirmDeleteEmployee(emp, true)}
        onClose={() => {
          if (!savingEdit) setEditingEmployee(null);
        }}
      />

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
  filterCard: { gap: 10 },
  searchBox: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterBtn: {
    flex: 1,
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deleteIconBtn: {
    minHeight: 44,
    width: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
