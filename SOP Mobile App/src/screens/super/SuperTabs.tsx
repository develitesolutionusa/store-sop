import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Activity, Building2, User } from 'lucide-react-native';
import React from 'react';
import { AccountView } from '../../components/AccountView';
import { useTheme } from '../../hooks/useTheme';
import type { UserContext } from '../../types/domain';
import { ActivityScreen } from './ActivityScreen';
import { CompaniesScreen } from './CompaniesScreen';

const Tab = createBottomTabNavigator();

export function SuperTabs({
  context,
  onSignOut,
}: {
  context: UserContext;
  onSignOut: () => void;
}) {
  const { colors } = useTheme();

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
        component={ActivityScreen}
        options={{
          title: 'Activity',
          tabBarIcon: ({ color, size }) => <Activity color={color} size={size} />,
        }}
      />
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
