import AsyncStorage from '@react-native-async-storage/async-storage';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Activity, Building2, User } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountView } from '../../components/AccountView';
import { useTheme } from '../../hooks/useTheme';
import { detectDeviceTimezone, isValidTimezone } from '../../lib/time';
import type { UserContext } from '../../types/domain';
import { ActivityScreen } from './ActivityScreen';
import { CompaniesScreen } from './CompaniesScreen';

const Tab = createBottomTabNavigator();
const SUPER_TZ_KEY = 'store-sop-super-tz';

export function SuperTabs({
  context,
  onSignOut,
}: {
  context: UserContext;
  onSignOut: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);
  const [displayTimezone, setDisplayTimezone] = useState<string>(() => detectDeviceTimezone());

  useEffect(() => {
    AsyncStorage.getItem(SUPER_TZ_KEY)
      .then((saved) => {
        if (saved && isValidTimezone(saved)) setDisplayTimezone(saved);
      })
      .catch(() => {});
  }, []);

  const handleDisplayTimezoneChange = (nextTz: string) => {
    if (!isValidTimezone(nextTz)) return;
    setDisplayTimezone(nextTz);
    AsyncStorage.setItem(SUPER_TZ_KEY, nextTz).catch(() => {});
  };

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
        name="Companies"
        component={CompaniesScreen}
        options={{
          title: 'Companies',
          headerTitle: 'Platform Console',
          tabBarIcon: ({ color, size }) => <Building2 color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Activity"
        options={{
          title: 'Activity',
          tabBarIcon: ({ color, size }) => <Activity color={color} size={size} />,
        }}
      >
        {() => (
          <ActivityScreen
            displayTimezone={displayTimezone}
            onDisplayTimezoneChange={handleDisplayTimezoneChange}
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
