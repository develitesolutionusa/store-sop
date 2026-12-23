import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppLoader } from '@/src/components/ui/loader';
import {
  Building2,
  CheckCircle2,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plus,
} from 'lucide-react';
import {
  createCompany,
  fetchAllAdminProfiles,
  fetchAllCompanies,
  fetchPlatformOverview,
  setCompanyStatus,
  updateCompany,
} from '@/src/api/companies';
import { resetUserCode } from '@/src/api/employees';
import { createCompanySchema } from '@/src/lib/schemas';
import { formatClockInTz, formatRelativeTime, formatTimezoneShort } from '@/src/lib/time';
import { StatCard } from '@/src/components/ui/stat-card';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import { CodeCardModal } from '@/src/components/ui/code-card-modal';
import { TimezoneSelect } from '@/src/components/ui/timezone-bar';
import { useToast } from '@/src/components/ui/toast';
import type {
  CodeCardPayload,
  Company,
  Plan,
  PlatformOverviewRow,
  Profile,
} from '@/src/types/domain';

export const PLAN_PRICES: Record<Plan, number> = {
  basic: 29,
  pro: 59,
  premium: 99,
};

export function SuperCompaniesTab() {
  const { pushToast } = useToast();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [overview, setOverview] = useState<PlatformOverviewRow[]>([]);
  const [adminProfiles, setAdminProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add company form
  const [name, setName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [plan, setPlan] = useState<Plan>('pro');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [busyCompanyId, setBusyCompanyId] = useState<string | null>(null);
  const [codeCard, setCodeCard] = useState<CodeCardPayload | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [compList, ovList, admins] = await Promise.all([
        fetchAllCompanies(),
        fetchPlatformOverview(),
        fetchAllAdminProfiles(),
      ]);
      setCompanies(compList);
      setOverview(ovList);
      setAdminProfiles(admins);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load companies.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const overviewById = useMemo(() => {
    const map = new Map<string, PlatformOverviewRow>();
    for (const row of overview) map.set(row.company_id, row);
    return map;
  }, [overview]);

  const adminByCompanyId = useMemo(() => {
    const map = new Map<string, Profile>();
    for (const p of adminProfiles) {
      if (p.company_id) map.set(p.company_id, p);
    }
    return map;
  }, [adminProfiles]);

  const stats = useMemo(() => {
    const total = companies.length;
    const active = companies.filter((c) => c.status === 'active');
    const revenue = active.reduce((sum, c) => sum + (PLAN_PRICES[c.plan] ?? 0), 0);
    const checkoffsToday = overview.reduce((sum, row) => sum + (row.done_today ?? 0), 0);
    return {
      total,
      activeCount: active.length,
      revenue,
      checkoffsToday,
    };
  }, [companies, overview]);

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = createCompanySchema.safeParse({
      name,
      admin_email: adminEmail,
      plan,
    });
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
      await load();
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
    setBusyCompanyId(company.id);
    try {
      await updateCompany(company.id, { plan: nextPlan });
      await load();
      pushToast({
        tone: 'success',
        message: `${company.name} moved to ${nextPlan.toUpperCase()} ($${PLAN_PRICES[nextPlan]}/mo).`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not change plan.',
      });
    } finally {
      setBusyCompanyId(null);
    }
  };

  const handleTimezoneChange = async (company: Company, nextTimezone: string) => {
    if (nextTimezone === company.timezone) return;
    setBusyCompanyId(company.id);
    try {
      await updateCompany(company.id, { timezone: nextTimezone });
      await load();
      pushToast({
        tone: 'success',
        message: `${company.name} time zone set to ${nextTimezone} (${formatTimezoneShort(nextTimezone)}).`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not change time zone.',
      });
    } finally {
      setBusyCompanyId(null);
    }
  };

  const handleToggleStatus = async (company: Company) => {
    const nextStatus = company.status === 'active' ? 'paused' : 'active';
    setBusyCompanyId(company.id);
    try {
      await setCompanyStatus(company.id, nextStatus);
      await load();
      pushToast({
        tone: 'info',
        message:
          nextStatus === 'paused'
            ? `${company.name} paused. Staff and admin are now locked out.`
            : `${company.name} resumed.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not update company status.',
      });
    } finally {
      setBusyCompanyId(null);
    }
  };

  const handleResetAdminCode = async (company: Company) => {
    const adminProfile = adminByCompanyId.get(company.id);
    if (!adminProfile) {
      pushToast({
        tone: 'error',
        message: `Admin account for ${company.name} was not found.`,
      });
      return;
    }

    setBusyCompanyId(company.id);
    try {
      const res = await resetUserCode(adminProfile.id);
      setCodeCard({
        title: `New Admin code for ${company.name}`,
        fullName: adminProfile.full_name || 'Admin',
        email: adminProfile.email || company.admin_email,
        code: res.code,
        companyName: company.name,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not issue new admin code.',
      });
    } finally {
      setBusyCompanyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Companies" value={stats.total} hint="Total accounts" />
        <StatCard
          label="Active"
          value={stats.activeCount}
          tone="success"
          hint={`${stats.total - stats.activeCount} paused`}
        />
        <StatCard
          label="Monthly revenue"
          value={`$${stats.revenue}`}
          hint="Active subscriptions"
        />
        <StatCard
          label="Check-offs today"
          value={stats.checkoffsToday}
          hint="Across all stores"
        />
      </div>

      <Card padding="lg">
        <div className="flex items-center gap-2.5">
          <Building2 className="h-5 w-5 text-[#E8A317]" />
          <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
            Add company
          </h2>
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Creates the store, seeds Opening &amp; Closing checklists, and generates a one-time Admin code.
        </p>

        <form
          onSubmit={handleCreateCompany}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_160px_auto] lg:items-end"
          noValidate
        >
          <div>
            <label
              htmlFor="new-company-name"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Company name
            </label>
            <input
              id="new-company-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Demo Restaurant"
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3.5 text-sm text-[var(--text-ink)]"
            />
          </div>

          <div>
            <label
              htmlFor="new-company-email"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Admin email
            </label>
            <input
              id="new-company-email"
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="owner@restaurant.com"
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3.5 text-sm text-[var(--text-ink)]"
            />
          </div>

          <div>
            <label
              htmlFor="new-company-plan"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Plan
            </label>
            <select
              id="new-company-plan"
              value={plan}
              onChange={(e) => setPlan(e.target.value as Plan)}
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
            >
              <option value="basic">Basic ($29/mo)</option>
              <option value="pro">Pro ($59/mo)</option>
              <option value="premium">Premium ($99/mo)</option>
            </select>
          </div>

          <Button type="submit" loading={creating}>
            <Plus className="h-4 w-4" />
            Add company
          </Button>
        </form>

        {formError && (
          <p role="alert" className="mt-3 text-sm font-medium text-[#C0392B]">
            {formError}
          </p>
        )}
      </Card>

      {loading ? (
        <div className="card-surface flex h-64 items-center justify-center">
          <AppLoader label="Loading companies..." />
        </div>
      ) : error ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="Couldn't load companies"
          description={error}
          action={<Button onClick={load}>Retry</Button>}
        />
      ) : companies.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="No companies yet"
          description="Add your first restaurant or store above to issue an Admin code."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="border-b border-[var(--border-line)] px-4 sm:px-5 py-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
              Companies
            </h2>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {companies.length} total
            </span>
          </div>

          <ul className="divide-y divide-[var(--border-line)]">
            {companies.map((company) => {
              const ov = overviewById.get(company.id);
              const isBusy = busyCompanyId === company.id;
              const isPaused = company.status === 'paused';

              return (
                <li
                  key={company.id}
                  className={`p-4 sm:p-5 transition-opacity ${
                    isPaused ? 'bg-[var(--bg-secondary)]/55' : ''
                  }`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-display text-lg font-semibold text-[var(--text-ink)]">
                          {company.name}
                        </h3>

                        {isPaused ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#C0392B]/12 px-2.5 py-0.5 text-xs font-medium text-[#A32D21] dark:text-[#F68478]">
                            <PauseCircle className="h-3.5 w-3.5" />
                            Paused
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F8F5B]/12 px-2.5 py-0.5 text-xs font-medium text-[#247348] dark:text-[#66DBA0]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Active
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[var(--text-muted)] break-all">
                        Admin: <span className="text-[var(--text-ink)]">{company.admin_email}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">{ov?.employees ?? 0} employees</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">{ov?.done_today ?? 0} done today</span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          Last check-off:{' '}
                          <strong className="font-medium text-[var(--text-ink)]">
                            {formatRelativeTime(ov?.last_checkoff ?? null)}
                          </strong>
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          Store time:{' '}
                          <strong className="font-medium text-[var(--text-ink)] tabular-nums">
                            {formatClockInTz(new Date(), company.timezone)}
                          </strong>
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <TimezoneSelect
                        compact
                        ariaLabel={`Time zone for ${company.name}`}
                        value={company.timezone}
                        disabled={isBusy}
                        onChange={(tz) => handleTimezoneChange(company, tz)}
                        className="max-w-[230px]"
                      />

                      <select
                        aria-label={`Plan for ${company.name}`}
                        value={company.plan}
                        disabled={isBusy}
                        onChange={(e) => handlePlanChange(company, e.target.value as Plan)}
                        className="min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
                      >
                        <option value="basic">Basic · $29</option>
                        <option value="pro">Pro · $59</option>
                        <option value="premium">Premium · $99</option>
                      </select>

                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleToggleStatus(company)}
                      >
                        {isPaused ? (
                          <>
                            <PlayCircle className="h-4 w-4" />
                            Resume
                          </>
                        ) : (
                          <>
                            <PauseCircle className="h-4 w-4" />
                            Pause
                          </>
                        )}
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleResetAdminCode(company)}
                      >
                        <KeyRound className="h-4 w-4" />
                        New admin code
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <CodeCardModal payload={codeCard} onClose={() => setCodeCard(null)} />
    </div>
  );
}
