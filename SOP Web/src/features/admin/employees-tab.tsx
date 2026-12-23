import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import {
  createEmployee,
  fetchCompanyEmployees,
  resetUserCode,
  setEmployeeActive,
  updateEmployee,
} from '@/src/api/employees';
import { employeeSchema } from '@/src/lib/schemas';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/empty-state';
import { CodeCardModal } from '@/src/components/ui/code-card-modal';
import { useToast } from '@/src/components/ui/toast';
import type { CodeCardPayload, Company, Profile } from '@/src/types/domain';

function EmployeeRow({
  employee,
  companyName,
  onSaved,
  onShowCode,
}: {
  employee: Profile;
  companyName: string;
  onSaved: () => Promise<void>;
  onShowCode: (payload: CodeCardPayload) => void;
}) {
  const { pushToast } = useToast();
  const [fullName, setFullName] = useState(employee.full_name);
  const [email, setEmail] = useState(employee.email);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    setFullName(employee.full_name);
    setEmail(employee.email);
  }, [employee.full_name, employee.email]);

  const dirty =
    fullName.trim() !== employee.full_name || email.trim() !== employee.email;

  const handleSave = async () => {
    const parsed = employeeSchema.safeParse({ full_name: fullName, email });
    if (!parsed.success) {
      pushToast({
        tone: 'error',
        message: parsed.error.issues[0]?.message || 'Check employee details.',
      });
      return;
    }

    setSaving(true);
    try {
      await updateEmployee({
        user_id: employee.id,
        full_name: parsed.data.full_name,
        email: parsed.data.email,
      });
      await onSaved();
      pushToast({ tone: 'success', message: `Saved ${parsed.data.full_name}.` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not save employee.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetCode = async () => {
    setResetting(true);
    try {
      const res = await resetUserCode(employee.id);
      onShowCode({
        title: `New sign-in code for ${employee.full_name}`,
        fullName: employee.full_name,
        email: employee.email,
        code: res.code,
        companyName,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not issue a new code.',
      });
    } finally {
      setResetting(false);
    }
  };

  const handleToggleActive = async () => {
    setToggling(true);
    try {
      await setEmployeeActive({
        user_id: employee.id,
        is_active: !employee.is_active,
      });
      await onSaved();
      pushToast({
        tone: 'info',
        message: employee.is_active
          ? `${employee.full_name} deactivated.`
          : `${employee.full_name} reactivated.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not update status.',
      });
    } finally {
      setToggling(false);
    }
  };

  return (
    <li
      className={`p-4 sm:p-5 transition-opacity ${
        employee.is_active ? '' : 'opacity-60 bg-[var(--bg-secondary)]/60'
      }`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`emp-name-${employee.id}`}
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Full name {!employee.is_active && '(Inactive)'}
            </label>
            <input
              id={`emp-name-${employee.id}`}
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
            />
          </div>
          <div>
            <label
              htmlFor={`emp-email-${employee.id}`}
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Email
            </label>
            <input
              id={`emp-email-${employee.id}`}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 lg:pt-5">
          <Button
            variant={dirty ? 'primary' : 'ghost'}
            size="sm"
            disabled={!dirty}
            loading={saving}
            onClick={handleSave}
          >
            Save
          </Button>
          <Button
            variant="ghost"
            size="sm"
            loading={resetting}
            onClick={handleResetCode}
          >
            <KeyRound className="h-3.5 w-3.5" />
            New code
          </Button>
          <Button
            variant="ghost"
            size="sm"
            loading={toggling}
            onClick={handleToggleActive}
          >
            {employee.is_active ? (
              <>
                <UserX className="h-3.5 w-3.5" />
                Deactivate
              </>
            ) : (
              <>
                <UserCheck className="h-3.5 w-3.5" />
                Reactivate
              </>
            )}
          </Button>
        </div>
      </div>
    </li>
  );
}

export function AdminEmployeesTab({ company }: { company: Company }) {
  const { pushToast } = useToast();
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [codeCard, setCodeCard] = useState<CodeCardPayload | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await fetchCompanyEmployees(company.id);
      setEmployees(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load employees.');
    } finally {
      setLoading(false);
    }
  }, [company.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    const parsed = employeeSchema.safeParse({
      full_name: newName,
      email: newEmail,
    });
    if (!parsed.success) {
      setAddError(parsed.error.issues[0]?.message || 'Check the name and email.');
      return;
    }

    setAdding(true);
    try {
      const res = await createEmployee(parsed.data);
      setNewName('');
      setNewEmail('');
      await load();
      setCodeCard({
        title: `Employee created: ${parsed.data.full_name}`,
        fullName: parsed.data.full_name,
        email: parsed.data.email,
        code: res.code,
        companyName: company.name,
      });
    } catch (err) {
      setAddError(
        err instanceof Error
          ? err.message
          : 'Could not add employee. Check if the email is already used.'
      );
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex items-center gap-2.5">
          <UserPlus className="h-5 w-5 text-[#E8A317]" />
          <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
            Add employee
          </h2>
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          A 6-digit sign-in code is generated automatically. Hand it to them directly.
        </p>

        <form
          onSubmit={handleAdd}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end"
          noValidate
        >
          <div>
            <label
              htmlFor="new-emp-name"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Full name
            </label>
            <input
              id="new-emp-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Ali Khan"
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3.5 text-sm text-[var(--text-ink)]"
            />
          </div>

          <div>
            <label
              htmlFor="new-emp-email"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Email
            </label>
            <input
              id="new-emp-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="ali@store.com"
              className="mt-1 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3.5 text-sm text-[var(--text-ink)]"
            />
          </div>

          <Button type="submit" loading={adding} className="sm:col-span-2 lg:col-span-1 w-full lg:w-auto">
            <UserPlus className="h-4 w-4" />
            Add employee
          </Button>
        </form>

        {addError && (
          <p role="alert" className="mt-3 text-sm font-medium text-[#C0392B]">
            {addError}
          </p>
        )}
      </Card>

      {loading ? (
        <div className="card-surface flex h-48 items-center justify-center">
          <AppLoader label="Loading staff directory..." />
        </div>
      ) : error ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="Couldn't load staff"
          description={error}
          action={<Button onClick={load}>Retry</Button>}
        />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No employees added yet"
          description="Use the form above to add your first team member and get their sign-in code."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="border-b border-[var(--border-line)] px-4 sm:px-5 py-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
              Staff directory
            </h2>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {employees.filter((e) => e.is_active).length} active · {employees.length} total
            </span>
          </div>
          <ul className="divide-y divide-[var(--border-line)]">
            {employees.map((emp) => (
              <EmployeeRow
                key={emp.id}
                employee={emp}
                companyName={company.name}
                onSaved={load}
                onShowCode={setCodeCard}
              />
            ))}
          </ul>
        </Card>
      )}

      <CodeCardModal payload={codeCard} onClose={() => setCodeCard(null)} />
    </div>
  );
}
