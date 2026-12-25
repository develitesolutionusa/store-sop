import type { Company, Task, TaskCompletion, TaskStatus } from '@/src/types/domain';

export interface StoreClock {
  storeDate: string; // YYYY-MM-DD
  weekday: number; // 0 = Sunday .. 6 = Saturday
  wallHour: number;
  wallMinute: number;
  wallSecond: number;
  storeMinutes: number; // minutes from 00:00 of storeDate (post-midnight before cutoff => 24h+)
  wallLabel: string;
  dateLabel: string;
}

export const SUPPORTED_TIMEZONES: readonly string[] = [
  'America/New_York',
  'America/Detroit',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'America/Toronto',
  'America/Vancouver',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Kuala_Lumpur',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Pacific/Auckland',
  'UTC',
];

export function isValidTimezone(timezone: string | null | undefined): boolean {
  if (!timezone || typeof timezone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function detectDeviceTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimezone(tz) ? tz : 'America/Chicago';
  } catch {
    return 'America/Chicago';
  }
}

export function getAllWorldTimezones(): string[] {
  try {
    const intlAny = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    if (typeof intlAny.supportedValuesOf === 'function') {
      return intlAny.supportedValuesOf('timeZone');
    }
  } catch {
    // Fallback to curated list below
  }
  return [];
}

export function getAvailableTimezones(
  extra: Array<string | null | undefined> = [],
  includeAllWorld = false
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const source = includeAllWorld
    ? [...extra, ...SUPPORTED_TIMEZONES, ...getAllWorldTimezones()]
    : [...extra, ...SUPPORTED_TIMEZONES];
  for (const tz of source) {
    if (tz && isValidTimezone(tz) && !seen.has(tz)) {
      seen.add(tz);
      result.push(tz);
    }
  }
  return result;
}

export function formatTimezoneShort(timezone: string, instant: Date = new Date()): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'America/Chicago';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      timeZoneName: 'short',
    }).formatToParts(instant);
    return parts.find((p) => p.type === 'timeZoneName')?.value || safeTz;
  } catch {
    return safeTz;
  }
}

export function formatTimezoneOffset(timezone: string, instant: Date = new Date()): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'America/Chicago';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      timeZoneName: 'shortOffset',
    }).formatToParts(instant);
    const raw = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    if (!raw || raw === 'GMT' || raw === 'UTC') return 'UTC+0';
    return raw.replace(/^GMT/, 'UTC');
  } catch {
    return '';
  }
}

export function formatTimezoneLabel(timezone: string, instant: Date = new Date()): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'America/Chicago';
  const short = formatTimezoneShort(safeTz, instant);
  const offset = formatTimezoneOffset(safeTz, instant);
  if (safeTz === 'UTC') return 'UTC (UTC+0)';
  if (short && offset && short !== offset) {
    return `${safeTz} · ${short} (${offset})`;
  }
  return offset ? `${safeTz} (${offset})` : safeTz;
}

export function formatClockInTz(
  instant: Date,
  timezone: string,
  includeTz = true
): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'America/Chicago';
  try {
    const time = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      hour: 'numeric',
      minute: '2-digit',
    }).format(instant);
    return includeTz ? `${time} ${formatTimezoneShort(safeTz, instant)}` : time;
  } catch {
    return instant.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
}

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

const MONTHLY_TAG_REGEX = /^\s*\[Monthly:\s*Day\s*(\d{1,2})\]\s*/i;

export function parseMonthlySchedule(instructions?: string | null): {
  monthlyDay: number | null;
  cleanInstructions: string;
} {
  if (!instructions) {
    return { monthlyDay: null, cleanInstructions: '' };
  }
  const match = instructions.match(MONTHLY_TAG_REGEX);
  if (!match) {
    return { monthlyDay: null, cleanInstructions: instructions };
  }
  const parsedDay = Number(match[1]);
  if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return { monthlyDay: null, cleanInstructions: instructions };
  }
  return {
    monthlyDay: parsedDay,
    cleanInstructions: instructions.slice(match[0].length),
  };
}

export function applyMonthlySchedule(
  cleanInstructions: string | null | undefined,
  monthlyDay: number | null
): string | null {
  const cleaned = parseMonthlySchedule(cleanInstructions).cleanInstructions.trim();
  if (monthlyDay !== null && Number.isInteger(monthlyDay) && monthlyDay >= 1 && monthlyDay <= 31) {
    return cleaned ? `[Monthly: Day ${monthlyDay}] ${cleaned}` : `[Monthly: Day ${monthlyDay}]`;
  }
  return cleaned || null;
}

export function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function isDue(
  task: Pick<Task, 'days_of_week' | 'archived_on' | 'created_at'> & {
    instructions?: string | null;
  },
  targetStoreDate: string,
  company: Pick<Company, 'timezone' | 'day_cutoff_hours'>
): boolean {
  const { monthlyDay } = parseMonthlySchedule(task.instructions);
  if (monthlyDay !== null) {
    const [y, m, d] = targetStoreDate.split('-').map(Number);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
      return false;
    }
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const effectiveDay = Math.min(monthlyDay, daysInMonth);
    if (d !== effectiveDay) {
      return false;
    }
  } else {
    const weekday = weekdayForIsoDate(targetStoreDate);
    if (!task.days_of_week.includes(weekday)) {
      return false;
    }
  }
  if (task.archived_on !== null && targetStoreDate >= task.archived_on) {
    return false;
  }
  const createdStoreDate = storeDate(company, new Date(task.created_at));
  if (createdStoreDate > targetStoreDate) {
    return false;
  }
  return true;
}

