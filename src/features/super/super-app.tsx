import { Activity, Building2, User } from 'lucide-react';
import { AppShell } from '@/src/components/layout/app-shell';
import { AccountPanel } from '@/src/components/account/account-panel';
import { SuperCompaniesTab } from '@/src/features/super/companies-tab';
import { SuperActivityTab } from '@/src/features/super/activity-tab';
import type { TabItem } from '@/src/components/ui/tabs';
import type { UserContext } from '@/src/types/domain';

export type SuperTab = 'companies' | 'activity' | 'account';

const TABS: TabItem<SuperTab>[] = [
  { id: 'companies', label: 'Companies', icon: <Building2 className="h-4 w-4" /> },
  { id: 'activity', label: 'Activity', icon: <Activity className="h-4 w-4" /> },
  { id: 'account', label: 'Account', icon: <User className="h-4 w-4" /> },
];

export function SuperApp({
  context,
  activeTab,
  onTabChange,
  isDark,
  onToggleTheme,
  isOnline,
  onSignOut,
}: {
  context: UserContext;
  activeTab: SuperTab;
  onTabChange: (tab: SuperTab) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  isOnline: boolean;
  onSignOut: () => void;
}) {
  return (
    <AppShell
      context={context}
      pageTitle="Platform Console"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={onTabChange}
      isDark={isDark}
      onToggleTheme={onToggleTheme}
      isOnline={isOnline}
      onSignOut={onSignOut}
    >
      {activeTab === 'companies' && <SuperCompaniesTab />}
      {activeTab === 'activity' && <SuperActivityTab />}
      {activeTab === 'account' && (
        <AccountPanel context={context} onSignOut={onSignOut} />
      )}
    </AppShell>
  );
}
