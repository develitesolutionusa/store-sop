import { describe, expect, it } from 'vitest';
import {
  applyMonthlySchedule,
  canUndoCompletion,
  formatClockInTz,
  formatDaysSummary,
  formatOrdinalDay,
  formatTimezoneLabel,
  formatTimezoneOffset,
  formatTimezoneShort,
  getAvailableTimezones,
  isDue,
  isValidTimezone,
  minutesAfterScheduledInTz,
  minutesLate,
  parseMonthlySchedule,
  statusFor,
  storeDate,
  storeNow,
} from './time';

const chicago = {
  timezone: 'America/Chicago',
  day_cutoff_hours: 4,
  grace_minutes: 15,
};

describe('storeNow & storeDate', () => {
  it('handles normal afternoon time in company timezone', () => {
    // 2026-12-17 15:30 America/Chicago (CST = UTC-6) => 21:30Z
    const now = new Date('2026-12-17T21:30:00Z');
    const clock = storeNow(chicago, now);
    expect(clock.storeDate).toBe('2026-12-17');
    expect(clock.wallHour).toBe(15);
    expect(clock.wallMinute).toBe(30);
    expect(clock.storeMinutes).toBe(15 * 60 + 30);
  });

  it('assigns just after midnight (12:10 AM) to previous store day', () => {
    // 2026-12-18 00:10 America/Chicago (CST = UTC-6) => 2026-12-18T06:10:00Z
    const now = new Date('2026-12-18T06:10:00Z');
    const clock = storeNow(chicago, now);
    expect(clock.storeDate).toBe('2026-12-17');
    expect(clock.storeMinutes).toBe(24 * 60 + 10);
  });

  it('rolls over to new store day just after cutoff (4:05 AM)', () => {
    // 2026-12-18 04:05 America/Chicago (CST = UTC-6) => 2026-12-18T10:05:00Z
    const now = new Date('2026-12-18T10:05:00Z');
    const clock = storeNow(chicago, now);
    expect(clock.storeDate).toBe('2026-12-18');
    expect(clock.storeMinutes).toBe(4 * 60 + 5);
  });

  it('handles DST spring-forward day (2026-03-08 America/Chicago)', () => {
    // Before cutoff at 3:15 AM CDT (2:00 CST jumped to 3:00 CDT, UTC-5 => 08:15Z)
    const beforeCutoff = new Date('2026-03-08T08:15:00Z');
    expect(storeDate(chicago, beforeCutoff)).toBe('2026-03-07');

    // After cutoff at 4:10 AM CDT (UTC-5 => 09:10Z)
    const afterCutoff = new Date('2026-03-08T09:10:00Z');
    expect(storeDate(chicago, afterCutoff)).toBe('2026-03-08');
  });

  it('handles DST fall-back day (2026-11-01 America/Chicago)', () => {
    // Second 1:30 AM (CST = UTC-6 => 07:30Z) still belongs to 2026-11-01? Wait: Oct 31!
    const fallBackMidnight = new Date('2026-11-01T07:30:00Z');
    expect(storeDate(chicago, fallBackMidnight)).toBe('2026-10-31');

    // After cutoff at 4:05 AM CST (UTC-6 => 10:05Z)
    const afterCutoff = new Date('2026-11-01T10:05:00Z');
    expect(storeDate(chicago, afterCutoff)).toBe('2026-11-01');
  });
});

