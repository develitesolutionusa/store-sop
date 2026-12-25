import type { Profile, TaskCompletion } from '@/src/types/domain';

export interface EmployeeSummaryRow {
  userId: string;
  name: string;
  isActive: boolean;
  total: number;
  onTime: number;
  late: number;
  onTimePct: number | null;
  avgLateMinutes: number | null;
  photos: number;
  notes: number;
  daysActive: number;
  lastCompletedAt: string | null;
}

export function buildEmployeeSummaries(params: {
  employees: Profile[];
  completions: TaskCompletion[];
  graceMinutes: number;
}): EmployeeSummaryRow[] {
  const { employees, completions, graceMinutes } = params;

  const profileMap = new Map<string, Profile>();
  for (const emp of employees) {
    profileMap.set(emp.id, emp);
  }

  interface Acc {
    userId: string;
    name: string;
    isActive: boolean;
    total: number;
    onTime: number;
    late: number;
    lateMinutesSum: number;
    photos: number;
    notes: number;
    dates: Set<string>;
    lastCompletedAt: string | null;
  }

  const accMap = new Map<string, Acc>();

  const ensureAcc = (userId: string, fallbackName: string): Acc => {
    const existing = accMap.get(userId);
    if (existing) return existing;
    const profile = profileMap.get(userId);
    const created: Acc = {
      userId,
      name: profile?.full_name || fallbackName || 'Unknown employee',
      isActive: profile ? profile.is_active : false,
      total: 0,
      onTime: 0,
      late: 0,
      lateMinutesSum: 0,
      photos: 0,
      notes: 0,
      dates: new Set<string>(),
      lastCompletedAt: null,
    };
    accMap.set(userId, created);
    return created;
  };

  for (const emp of employees) {
    if (emp.is_active) {
      ensureAcc(emp.id, emp.full_name);
    }
  }

  for (const c of completions) {
    if (c.undone_at) continue;
    const acc = ensureAcc(c.completed_by, c.completed_by_name_snapshot);
    acc.total += 1;
    if (c.minutes_after_scheduled > graceMinutes) {
      acc.late += 1;
      acc.lateMinutesSum += Math.max(0, c.minutes_after_scheduled);
    } else {
      acc.onTime += 1;
    }
    if (c.photo_path) acc.photos += 1;
    if (c.note && c.note.trim().length > 0) acc.notes += 1;
    acc.dates.add(c.store_date);
    if (!acc.lastCompletedAt || c.completed_at > acc.lastCompletedAt) {
      acc.lastCompletedAt = c.completed_at;
    }
  }

  return [...accMap.values()]
    .map((acc) => ({
      userId: acc.userId,
      name: acc.name,
      isActive: acc.isActive,
      total: acc.total,
      onTime: acc.onTime,
      late: acc.late,
      onTimePct: acc.total > 0 ? Math.round((acc.onTime / acc.total) * 100) : null,
      avgLateMinutes: acc.late > 0 ? Math.round(acc.lateMinutesSum / acc.late) : null,
      photos: acc.photos,
      notes: acc.notes,
      daysActive: acc.dates.size,
      lastCompletedAt: acc.lastCompletedAt,
    }))
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      const pctA = a.onTimePct ?? -1;
      const pctB = b.onTimePct ?? -1;
      if (pctB !== pctA) return pctB - pctA;
      return a.name.localeCompare(b.name);
    });
}
