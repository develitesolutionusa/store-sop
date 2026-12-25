import { useState } from 'react';
import { CheckSquare, History, User } from 'lucide-react';
import { AppShell } from '@/src/components/layout/app-shell';
import { AccountPanel } from '@/src/components/account/account-panel';
import { EmployeeTodayTab } from '@/src/features/employee/today-tab';
import { MyWorkTab } from '@/src/features/employee/my-work-tab';
import { useBoard } from '@/src/hooks/useBoard';
import { useTaskAlerts } from '@/src/hooks/useTaskAlerts';
import { isValidTimezone } from '@/src/lib/time';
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
  const taskAlerts = useTaskAlerts({
    company,
    storeDate: board.storeDate,
    checklists: board.checklists,
    tasks: board.tasks,
    completions: board.completions,
  });
  const storageKey = `store-sop-emp-tz-${context.user_id}`;

  const [displayTimezone, setDisplayTimezone] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved && isValidTimezone(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return company.timezone;
  });

  const handleDisplayTimezoneChange = (nextTimezone: string) => {
    if (!isValidTimezone(nextTimezone)) return;
    setDisplayTimezone(nextTimezone);
    try {
      window.localStorage.setItem(storageKey, nextTimezone);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <AppShell
      context={context}
      pageTitle="Daily Checklists"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={onTabChange}
      isOnline={isOnline}
      realtimeStatus={board.realtimeStatus}
      displayTimezone={displayTimezone}
      taskAlerts={taskAlerts}
      onSignOut={onSignOut}
    >
      {activeTab === 'today' && (
        <EmployeeTodayTab
          company={company}
          userId={context.user_id}
          storeDate={board.storeDate}
          now={board.now}
          displayTimezone={displayTimezone}
          checklists={board.checklists}
          tasks={board.tasks}
          completions={board.completions}
          loading={board.loading}
          error={board.error}
          isOnline={isOnline}
          onRetry={board.reload}
          onChanged={board.reloadSilent}
          onOpenAccount={() => onTabChange('account')}
        />
      )}

      {activeTab === 'work' && (
        <MyWorkTab
          userId={context.user_id}
          company={company}
          displayTimezone={displayTimezone}
        />
      )}

      {activeTab === 'account' && (
        <AccountPanel
          context={context}
          isDark={isDark}
          onToggleTheme={onToggleTheme}
          displayTimezone={displayTimezone}
          onDisplayTimezoneChange={handleDisplayTimezoneChange}
          onSignOut={onSignOut}
        />
      )}
    </AppShell>
  );
}