describe('statusFor & minutesLate', () => {
  it('marks early or within-grace completion as on_time', () => {
    expect(
      statusFor({
        scheduledTime: '10:30:00',
        targetStoreDate: '2026-12-17',
        company: chicago,
        completion: { minutes_after_scheduled: -12, undone_at: null },
      })
    ).toBe('on_time');

    expect(
      statusFor({
        scheduledTime: '10:30:00',
        targetStoreDate: '2026-12-17',
        company: chicago,
        completion: { minutes_after_scheduled: 15, undone_at: null },
      })
    ).toBe('on_time');
  });

  it('marks completion beyond grace as late and computes minutesLate', () => {
    const completion = { minutes_after_scheduled: 70, undone_at: null };
    expect(
      statusFor({
        scheduledTime: '23:00:00',
        targetStoreDate: '2026-12-17',
        company: chicago,
        completion,
      })
    ).toBe('late');
    expect(minutesLate(completion)).toBe(70);
  });

  it('marks uncompleted closing task at 12:10 AM as missed when 11 PM + 15m passed', () => {
    // 2026-12-18 00:10 CST => store date 2026-12-17, 70 min after 23:00
    const now = new Date('2026-12-18T06:10:00Z');
    expect(
      statusFor({
        scheduledTime: '23:00:00',
        targetStoreDate: '2026-12-17',
        company: chicago,
        completion: null,
        now,
      })
    ).toBe('missed');
  });

  it('marks uncompleted task inside grace window as pending', () => {
    // 2026-12-17 10:40 CST => 16:40Z (10 min after 10:30, grace 15)
    const now = new Date('2026-12-17T16:40:00Z');
    expect(
      statusFor({
        scheduledTime: '10:30:00',
        targetStoreDate: '2026-12-17',
        company: chicago,
        completion: null,
        now,
      })
    ).toBe('pending');
  });

  it('marks uncompleted past store date task as missed', () => {
    const now = new Date('2026-12-18T16:00:00Z');
    expect(
      statusFor({
        scheduledTime: '23:00:00',
        targetStoreDate: '2026-12-17',
        company: chicago,
        completion: null,
        now,
      })
    ).toBe('missed');
  });
});

describe('isDue & canUndoCompletion', () => {
  it('checks weekday, archived_on, and created_at date', () => {
    const task = {
      days_of_week: [1, 2, 3, 4, 5], // Mon-Fri
      archived_on: '2026-12-18',
      created_at: '2026-12-16T15:00:00Z',
    };
    // 2026-12-17 is Thursday (4)
    expect(isDue(task, '2026-12-17', chicago)).toBe(true);
    // Archived on 2026-12-18 -> not due on or after archived_on
    expect(isDue(task, '2026-12-18', chicago)).toBe(false);
    // Before created_at -> not due
    expect(isDue(task, '2026-12-15', chicago)).toBe(false);
    // Weekend -> not due
    expect(isDue({ ...task, archived_on: null, created_at: '2026-12-01T15:00:00Z' }, '2026-12-19', chicago)).toBe(false);
  });

  it('parses, encodes, formats, and evaluates monthly schedules with end-of-month clamping', () => {
    expect(formatOrdinalDay(1)).toBe('1st');
    expect(formatOrdinalDay(2)).toBe('2nd');
    expect(formatOrdinalDay(3)).toBe('3rd');
    expect(formatOrdinalDay(11)).toBe('11th');
    expect(formatOrdinalDay(22)).toBe('22nd');
    expect(formatOrdinalDay(31)).toBe('31st');

    expect(parseMonthlySchedule('[Monthly: Day 15] Check fire extinguisher')).toEqual({
      monthlyDay: 15,
      cleanInstructions: 'Check fire extinguisher',
    });
    expect(parseMonthlySchedule('[Monthly: Day 1]')).toEqual({
      monthlyDay: 1,
      cleanInstructions: '',
    });
    expect(parseMonthlySchedule('Normal instructions')).toEqual({
      monthlyDay: null,
      cleanInstructions: 'Normal instructions',
    });

    expect(applyMonthlySchedule('Inspect grease trap', 10)).toBe(
      '[Monthly: Day 10] Inspect grease trap'
    );
    expect(applyMonthlySchedule('[Monthly: Day 10] Inspect grease trap', null)).toBe(
      'Inspect grease trap'
    );
    expect(applyMonthlySchedule('', 5)).toBe('[Monthly: Day 5]');
    expect(applyMonthlySchedule('[Monthly: Day 5]', null)).toBeNull();

    expect(formatDaysSummary([0, 1, 2, 3, 4, 5, 6], '[Monthly: Day 21] Test')).toBe(
      'Monthly (21st)'
    );
    expect(formatDaysSummary([0, 6], 'Weekend check')).toBe('Weekends');

    const monthlyTask = {
      days_of_week: [0, 1, 2, 3, 4, 5, 6],
      archived_on: null,
      created_at: '2026-01-01T15:00:00Z',
      instructions: '[Monthly: Day 31] Deep clean freezer',
    };
    // Exact 31st day
    expect(isDue(monthlyTask, '2026-01-31', chicago)).toBe(true);
    expect(isDue(monthlyTask, '2026-01-30', chicago)).toBe(false);
    // Clamps to Feb 28 (non-leap year 2026) and Apr 30
    expect(isDue(monthlyTask, '2026-02-28', chicago)).toBe(true);
    expect(isDue(monthlyTask, '2026-02-27', chicago)).toBe(false);
    expect(isDue(monthlyTask, '2026-04-30', chicago)).toBe(true);
    expect(isDue(monthlyTask, '2026-04-29', chicago)).toBe(false);
    // Non-matching day in March
    expect(isDue(monthlyTask, '2026-03-15', chicago)).toBe(false);
    expect(isDue(monthlyTask, '2026-03-31', chicago)).toBe(true);
  });

  it('enforces undo window for employees and allows admin anytime', () => {
    const completion = {
      completed_at: '2026-12-17T16:00:00Z',
      completed_by: 'emp-1',
      undone_at: null,
    };
    expect(canUndoCompletion(completion, 'emp-1', 'employee', 2, new Date('2026-12-17T16:01:30Z'))).toBe(true);
    expect(canUndoCompletion(completion, 'emp-1', 'employee', 2, new Date('2026-12-17T16:02:01Z'))).toBe(false);
    expect(canUndoCompletion(completion, 'emp-2', 'employee', 2, new Date('2026-12-17T16:01:00Z'))).toBe(false);
    expect(canUndoCompletion(completion, 'admin-1', 'admin', 2, new Date('2026-12-17T20:00:00Z'))).toBe(true);
  });
});

