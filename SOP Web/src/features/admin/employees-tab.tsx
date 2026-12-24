import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  KeyRound,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import {
  createEmployee,
  deleteEmployee,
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

type StatusFilter = 'active' | 'inactive' | 'all';

function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, onClose]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1B1F]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emp-confirm-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-[16px] border border-[var(--border-line)] bg-[var(--bg-card)] p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3
            id="emp-confirm-title"
            className="font-display text-lg font-semibold text-[var(--text-ink)]"
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm text-[var(--text-muted)] leading-relaxed">{description}</p>
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            size="sm"
            loading={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function EmployeeRow({
  employee,
  companyName,
  onSaved,
  onShowCode,
  onRequestDeactivate,
  onRequestDelete,
}: {
  employee: Profile;
  companyName: string;
  onSaved: () => Promise<void>;
  onShowCode: (payload: CodeCardPayload) => void;
  onRequestDeactivate: (employee: Profile) => void;
  onRequestDelete: (employee: Profile) => void;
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
      pushToast({ tone: 'success', message: `Issued new code for ${employee.full_name}.` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not issue a new code.',
      });
    } finally {
      setResetting(false);
    }
  };

  const handleReactivate = async () => {
    setToggling(true);
    try {
      await setEmployeeActive({
        user_id: employee.id,
        is_active: true,
      });
      await onSaved();
      pushToast({
        tone: 'success',
        message: `${employee.full_name} reactivated.`,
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
        employee.is_active ? '' : 'opacity-70 bg-[var(--bg-secondary)]/50'
      }`}
    >
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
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

        <div className="flex flex-wrap items-center gap-2 shrink-0 xl:pt-5">
          <Button
            variant={dirty ? 'primary' : 'ghost'}
            size="sm"
            disabled={!dirty}
            loading={saving}
            onClick={handleSave}
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </Button>
          {dirty && (
            <Button
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => {
                setFullName(employee.full_name);
                setEmail(employee.email);
              }}
              aria-label="Revert changes"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Revert
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            loading={resetting}
            onClick={handleResetCode}
          >
            <KeyRound className="h-3.5 w-3.5" />
            New code
          </Button>
          {employee.is_active ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onRequestDeactivate(employee)}
            >
              <UserX className="h-3.5 w-3.5" />
              Deactivate
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              loading={toggling}
              onClick={handleReactivate}
            >
              <UserCheck className="h-3.5 w-3.5" />
              Reactivate
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRequestDelete(employee)}
            aria-label={`Delete ${employee.full_name}`}
            className="text-[#C0392B] hover:text-[#9F2B1F]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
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

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('active');

  const [codeCard, setCodeCard] = useState<CodeCardPayload | null>(null);
  const [pendingDeactivate, setPendingDeactivate] = useState<Profile | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Profile | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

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

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    const parsed = employeeSchema.safeParse({
      full_name: newName,
      email: newEmail,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Check the name and email.';
      setAddError(msg);
      pushToast({ tone: 'error', message: msg });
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
      pushToast({ tone: 'success', message: `Added ${parsed.data.full_name}.` });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not add employee. Check if the email is already used.';
      setAddError(msg);
      pushToast({ tone: 'error', message: msg });
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!pendingDeactivate) return;
    setConfirmBusy(true);
    try {
      await setEmployeeActive({
        user_id: pendingDeactivate.id,
        is_active: false,
      });
      const name = pendingDeactivate.full_name;
      setPendingDeactivate(null);
      await load();
      pushToast({ tone: 'info', message: `${name} deactivated.` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not deactivate employee.',
      });
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setConfirmBusy(true);
    try {
      await deleteEmployee(pendingDelete.id);
      const name = pendingDelete.full_name;
      setPendingDelete(null);
      await load();
      pushToast({ tone: 'success', message: `Deleted ${name}.` });
    } catch (err) {
      setPendingDelete(null);
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not delete employee.',
      });
    } finally {
      setConfirmBusy(false);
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

      {employees.length > 0 && (
        <Card padding="md">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employees by name or email..."
                className="w-full min-h-[42px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] pl-9 pr-9 text-sm text-[var(--text-ink)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(
                [
                  { key: 'active', label: `Active (${activeCount})` },
                  { key: 'inactive', label: `Inactive (${inactiveCount})` },
                  { key: 'all', label: `All (${employees.length})` },
                ] as Array<{ key: StatusFilter; label: string }>
              ).map((opt) => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFilter(opt.key)}
                    className={`min-h-[38px] rounded-[10px] border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#E8A317] bg-[#E8A317] text-[#10303A]'
                        : 'border-[var(--border-line)] bg-[var(--bg-secondary)] text-[var(--text-ink)] hover:bg-[var(--bg-card)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>
      )}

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
      ) : filteredEmployees.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No matching employees"
          description="Try clearing the search or switching the status filter."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="border-b border-[var(--border-line)] px-4 sm:px-5 py-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
              Staff directory
            </h2>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {filteredEmployees.length} shown · {activeCount} active · {employees.length} total
            </span>
          </div>
          <ul className="divide-y divide-[var(--border-line)]">
            {filteredEmployees.map((emp) => (
              <EmployeeRow
                key={emp.id}
                employee={emp}
                companyName={company.name}
                onSaved={load}
                onShowCode={setCodeCard}
                onRequestDeactivate={setPendingDeactivate}
                onRequestDelete={setPendingDelete}
              />
            ))}
          </ul>
        </Card>
      )}

      <CodeCardModal payload={codeCard} onClose={() => setCodeCard(null)} />

      <ConfirmActionModal
        open={Boolean(pendingDeactivate)}
        title="Deactivate employee?"
        description={
          pendingDeactivate
            ? `${pendingDeactivate.full_name} will immediately lose access to Store SOP. You can reactivate them anytime, and all past reports remain intact.`
            : ''
        }
        confirmLabel="Deactivate"
        busy={confirmBusy}
        onConfirm={handleConfirmDeactivate}
        onClose={() => {
          if (!confirmBusy) setPendingDeactivate(null);
        }}
      />

      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title="Delete employee permanently?"
        description={
          pendingDelete
            ? `Permanently delete ${pendingDelete.full_name} (${pendingDelete.email})? If they have completion history or server deletion is disabled, deactivate them instead to preserve reports.`
            : ''
        }
        confirmLabel="Delete"
        danger
        busy={confirmBusy}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!confirmBusy) setPendingDelete(null);
        }}
      />
    </div>
  );
}
