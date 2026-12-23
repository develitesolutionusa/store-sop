import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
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
        <ActivityIndicator size="small" color={colors.saffron} style={{ marginTop: 16 }} />
        <Text style={[styles.loadingText, { color: colors.muted }]}>Loading Store SOP...</Text>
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
      ) : null}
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
  loadingText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