describe('timezone helpers', () => {
  it('validates IANA timezones accurately', () => {
    expect(isValidTimezone('America/Chicago')).toBe(true);
    expect(isValidTimezone('Asia/Karachi')).toBe(true);
    expect(isValidTimezone('UTC')).toBe(true);
    expect(isValidTimezone('Invalid/Not_A_Zone')).toBe(false);
    expect(isValidTimezone('')).toBe(false);
  });

  it('formats short timezone, offset, label, and live clock', () => {
    const winter = new Date('2026-12-17T21:30:00Z');
    expect(formatTimezoneShort('America/Chicago', winter)).toBe('CST');
    expect(formatTimezoneOffset('America/Chicago', winter)).toBe('UTC-6');
    expect(formatTimezoneLabel('America/Chicago', winter)).toContain('America/Chicago');
    expect(formatTimezoneLabel('UTC', winter)).toBe('UTC (UTC+0)');
    expect(formatClockInTz(winter, 'America/Chicago')).toBe('3:30 PM CST');
  });

  it('deduplicates and includes valid custom extra timezones', () => {
    const list = getAvailableTimezones(['Europe/Madrid', 'America/Chicago', 'Bad/Zone']);
    expect(list[0]).toBe('Europe/Madrid');
    expect(list.filter((tz) => tz === 'America/Chicago')).toHaveLength(1);
    expect(list).not.toContain('Bad/Zone');
  });

  it('recalculates late minutes and status according to the selected timezone', () => {
    // Task scheduled 10:30 AM on 2026-12-22; completed at 2026-12-22T23:28:00Z
    // CST (UTC-6): 5:28 PM => +418 min | PST (UTC-8): 3:28 PM => +298 min | EST (UTC-5): 6:28 PM => +478 min
    const comp = {
      completed_at: '2026-12-22T23:28:00Z',
      store_date: '2026-12-22',
      scheduled_time_snapshot: '10:30:00',
      minutes_after_scheduled: 418,
      undone_at: null,
    };
    expect(minutesAfterScheduledInTz(comp, 'America/Chicago', 4)).toBe(418);
    expect(minutesAfterScheduledInTz(comp, 'America/Los_Angeles', 4)).toBe(298);
    expect(minutesAfterScheduledInTz(comp, 'America/New_York', 4)).toBe(478);

    // Early completion in PST (10:25 AM PST = 18:25Z) shows on_time even though late in CST
    const earlyPst = {
      ...comp,
      completed_at: '2026-12-22T18:25:00Z',
      minutes_after_scheduled: 115,
    };
    expect(
      statusFor({
        scheduledTime: '10:30:00',
        targetStoreDate: '2026-12-22',
        company: { timezone: 'America/Los_Angeles', day_cutoff_hours: 4, grace_minutes: 15 },
        completion: earlyPst,
        useTimezoneForCompletion: true,
      })
    ).toBe('on_time');
    expect(
      minutesLate(earlyPst, { timezone: 'America/Los_Angeles', dayCutoffHours: 4 })
    ).toBe(0);
  });
});

