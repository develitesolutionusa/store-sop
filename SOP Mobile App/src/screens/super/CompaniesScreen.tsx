import {
  Building2,
  CheckCircle2,
  Globe,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plus,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppLoader } from '../../components/ui/AppLoader';
import { showToast } from '../../components/ui/AppToast';
import {
  createCompany,
  fetchAllAdminProfiles,
  fetchAllCompanies,
  fetchPlatformOverview,
  setCompanyStatus,
  updateCompany,
} from '../../api/companies';
import { resetUserCode } from '../../api/employees';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { CodeCardModal } from '../../components/ui/CodeCardModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatCard } from '../../components/ui/StatCard';
import { TimezonePickerModal } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
import { createCompanySchema } from '../../lib/schemas';
import { formatClockInTz, formatRelativeTime, formatTimezoneShort } from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type {
  CodeCardPayload,
  Company,
  Plan,
  PlatformOverviewRow,
  Profile,
} from '../../types/domain';

const PLAN_PRICES: Record<Plan, number> = { basic: 29, pro: 59, premium: 99 };

export function CompaniesScreen() {
  const { colors } = useTheme();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [overview, setOverview] = useState<PlatformOverviewRow[]>([]);
  const [admins, setAdmins] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [plan, setPlan] = useState<Plan>('pro');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [codeCard, setCodeCard] = useState<CodeCardPayload | null>(null);
  const [tzCompany, setTzCompany] = useState<Company | null>(null);

  const load = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [c, o, a] = await Promise.all([
        fetchAllCompanies(),
        fetchPlatformOverview(),
        fetchAllAdminProfiles(),
      ]);
      setCompanies(c);
      setOverview(o);
      setAdmins(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load companies.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const overviewMap = useMemo(() => new Map(overview.map((r) => [r.company_id, r])), [overview]);
  const adminMap = useMemo(
    () => new Map(admins.filter((a) => a.company_id).map((a) => [a.company_id!, a])),
    [admins]
  );

  const activeCompanies = companies.filter((c) => c.status === 'active');
  const revenue = activeCompanies.reduce((sum, c) => sum + (PLAN_PRICES[c.plan] ?? 0), 0);

  const handleCreate = async () => {
    setFormError(null);
    const parsed = createCompanySchema.safeParse({ name, admin_email: adminEmail, plan });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check company fields.');
      return;
    }
    setCreating(true);
    try {
      const res = await createCompany(parsed.data);
      setName('');
      setAdminEmail('');
      setPlan('pro');
      await load(false);
      setCodeCard({
        title: `Company created: ${res.company.name}`,
        fullName: 'Admin',
        email: res.company.admin_email,
        code: res.admin_code,
        companyName: res.company.name,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create company.');
    } finally {
      setCreating(false);
    }
  };

  const handlePlanChange = async (company: Company, nextPlan: Plan) => {
    if (company.plan === nextPlan) return;
    setBusyId(company.id);
    try {
      await updateCompany(company.id, { plan: nextPlan });
      await load(false);
      showToast.success(
        'Plan updated',
        `${company.name} is now on ${nextPlan.toUpperCase()} ($${PLAN_PRICES[nextPlan]}/mo).`
      );
    } catch (err) {
      showToast.error('Error', err instanceof Error ? err.message : 'Could not update plan.');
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
      <View style={styles.gridRow}>
        <StatCard label="Companies" value={companies.length} hint={`${activeCompanies.length} active`} style={{ flex: 1 }} />
        <StatCard label="MRR" value={`$${revenue}`} tone="success" hint="Active plans" style={{ flex: 1 }} />
      </View>

      <AppCard>
        <View style={styles.titleRow}>
          <Building2 size={18} color={colors.saffron} />
          <Text style={[styles.heading, { color: colors.ink }]}>Add company</Text>
        </View>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Company name"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
        />
        <TextInput
          value={adminEmail}
          onChangeText={setAdminEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Admin email"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper }]}
        />
        <View style={styles.planRow}>
          {(['basic', 'pro', 'premium'] as Plan[]).map((p) => {
            const active = plan === p;
            return (
              <Pressable
                key={p}
                onPress={() => setPlan(p)}
                style={[
                  styles.planBtn,
                  {
                    backgroundColor: active ? colors.ink : colors.paper,
                    borderColor: active ? colors.ink : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: active ? colors.paper : colors.ink }}>
                  {p.toUpperCase()} ${PLAN_PRICES[p]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {formError ? <Text style={[styles.error, { color: colors.missed }]}>{formError}</Text> : null}
        <AppButton
          label="Add company"
          onPress={handleCreate}
          loading={creating}
          icon={<Plus size={16} color={colors.saffronText} />}
          style={{ marginTop: 12 }}
        />
      </AppCard>

      {loading ? (
        <AppLoader label="Loading companies..." style={{ marginTop: 28 }} />
      ) : error ? (
        <EmptyState
          icon={<Building2 size={22} color={colors.missed} />}
          title="Couldn't load companies"
          description={error}
          actionLabel="Retry"
          onAction={() => load(false)}
        />
      ) : (
        <AppCard padded={false}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.ink }]}>Companies</Text>
            <Text style={[styles.count, { color: colors.muted }]}>{companies.length} total</Text>
          </View>
          {companies.map((c, idx) => {
            const ov = overviewMap.get(c.id);
            const isPaused = c.status === 'paused';
            return (
              <View
                key={c.id}
                style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
              >
                <View style={styles.topRow}>
                  <Text style={[styles.companyName, { color: colors.ink }]}>{c.name}</Text>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: isPaused ? colors.missedSoft : colors.successSoft },
                    ]}
                  >
                    {isPaused ? (
                      <PauseCircle size={12} color={colors.missedText} />
                    ) : (
                      <CheckCircle2 size={12} color={colors.successText} />
                    )}
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '600',
                        color: isPaused ? colors.missedText : colors.successText,
                      }}
                    >
                      {isPaused ? 'Paused' : 'Active'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.meta, { color: colors.muted }]}>
                  {c.admin_email} · {ov?.employees ?? 0} staff · {ov?.done_today ?? 0} today ·{' '}
                  {formatRelativeTime(ov?.last_checkoff ?? null)}
                </Text>
                <View style={styles.planRowCompact}>
                  {(['basic', 'pro', 'premium'] as Plan[]).map((p) => {
                    const active = c.plan === p;
                    return (
                      <Pressable
                        key={p}
                        disabled={busyId === c.id}
                        onPress={() => handlePlanChange(c, p)}
                        style={[
                          styles.planChip,
                          {
                            backgroundColor: active ? colors.saffron : colors.paper,
                            borderColor: active ? colors.saffron : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: active ? colors.saffronText : colors.ink,
                          }}
                        >
                          {p.toUpperCase()} ${PLAN_PRICES[p]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable
                  disabled={busyId === c.id}
                  onPress={() => setTzCompany(c)}
                  style={[
                    styles.tzRow,
                    { backgroundColor: colors.paper, borderColor: colors.border },
                  ]}
                >
                  <Globe size={14} color={colors.saffron} />
                  <Text style={[styles.tzText, { color: colors.ink }]} numberOfLines={1}>
                    {c.timezone} · {formatClockInTz(new Date(), c.timezone)}
                  </Text>
                  <Text style={[styles.tzChange, { color: colors.lateText }]}>Change</Text>
                </Pressable>
                <View style={styles.btnRow}>
                  <AppButton
                    label={isPaused ? 'Resume' : 'Pause'}
                    variant="ghost"
                    size="sm"
                    disabled={busyId === c.id}
                    onPress={async () => {
                      setBusyId(c.id);
                      try {
                        await setCompanyStatus(c.id, isPaused ? 'active' : 'paused');
                        await load(false);
                        showToast.info(
                          isPaused ? 'Company resumed' : 'Company paused',
                          c.name
                        );
                      } catch (err) {
                        showToast.error('Error', err instanceof Error ? err.message : 'Update failed.');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    icon={
                      isPaused ? (
                        <PlayCircle size={14} color={colors.ink} />
                      ) : (
                        <PauseCircle size={14} color={colors.ink} />
                      )
                    }
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    label="New admin code"
                    variant="ghost"
                    size="sm"
                    disabled={busyId === c.id}
                    onPress={async () => {
                      const admin = adminMap.get(c.id);
                      if (!admin) {
                        showToast.error('Not found', 'Admin account not found for this company.');
                        return;
                      }
                      setBusyId(c.id);
                      try {
                        const res = await resetUserCode(admin.id);
                        setCodeCard({
                          title: `New Admin code: ${c.name}`,
                          fullName: admin.full_name || 'Admin',
                          email: admin.email || c.admin_email,
                          code: res.code,
                          companyName: c.name,
                        });
                      } catch (err) {
                        showToast.error('Error', err instanceof Error ? err.message : 'Could not reset code.');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    icon={<KeyRound size={14} color={colors.ink} />}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            );
          })}
        </AppCard>
      )}

      <TimezonePickerModal
        visible={Boolean(tzCompany)}
        title={tzCompany ? `Time zone: ${tzCompany.name}` : 'Select time zone'}
        selected={tzCompany?.timezone ?? 'America/Chicago'}
        onClose={() => setTzCompany(null)}
        onSelect={async (nextTz) => {
          if (!tzCompany || nextTz === tzCompany.timezone) return;
          const target = tzCompany;
          setBusyId(target.id);
          try {
            await updateCompany(target.id, { timezone: nextTz });
            await load(false);
            showToast.success(
              'Time zone updated',
              `${target.name} is now set to ${nextTz} (${formatTimezoneShort(nextTz)}).`
            );
          } catch (err) {
            showToast.error('Error', err instanceof Error ? err.message : 'Could not update time zone.');
          } finally {
            setBusyId(null);
          }
        }}
      />

      <CodeCardModal payload={codeCard} onClose={() => setCodeCard(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  gridRow: { flexDirection: 'row', gap: 12 },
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
  planRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  planBtn: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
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
  row: { padding: 14, gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  companyName: { fontSize: 16, fontWeight: '700', flex: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  meta: { fontSize: 12 },
  tzRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    minHeight: 40,
  },
  tzText: { flex: 1, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  tzChange: { fontSize: 12, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  planRowCompact: { flexDirection: 'row', gap: 6 },
  planChip: {
    flex: 1,
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
