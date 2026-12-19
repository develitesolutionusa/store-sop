import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { CheckSquare, History, User } from 'lucide-react-native';
import React from 'react';
import { AccountView } from '../../components/AccountView';
import { useBoard } from '../../hooks/useBoard';
import { useTheme } from '../../hooks/useTheme';
import { storeNow } from '../../lib/time';
import type { UserContext } from '../../types/domain';
import { MyWorkScreen } from './MyWorkScreen';
import { TodayScreen } from './TodayScreen';

const Tab = createBottomTabNavigator();

export function EmployeeTabs({
  context,
  onSignOut,
}: {
  context: UserContext;
  onSignOut: () => void;
}) {
  const { colors } = useTheme();
  const company = context.company!;
  const board = useBoard(company);
  const dateLabel = storeNow(company, board.now).dateLabel;

  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: colors.saffron,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="Today"
        options={{
          title: 'Today',
          headerTitle: `${company.name} · ${dateLabel}`,
          tabBarIcon: ({ color, size }) => <CheckSquare color={color} size={size} />,
        }}
      >
        {() => (
          <TodayScreen
            company={company}
            userId={context.user_id}
            storeDate={board.storeDate}
            now={board.now}
            checklists={board.checklists}
            tasks={board.tasks}
            completions={board.completions}
            loading={board.loading}
            refreshing={board.refreshing}
            error={board.error}
            onRetry={board.reload}
            onRefreshPull={board.reloadPull}
            onChanged={board.reloadSilent}
          />
        )}
      </Tab.Screen>

      <Tab.Screen
        name="MyWork"
        options={{
          title: 'My work',
          tabBarIcon: ({ color, size }) => <History color={color} size={size} />,
        }}
      >
        {() => <MyWorkScreen userId={context.user_id} company={company} />}
      </Tab.Screen>

      <Tab.Screen
        name="Account"
        options={{
          title: 'Account',
          tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
        }}
      >
        {() => <AccountView context={context} onSignOut={onSignOut} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}
