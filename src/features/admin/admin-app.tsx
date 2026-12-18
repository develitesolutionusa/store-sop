import {
  FileBarChart2,
  LayoutDashboard,
  ListChecks,
  ScrollText,
  Settings,
  User,
  Users,
} from 'lucide-react';
import { AppShell } from '@/src/components/layout/app-shell';
import { AccountPanel } from '@/src/components/account/account-panel';
import { AdminDashboardTab } from '@/src/features/admin/dashboard-tab';
import { AdminReportsTab } from '@/src/features/admin/reports-tab';
import { AdminEmployeesTab } from '@/src/features/admin/employees-tab';
import { AdminTasksTab } from '@/src/features/admin/tasks-tab';
import { AdminSettingsTab } from '@/src/features/admin/settings-tab';
import { AdminAuditTab } from '@/src/features/admin/audit-tab';
import { useBoard } from '@/src/hooks/useBoard';
import type { TabItem } from '@/src/components/ui/tabs';
import type { UserContext } from '@/src/types/domain';

export type AdminTab =
  | 'dashboard'
  | 'reports'
  | 'employees'
  | 'tasks'
  | 'settings'
  | 'audit'
  | 'account';

const TABS: TabItem<AdminTab>[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'reports', label: 'Reports', icon: <FileBarChart2 className="h-4 w-4" /> },
  { id: 'employees', label: 'Employees', icon: <Users className="h-4 w-4" /> },
  { id: 'tasks', label: 'Tasks', icon: <ListChecks className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  { id: 'audit', label: 'Audit', icon: <ScrollText className="h-4 w-4" /> },
  { id: 'account', label: 'Account', icon: <User className="h-4 w-4" /> },
];

export function AdminApp({
  context,
  activeTab,
  onTabChange,
  onRefreshContext,
  isDark,
  onToggleTheme,
  isOnline,
  onSignOut,
}: {
  context: UserContext;
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  onRefreshContext: () => Promise<unknown>;
  isDark: boolean;
  onToggleTheme: () => void;
  isOnline: boolean;
  onSignOut: () => void;
}) {
  const company = context.company!;
  const board = useBoard(company, { includeInactiveChecklists: true });

  return (
    <AppShell
      context={context}
      pageTitle="Manager Console"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={onTabChange}
      isDark={isDark}
      onToggleTheme={onToggleTheme}
      isOnline={isOnline}
      realtimeStatus={board.realtimeStatus}
      onSignOut={onSignOut}
    >
      {activeTab === 'dashboard' && (
        <AdminDashboardTab
          company={company}
          storeDate={board.storeDate}
          now={board.now}
          checklists={board.checklists}
          tasks={board.tasks}
          completions={board.completions}
          loading={board.loading}
          error={board.error}
          onRetry={board.reload}
          onChanged={board.reloadSilent}
        />
      )}

      {activeTab === 'reports' && (
        <AdminReportsTab
          company={company}
          todayStoreDate={board.storeDate}
          now={board.now}
        />
      )}

      {activeTab === 'employees' && <AdminEmployeesTab company={company} />}

      {activeTab === 'tasks' && (
        <AdminTasksTab
          company={company}
          storeDate={board.storeDate}
          checklists={board.checklists}
          tasks={board.tasks}
          loading={board.loading}
          error={board.error}
          onRetry={board.reload}
          onChanged={board.reloadSilent}
        />
      )}

      {activeTab === 'settings' && (
        <AdminSettingsTab
          company={company}
          onCompanyUpdated={async () => {
            await onRefreshContext();
            await board.reloadSilent();
          }}
        />
      )}

      {activeTab === 'audit' && <AdminAuditTab company={company} />}

      {activeTab === 'account' && (
        <AccountPanel context={context} onSignOut={onSignOut} />
      )}
    </AppShell>
  );
}
