import { CheckSquare, History, User } from 'lucide-react';
import { AppShell } from '@/src/components/layout/app-shell';
import { AccountPanel } from '@/src/components/account/account-panel';
import { EmployeeTodayTab } from '@/src/features/employee/today-tab';
import { MyWorkTab } from '@/src/features/employee/my-work-tab';
import { useBoard } from '@/src/hooks/useBoard';
import type { TabItem } from '@/src/components/ui/tabs';
import type { UserContext } from '@/src/types/domain';

export type EmployeeTab = 'today' | 'work' | 'account';

const TABS: TabItem<EmployeeTab>[] = [
  { id: 'today', label: 'Today', icon: <CheckSquare className="h-4 w-4" /> },
  { id: 'work', label: 'My work', icon: <History className="h-4 w-4" /> },
  { id: 'account', label: 'Account', icon: <User className="h-4 w-4" /> },
];

export function EmployeeApp({
  context,
  activeTab,
  onTabChange,
  isDark,
  onToggleTheme,
  isOnline,
  onSignOut,
}: {
  context: UserContext;
  activeTab: EmployeeTab;
  onTabChange: (tab: EmployeeTab) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  isOnline: boolean;
  onSignOut: () => void;
}) {
  const company = context.company!;
  const board = useBoard(company);

  return (
    <AppShell
      context={context}
      pageTitle="Daily Checklists"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={onTabChange}
      isDark={isDark}
      onToggleTheme={onToggleTheme}
      isOnline={isOnline}
      realtimeStatus={board.realtimeStatus}
      onSignOut={onSignOut}
    >
      {activeTab === 'today' && (
        <EmployeeTodayTab
          company={company}
          userId={context.user_id}
          storeDate={board.storeDate}
          now={board.now}
          checklists={board.checklists}
          tasks={board.tasks}
          completions={board.completions}
          loading={board.loading}
          error={board.error}
          isOnline={isOnline}
          onRetry={board.reload}
          onChanged={board.reloadSilent}
        />
      )}

      {activeTab === 'work' && <MyWorkTab userId={context.user_id} company={company} />}

      {activeTab === 'account' && (
        <AccountPanel context={context} onSignOut={onSignOut} />
      )}
    </AppShell>
  );
}
