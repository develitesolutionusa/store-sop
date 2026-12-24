import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { AlertCircle, LogOut } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppButton } from './src/components/ui/AppButton';
import { AppLoader } from './src/components/ui/AppLoader';
import { AppToastHost } from './src/components/ui/AppToast';
import { EmptyState } from './src/components/ui/EmptyState';
import { LogoMark } from './src/components/ui/LogoMark';
import { SessionProvider, useSession } from './src/hooks/useSession';
import { ThemeProvider, useTheme } from './src/hooks/useTheme';
import { useAutoOtaUpdates } from './src/hooks/useOtaUpdates';
import { LoginScreen } from './src/screens/LoginScreen';
import { AdminTabs } from './src/screens/admin/AdminTabs';
import { EmployeeTabs } from './src/screens/employee/EmployeeTabs';
import { SuperTabs } from './src/screens/super/SuperTabs';

function RootNavigator() {
  const {
    context,
    loading,
    forcedMessage,
    clearForcedMessage,
    setContext,
    refreshContext,
    logout,
  } = useSession();
  const { colors, isDark } = useTheme();

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.paper }]}>
        <LogoMark size={56} />
        <AppLoader style={{ marginTop: 18 }} label="Loading Store SOP..." />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </View>
    );
  }

  if (!context) {
    return (
      <>
        <LoginScreen
          forcedMessage={forcedMessage}
          onClearForcedMessage={clearForcedMessage}
          onSignedIn={(ctx) => setContext(ctx)}
        />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </>
    );
  }

  return (
    <NavigationContainer>
      {context.role === 'super_admin' ? (
        <SuperTabs context={context} onSignOut={() => logout()} />
      ) : context.role === 'admin' && context.company ? (
        <AdminTabs
          context={context}
          onRefreshContext={refreshContext}
          onSignOut={() => logout()}
        />
      ) : context.role === 'employee' && context.company ? (
        <EmployeeTabs context={context} onSignOut={() => logout()} />
      ) : (
        <View style={[styles.fallback, { backgroundColor: colors.paper }]}>
          <EmptyState
            icon={<AlertCircle size={22} color={colors.missed} />}
            title="No company linked"
            description="Your account is not assigned to an active company. Contact your manager or platform administrator."
          />
          <AppButton
            label="Sign out"
            variant="ghost"
            onPress={() => logout()}
            icon={<LogOut size={16} color={colors.ink} />}
            style={{ marginTop: 12 }}
          />
        </View>
      )}
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </NavigationContainer>
  );
}

export default function App() {
  useAutoOtaUpdates();

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <RootNavigator />
        </SessionProvider>
        <AppToastHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fallback: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
});
