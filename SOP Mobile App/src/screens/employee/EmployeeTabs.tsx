import AsyncStorage from '@react-native-async-storage/async-storage';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Bell, BellOff, CheckSquare, History, User } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountView } from '../../components/AccountView';
import { useBoard } from '../../hooks/useBoard';
import { useTaskAlerts } from '../../hooks/useTaskAlerts';
import { useTheme } from '../../hooks/useTheme';
import { isValidTimezone, storeNow } from '../../lib/time';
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
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);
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
  const [displayTimezone, setDisplayTimezone] = useState(company.timezone);

  useEffect(() => {
    AsyncStorage.getItem(storageKey)
      .then((saved) => {
        if (saved && isValidTimezone(saved)) setDisplayTimezone(saved);
      })
      .catch(() => {});
  }, [storageKey]);

  const handleDisplayTimezoneChange = (nextTimezone: string) => {
    if (!isValidTimezone(nextTimezone)) return;
    setDisplayTimezone(nextTimezone);
    AsyncStorage.setItem(storageKey, nextTimezone).catch(() => {});
  };

  const dateLabel = storeNow(
    { timezone: displayTimezone, day_cutoff_hours: company.day_cutoff_hours },
    board.now
  ).dateLabel;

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
        name="Today"
        options={{
          title: 'Today',
          headerTitle: `${company.name} · ${dateLabel}`,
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
          tabBarIcon: ({ color, size }) => <CheckSquare color={color} size={size} />,
        }}
      >
        {({ navigation }) => (
          <TodayScreen
            company={company}
            userId={context.user_id}
            storeDate={board.storeDate}
            now={board.now}
            displayTimezone={displayTimezone}
            checklists={board.checklists}
            tasks={board.tasks}
            completions={board.completions}
            loading={board.loading}
            refreshing={board.refreshing}
            error={board.error}
            onRetry={board.reload}
            onRefreshPull={board.reloadPull}
            onChanged={board.reloadSilent}
            onOpenAccount={() => navigation.navigate('Account')}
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
        {() => (
          <MyWorkScreen
            userId={context.user_id}
            company={company}
            displayTimezone={displayTimezone}
          />
        )}
      </Tab.Screen>

      <Tab.Screen
        name="Account"
        options={{
          title: 'Account',
          tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
        }}
      >
        {() => (
          <AccountView
            context={context}
            displayTimezone={displayTimezone}
            onDisplayTimezoneChange={handleDisplayTimezoneChange}
            onSignOut={onSignOut}
          />
        )}
      </Tab.Screen>
    </Tab.Navigator>
  );
}
