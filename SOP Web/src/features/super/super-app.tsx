import { useState } from 'react';
import { Activity, Building2, User } from 'lucide-react';
import { AppShell } from '@/src/components/layout/app-shell';
import { AccountPanel } from '@/src/components/account/account-panel';
import { SuperCompaniesTab } from '@/src/features/super/companies-tab';
import { SuperActivityTab } from '@/src/features/super/activity-tab';
import { detectDeviceTimezone, isValidTimezone } from '@/src/lib/time';
import type { TabItem } from '@/src/components/ui/tabs';
import type { UserContext } from '@/src/types/domain';

export type SuperTab = 'companies' | 'activity' | 'account';
const SUPER_TZ_KEY = 'store-sop-super-tz';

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
  const [displayTimezone, setDisplayTimezone] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(SUPER_TZ_KEY);
      if (saved && isValidTimezone(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return detectDeviceTimezone();
  });

  const handleDisplayTimezoneChange = (nextTimezone: string) => {
    if (!isValidTimezone(nextTimezone)) return;
    setDisplayTimezone(nextTimezone);
    try {
      window.localStorage.setItem(SUPER_TZ_KEY, nextTimezone);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <AppShell
      context={context}
      pageTitle="Platform Console"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={onTabChange}
      isOnline={isOnline}
      displayTimezone={displayTimezone}
      onSignOut={onSignOut}
    >
      {activeTab === 'companies' && <SuperCompaniesTab />}
      {activeTab === 'activity' && (
        <SuperActivityTab
          displayTimezone={displayTimezone}
          onDisplayTimezoneChange={handleDisplayTimezoneChange}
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
