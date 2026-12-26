import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Checklist, Company, Task, TaskCompletion } from '../types/domain';
import {
  formatScheduledTime,
  getZonedParts,
  isDue,
  isValidTimezone,
  shiftIsoDate,
} from './time';

const MUTE_STORAGE_KEY = 'store-sop-alerts-muted';
const CHANNEL_ID = 'task-reminders-loud-10s';
const ALERT_SOUND = 'task_alarm_10s.wav';
const ALERT_ID_PREFIX = 'sop-alert-';

let handlerConfigured = false;

export function configureTaskNotificationHandler(): void {
  if (handlerConfigured) return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Ignore on unsupported environments
  }
}

export async function loadAlertsMuted(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(MUTE_STORAGE_KEY)) === 'true';
  } catch {
    return false;
  }
}

export async function saveAlertsMuted(muted: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Task Reminders (Loud 10s)',
        description: 'Loud 10-second continuous ringtone 15 minutes before and when tasks are due.',
        importance: Notifications.AndroidImportance.MAX,
        sound: ALERT_SOUND,
        vibrationPattern: [0, 500, 250, 500, 250, 500, 250, 500, 250, 500],
        enableVibrate: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

/**
 * Converts a wall-clock store date + scheduled HH:MM (respecting day cutoff hours)
 * inside `timezone` into an exact UTC Date instant.
 */
export function scheduledInstantInTz(
  storeDate: string,
  scheduledTime: string,
  timezone: string,
  dayCutoffHours = 4
): Date | null {
  const safeTz = isValidTimezone(timezone) ? timezone : 'America/Chicago';
  const [hStr = '0', mStr = '0'] = scheduledTime.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;

  const cutoff = Number.isFinite(dayCutoffHours) ? dayCutoffHours : 4;
  const calendarDate = h < cutoff ? shiftIsoDate(storeDate, 1) : storeDate;
  const [y, mo, d] = calendarDate.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null;

  // Two-pass timezone offset resolution so DST transitions stay accurate
  let guessMs = Date.UTC(y, mo - 1, d, h, m, 0);
  for (let i = 0; i < 2; i++) {
    const parts = getZonedParts(new Date(guessMs), safeTz);
    const asUtcMs = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );
    const targetUtcMs = Date.UTC(y, mo - 1, d, h, m, 0);
    guessMs += targetUtcMs - asUtcMs;
  }
  return new Date(guessMs);
}

export async function cancelAllTaskAlerts(): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const mine = scheduled.filter((n) => n.identifier.startsWith(ALERT_ID_PREFIX));
    await Promise.all(
      mine.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch {
    // ignore errors when native module unavailable
  }
}

export async function syncScheduledTaskAlerts(params: {
  company: Company;
  storeDate: string;
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
  muted: boolean;
}): Promise<void> {
  const { company, storeDate, checklists, tasks, completions, muted } = params;
  configureTaskNotificationHandler();

  await cancelAllTaskAlerts();
  if (muted || !storeDate || tasks.length === 0) return;

  const granted = await ensureNotificationPermissions();
  if (!granted) return;

  const activeChecklistIds = new Set(checklists.filter((c) => c.is_active).map((c) => c.id));
  const completedTaskIds = new Set(
    completions.filter((c) => !c.undone_at && c.store_date === storeDate).map((c) => c.task_id)
  );

  const nowMs = Date.now();
  const minLeadMs = 5_000;

  for (const task of tasks) {
    if (!activeChecklistIds.has(task.checklist_id)) continue;
    if (completedTaskIds.has(task.id)) continue;
    if (!isDue(task, storeDate, company)) continue;

    const dueAt = scheduledInstantInTz(
      storeDate,
      task.scheduled_time,
      company.timezone,
      company.day_cutoff_hours
    );
    if (!dueAt) continue;

    const scheduledLabel = formatScheduledTime(task.scheduled_time);
    const before15At = new Date(dueAt.getTime() - 15 * 60_000);

    try {
      if (before15At.getTime() > nowMs + minLeadMs) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${ALERT_ID_PREFIX}${storeDate}-${task.id}-before_15`,
          content: {
            title: 'Task due in 15 minutes',
            body: `${task.title} (${scheduledLabel})`,
            sound: ALERT_SOUND,
            priority: Notifications.AndroidNotificationPriority.MAX,
            data: { taskId: task.id, kind: 'before_15', storeDate },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: before15At,
            channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
          },
        });
      }

      if (dueAt.getTime() > nowMs + minLeadMs) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${ALERT_ID_PREFIX}${storeDate}-${task.id}-due_now`,
          content: {
            title: 'Task due now',
            body: `${task.title} (${scheduledLabel})`,
            sound: ALERT_SOUND,
            priority: Notifications.AndroidNotificationPriority.MAX,
            data: { taskId: task.id, kind: 'due_now', storeDate },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: dueAt,
            channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
          },
        });
      }
    } catch {
      // Skip individual scheduling failures without breaking remaining tasks
    }
  }
}

export async function sendTestTaskAlert(): Promise<boolean> {
  try {
    configureTaskNotificationHandler();
    const granted = await ensureNotificationPermissions();
    if (!granted) return false;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Task reminder alerts enabled',
        body: 'Loud 10-second ringtone will play 15 min before and when tasks are due.',
        sound: ALERT_SOUND,
        priority: Notifications.AndroidNotificationPriority.MAX,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 1,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
    return true;
  } catch {
    return false;
  }
}