export function minutesAfterScheduledInTz(
  completion: Pick<TaskCompletion, 'completed_at' | 'store_date' | 'scheduled_time_snapshot'>,
  timezone: string,
  dayCutoffHours = 4
): number {
  const safeTz = isValidTimezone(timezone) ? timezone : 'America/Chicago';
  const parts = getZonedParts(new Date(completion.completed_at), safeTz);
  const [sy, sm, sd] = completion.store_date.split('-').map(Number);
  if (!Number.isFinite(sy) || !Number.isFinite(sm) || !Number.isFinite(sd)) {
    return 0;
  }
  const storeUtcMidnight = Date.UTC(sy, sm - 1, sd);
  const localUtcMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);
  const diffDays = Math.round((localUtcMidnight - storeUtcMidnight) / 86_400_000);
  const completedMinsFromStoreMidnight = diffDays * 1440 + parts.hour * 60 + parts.minute;
  const scheduledMins = parseTimeToStoreMinutes(completion.scheduled_time_snapshot, dayCutoffHours);
  return completedMinsFromStoreMidnight - scheduledMins;
}

export function minutesLate(
  completion:
    | Pick<TaskCompletion, 'minutes_after_scheduled'>
    | (Pick<TaskCompletion, 'completed_at' | 'store_date' | 'scheduled_time_snapshot'> &
        Partial<Pick<TaskCompletion, 'minutes_after_scheduled'>>)
    | null
    | undefined,
  options?: { timezone?: string; dayCutoffHours?: number }
): number {
  if (!completion) return 0;
  if (
    options?.timezone &&
    'completed_at' in completion &&
    completion.completed_at &&
    completion.store_date &&
    completion.scheduled_time_snapshot
  ) {
    return Math.max(
      0,
      minutesAfterScheduledInTz(completion, options.timezone, options.dayCutoffHours ?? 4)
    );
  }
  return Math.max(0, completion.minutes_after_scheduled ?? 0);
}

export function secondsLate(
  completion:
    | Pick<TaskCompletion, 'minutes_after_scheduled'>
    | (Pick<TaskCompletion, 'completed_at' | 'store_date' | 'scheduled_time_snapshot'> &
        Partial<Pick<TaskCompletion, 'minutes_after_scheduled'>>)
    | null
    | undefined,
  options?: { timezone?: string; dayCutoffHours?: number }
): number {
  if (!completion) return 0;
  if (
    options?.timezone &&
    'completed_at' in completion &&
    completion.completed_at &&
    completion.store_date &&
    completion.scheduled_time_snapshot
  ) {
    const safeTz = isValidTimezone(options.timezone) ? options.timezone : 'America/Chicago';
    const parts = getZonedParts(new Date(completion.completed_at), safeTz);
    const [sy, sm, sd] = completion.store_date.split('-').map(Number);
    if (Number.isFinite(sy) && Number.isFinite(sm) && Number.isFinite(sd)) {
      const storeUtcMidnight = Date.UTC(sy, sm - 1, sd);
      const localUtcMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);
      const diffDays = Math.round((localUtcMidnight - storeUtcMidnight) / 86_400_000);
      const completedSecs =
        diffDays * 86_400 + parts.hour * 3600 + parts.minute * 60 + parts.second;
      const [hStr = '0', mStr = '0', sStr = '0'] = completion.scheduled_time_snapshot.split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      const s = Number(sStr) || 0;
      const cutoff = options.dayCutoffHours ?? 4;
      const adjustedHour = h < cutoff ? h + 24 : h;
      const scheduledSecs = adjustedHour * 3600 + m * 60 + s;
      return Math.max(0, completedSecs - scheduledSecs);
    }
  }
  return Math.max(0, (completion.minutes_after_scheduled ?? 0) * 60);
}

export function formatLateDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${hours}h ${pad2(mins)}m ${pad2(secs)}s`;
}

export function statusFor(params: {
  scheduledTime: string;
  targetStoreDate: string;
  company: Pick<Company, 'timezone' | 'day_cutoff_hours' | 'grace_minutes'>;
  completion?:
    | (Pick<TaskCompletion, 'minutes_after_scheduled' | 'undone_at'> &
        Partial<Pick<TaskCompletion, 'completed_at' | 'store_date' | 'scheduled_time_snapshot'>>)
    | null;
  now?: Date;
  useTimezoneForCompletion?: boolean;
}): TaskStatus {
  const {
    scheduledTime,
    targetStoreDate,
    company,
    completion,
    now = new Date(),
    useTimezoneForCompletion = false,
  } = params;
  const grace = Number.isFinite(company.grace_minutes) ? company.grace_minutes : 15;
  const cutoff = Number.isFinite(company.day_cutoff_hours) ? company.day_cutoff_hours : 4;

  if (completion && !completion.undone_at) {
    const minsAfter =
      useTimezoneForCompletion &&
      completion.completed_at &&
      completion.store_date &&
      completion.scheduled_time_snapshot
        ? minutesAfterScheduledInTz(
            {
              completed_at: completion.completed_at,
              store_date: completion.store_date,
              scheduled_time_snapshot: completion.scheduled_time_snapshot,
            },
            company.timezone,
            cutoff
          )
        : completion.minutes_after_scheduled;
    return minsAfter <= grace ? 'on_time' : 'late';
  }

  const clock = storeNow(company, now);
  if (targetStoreDate < clock.storeDate) {
    return 'missed';
  }
  if (targetStoreDate > clock.storeDate) {
    return 'pending';
  }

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

export function formatDaysSummary(days: number[], instructions?: string | null): string {
  const { monthlyDay } = parseMonthlySchedule(instructions);
  if (monthlyDay !== null) return `Monthly (${formatOrdinalDay(monthlyDay)})`;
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
