import type { Company, Task, TaskCompletion, TaskStatus } from '../types/domain';

export interface StoreClock {
  storeDate: string;
  weekday: number;
  wallHour: number;
  wallMinute: number;
  wallSecond: number;
  storeMinutes: number;
  wallLabel: string;
  dateLabel: string;
}

export const SUPPORTED_TIMEZONES: readonly string[] = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'America/Toronto',
  'America/Vancouver',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getZonedParts(
  instant: Date,
  timezone: string
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(instant);
    const map: Record<string, string> = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        map[part.type] = part.value;
      }
    }
    const hourNum = Number(map.hour);
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      hour: hourNum === 24 ? 0 : hourNum,
      minute: Number(map.minute),
      second: Number(map.second),
    };
  } catch {
    return {
      year: instant.getUTCFullYear(),
      month: instant.getUTCMonth() + 1,
      day: instant.getUTCDate(),
      hour: instant.getUTCHours(),
      minute: instant.getUTCMinutes(),
      second: instant.getUTCSeconds(),
    };
  }
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function weekdayForIsoDate(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function storeNow(
  company: Pick<Company, 'timezone' | 'day_cutoff_hours'>,
  now: Date = new Date()
): StoreClock {
  const tz = company.timezone || 'America/Chicago';
  const cutoff = Number.isFinite(company.day_cutoff_hours) ? company.day_cutoff_hours : 4;
  const parts = getZonedParts(now, tz);
  const calendarIso = `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  const isBeforeCutoff = parts.hour < cutoff;
  const storeDateStr = isBeforeCutoff ? shiftIsoDate(calendarIso, -1) : calendarIso;
  const weekday = weekdayForIsoDate(storeDateStr);
  const storeMinutes = (isBeforeCutoff ? parts.hour + 24 : parts.hour) * 60 + parts.minute;

  const [sy, sm, sd] = storeDateStr.split('-').map(Number);
  const displayAnchor = new Date(Date.UTC(sy, sm - 1, sd, 12, 0, 0));
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(displayAnchor);

  const hour12 = parts.hour % 12 || 12;
  const ampm = parts.hour >= 12 ? 'PM' : 'AM';
  const wallLabel = `${hour12}:${pad2(parts.minute)} ${ampm}`;

  return {
    storeDate: storeDateStr,
    weekday,
    wallHour: parts.hour,
    wallMinute: parts.minute,
    wallSecond: parts.second,
    storeMinutes,
    wallLabel,
    dateLabel,
  };
}

export function storeDate(
  company: Pick<Company, 'timezone' | 'day_cutoff_hours'>,
  instant: Date = new Date()
): string {
  return storeNow(company, instant).storeDate;
}

export function parseTimeToStoreMinutes(timeStr: string, dayCutoffHours = 4): number {
  const [hStr = '0', mStr = '0'] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const adjustedHour = h < dayCutoffHours ? h + 24 : h;
  return adjustedHour * 60 + m;
}

export function formatScheduledTime(timeStr: string): string {
  const [hStr = '0', mStr = '0'] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${pad2(m)} ${period}`;
}

export function formatTimestampInTz(isoTimestamp: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'America/Chicago',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(isoTimestamp));
  } catch {
    return new Date(isoTimestamp).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}

export function formatDateTimeInTz(isoTimestamp: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'America/Chicago',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(isoTimestamp));
  } catch {
    return new Date(isoTimestamp).toLocaleString();
  }
}

export function isDue(
  task: Pick<Task, 'days_of_week' | 'archived_on' | 'created_at'>,
  targetStoreDate: string,
  company: Pick<Company, 'timezone' | 'day_cutoff_hours'>
): boolean {
  const weekday = weekdayForIsoDate(targetStoreDate);
  if (!task.days_of_week.includes(weekday)) return false;
  if (task.archived_on !== null && targetStoreDate >= task.archived_on) return false;
  const createdStoreDate = storeDate(company, new Date(task.created_at));
  if (createdStoreDate > targetStoreDate) return false;
  return true;
}

export function minutesLate(
  completion: Pick<TaskCompletion, 'minutes_after_scheduled'> | null | undefined
): number {
  if (!completion) return 0;
  return Math.max(0, completion.minutes_after_scheduled);
}

export function statusFor(params: {
  scheduledTime: string;
  targetStoreDate: string;
  company: Pick<Company, 'timezone' | 'day_cutoff_hours' | 'grace_minutes'>;
  completion?: Pick<TaskCompletion, 'minutes_after_scheduled' | 'undone_at'> | null;
  now?: Date;
}): TaskStatus {
  const { scheduledTime, targetStoreDate, company, completion, now = new Date() } = params;
  const grace = Number.isFinite(company.grace_minutes) ? company.grace_minutes : 15;

  if (completion && !completion.undone_at) {
    return completion.minutes_after_scheduled <= grace ? 'on_time' : 'late';
  }

  const clock = storeNow(company, now);
  if (targetStoreDate < clock.storeDate) return 'missed';
  if (targetStoreDate > clock.storeDate) return 'pending';

  const cutoff = Number.isFinite(company.day_cutoff_hours) ? company.day_cutoff_hours : 4;
  const scheduledMins = parseTimeToStoreMinutes(scheduledTime, cutoff);
  return clock.storeMinutes > scheduledMins + grace ? 'missed' : 'pending';
}

export function canUndoCompletion(
  completion: Pick<TaskCompletion, 'completed_at' | 'completed_by' | 'undone_at'>,
  userId: string,
  role: 'super_admin' | 'admin' | 'employee',
  undoMinutes: number,
  now: Date = new Date()
): boolean {
  if (completion.undone_at) return false;
  if (role === 'admin') return true;
  if (role !== 'employee' || completion.completed_by !== userId) return false;
  const elapsedMs = now.getTime() - new Date(completion.completed_at).getTime();
  return elapsedMs >= 0 && elapsedMs <= undoMinutes * 60_000;
}

export function formatRelativeTime(isoTimestamp: string | null, now: Date = new Date()): string {
  if (!isoTimestamp) return 'never';
  const diffSec = Math.max(0, Math.floor((now.getTime() - new Date(isoTimestamp).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} d ago`;
}

export type SchedulePreset = 'everyday' | 'weekdays' | 'weekends' | 'custom';

export function getSchedulePreset(days: number[]): SchedulePreset {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const key = sorted.join(',');
  if (key === '0,1,2,3,4,5,6') return 'everyday';
  if (key === '1,2,3,4,5') return 'weekdays';
  if (key === '0,6') return 'weekends';
  return 'custom';
}

export function presetToDays(preset: Exclude<SchedulePreset, 'custom'>): number[] {
  if (preset === 'everyday') return [0, 1, 2, 3, 4, 5, 6];
  if (preset === 'weekdays') return [1, 2, 3, 4, 5];
  return [0, 6];
}

export function formatDaysSummary(days: number[]): string {
  const preset = getSchedulePreset(days);
  if (preset === 'everyday') return 'Every day';
  if (preset === 'weekdays') return 'Weekdays';
  if (preset === 'weekends') return 'Weekends';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return [...new Set(days)]
    .sort((a, b) => a - b)
    .map((d) => names[d] ?? '')
    .filter(Boolean)
    .join(', ');
}
