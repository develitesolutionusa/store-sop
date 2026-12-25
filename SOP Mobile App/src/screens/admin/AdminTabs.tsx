import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  Bell,
  BellOff,
  FileBarChart2,
  LayoutDashboard,
  ListChecks,
  Settings,
  Users,
} from 'lucide-react-native';
import React from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBoard } from '../../hooks/useBoard';
import { useTaskAlerts } from '../../hooks/useTaskAlerts';
import { useTheme } from '../../hooks/useTheme';
import type { UserContext } from '../../types/domain';
import { AdminMoreScreen } from './AdminMoreScreen';
import { DashboardScreen } from './DashboardScreen';
import { EmployeesScreen } from './EmployeesScreen';
import { ReportsScreen } from './ReportsScreen';
import { TasksScreen } from './TasksScreen';

const Tab = createBottomTabNavigator();

export function AdminTabs({
  context,
  onRefreshContext,
  onSignOut,
}: {
  context: UserContext;
  onRefreshContext: () => Promise<unknown>;
  onSignOut: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);
  const company = context.company!;
  const board = useBoard(company, { includeInactiveChecklists: true });
  const taskAlerts = useTaskAlerts({
    company,
    storeDate: board.storeDate,
    checklists: board.checklists,
    tasks: board.tasks,
    completions: board.completions,
  });

  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarActiveTintColor: colors.saffron,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        options={{
          title: 'Dashboard',
          headerTitle: `${company.name} · Today`,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                taskAlerts.muted ? 'Unmute task ringtone alerts' : 'Mute task ringtone alerts'
              }
              onPress={taskAlerts.toggleMuted}
              hitSlop={8}
              style={{ marginRight: 16, padding: 4 }}
            >
              {taskAlerts.muted ? (
                <BellOff color={colors.muted} size={20} />
              ) : (
                <Bell color={colors.saffron} size={20} />
              )}
            </Pressable>
          ),
          tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} />,
        }}
      >
        {({ navigation }) => (
          <DashboardScreen
            company={company}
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
            onOpenSettings={() => navigation.navigate('Settings')}
          />
        )}
      </Tab.Screen>

      <Tab.Screen
        name="Reports"
        options={{
          title: 'Reports',
          tabBarIcon: ({ color, size }) => <FileBarChart2 color={color} size={size} />,
        }}
      >
        {() => (
          <ReportsScreen company={company} todayStoreDate={board.storeDate} now={board.now} />
        )}
      </Tab.Screen>

      <Tab.Screen
        name="Staff"
        options={{
          title: 'Staff',
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
        }}
      >
        {() => <EmployeesScreen company={company} />}
      </Tab.Screen>

      <Tab.Screen
        name="Tasks"
        options={{
          title: 'Tasks',
          tabBarIcon: ({ color, size }) => <ListChecks color={color} size={size} />,
        }}
      >
        {() => (
          <TasksScreen
            company={company}
            storeDate={board.storeDate}
            checklists={board.checklists}
            tasks={board.tasks}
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
        name="Settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
        }}
      >
        {() => (
          <AdminMoreScreen
            context={context}
            company={company}
            onCompanyUpdated={async () => {
              await onRefreshContext();
              await board.reloadSilent();
            }}
            onSignOut={onSignOut}
          />
        )}
      </Tab.Screen>
    </Tab.Navigator>
  );
}
