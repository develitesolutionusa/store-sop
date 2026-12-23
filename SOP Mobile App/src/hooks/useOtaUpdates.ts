import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { Alert, AppState, type AppStateStatus } from 'react-native';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

let inFlight = false;
let lastCheckedAt = 0;
let promptedUpdateId: string | null = null;

function canUseUpdates(): boolean {
  return !__DEV__ && Updates.isEnabled;
}

export function getUpdateChannelLabel(): string {
  if (!Updates.isEnabled) return 'Not active in dev / Expo Go';
  return Updates.channel ?? 'default';
}

export function getUpdateIdShort(): string | null {
  return Updates.updateId ? Updates.updateId.slice(0, 8) : null;
}

async function promptReload() {
  Alert.alert(
    'Update ready',
    'A newer version of Store SOP has been downloaded. Restart now to apply the latest changes?',
    [
      { text: 'Later', style: 'cancel' },
      {
        text: 'Restart now',
        onPress: () => {
          Updates.reloadAsync().catch(() => {});
        },
      },
    ]
  );
}

async function runBackgroundCheck(force = false): Promise<void> {
  if (!canUseUpdates() || inFlight) return;

  const now = Date.now();
  if (!force && now - lastCheckedAt < CHECK_INTERVAL_MS) return;

  inFlight = true;
  lastCheckedAt = now;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return;

    const result = await Updates.fetchUpdateAsync();
    const nextId = result.manifest?.id ?? 'available';
    if (result.isNew && nextId !== promptedUpdateId) {
      promptedUpdateId = nextId;
      promptReload();
    }
  } catch {
    // Stay silent in the background when offline or temporarily unreachable.
  } finally {
    inFlight = false;
  }
}

export function useAutoOtaUpdates() {
  useEffect(() => {
    if (!canUseUpdates()) return;

    runBackgroundCheck(true);

    const onAppStateChange = (state: AppStateStatus) => {
      if (state === 'active') {
        runBackgroundCheck(false);
      }
    };

    const subscription = AppState.addEventListener('change', onAppStateChange);
    return () => {
      subscription.remove();
    };
  }, []);
}

export async function checkForOtaUpdateManual(): Promise<
  | { status: 'disabled'; message: string }
  | { status: 'up_to_date'; message: string }
  | { status: 'updated'; message: string }
  | { status: 'error'; message: string }
> {
  if (!canUseUpdates()) {
    return {
      status: 'disabled',
      message: 'Over-the-air updates only run inside installed APK or Play Store builds.',
    };
  }

  if (inFlight) {
    return {
      status: 'up_to_date',
      message: 'An update check is already running.',
    };
  }

  inFlight = true;
  lastCheckedAt = Date.now();
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      return {
        status: 'up_to_date',
        message: 'You are already running the latest version of Store SOP.',
      };
    }

    const result = await Updates.fetchUpdateAsync();
    if (!result.isNew) {
      return {
        status: 'up_to_date',
        message: 'You are already running the latest version of Store SOP.',
      };
    }

    promptedUpdateId = result.manifest?.id ?? 'available';
    return {
      status: 'updated',
      message: 'A new update has been downloaded. Restart now to apply it?',
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Could not check for updates right now.',
    };
  } finally {
    inFlight = false;
  }
}

export async function reloadForUpdate(): Promise<void> {
  await Updates.reloadAsync();
}
