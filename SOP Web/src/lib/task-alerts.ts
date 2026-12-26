import { formatScheduledTime, isDue, parseTimeToStoreMinutes, storeNow } from '@/src/lib/time';
import type { Checklist, Company, Task, TaskCompletion } from '@/src/types/domain';

export type TaskAlertKind = 'before_15' | 'due_now';

export interface DueTaskAlert {
  key: string;
  task: Task;
  kind: TaskAlertKind;
  scheduledLabel: string;
  title: string;
  body: string;
}

const ALERT_STORAGE_KEY = 'store-sop-fired-alerts';
const MUTE_STORAGE_KEY = 'store-sop-alerts-muted';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export function unlockTaskAlertAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Ignore autoplay / unsupported audio context errors
  }
}

let activeRingGain: GainNode | null = null;
let activeOscillators: OscillatorNode[] = [];
let activeStopTimer: number | null = null;

function clearActiveRingtoneNodes(): void {
  if (activeStopTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(activeStopTimer);
    activeStopTimer = null;
  }
  for (const osc of activeOscillators) {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // already stopped
    }
  }
  activeOscillators = [];
  if (activeRingGain) {
    try {
      activeRingGain.disconnect();
    } catch {
      // already disconnected
    }
    activeRingGain = null;
  }
}

export function stopTaskRingtone(): void {
  clearActiveRingtoneNodes();
}

function scheduleTone(
  ctx: AudioContext,
  destination: AudioNode,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain = 0.55,
  type: OscillatorType = 'triangle'
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + startOffset;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.012);
  gain.gain.setValueAtTime(peakGain, Math.max(start + 0.015, start + duration - 0.015));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
  activeOscillators.push(osc);
}

/**
 * Plays a loud, continuous 10-second synthesized ringtone via the Web Audio API.
 * - `before_15`: loud 10-second continuous rising chime loop
 * - `due_now`: loud 10-second continuous piercing two-tone store alarm
 */
export function playTaskRingtone(kind: TaskAlertKind): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    clearActiveRingtoneNodes();

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.95, ctx.currentTime);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(6, ctx.currentTime);
    compressor.ratio.setValueAtTime(10, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.08, ctx.currentTime);

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);
    activeRingGain = masterGain;

    if (kind === 'before_15') {
      // Loud 10-second continuous rising chime (10 cycles × 1.0s)
      for (let i = 0; i < 10; i++) {
        const offset = i * 1.0;
        scheduleTone(ctx, masterGain, 783.99, offset + 0.0, 0.24, 0.42, 'triangle');
        scheduleTone(ctx, masterGain, 1567.98, offset + 0.0, 0.22, 0.16, 'sine');
        scheduleTone(ctx, masterGain, 987.77, offset + 0.22, 0.24, 0.44, 'triangle');
        scheduleTone(ctx, masterGain, 1174.66, offset + 0.44, 0.48, 0.48, 'triangle');
        scheduleTone(ctx, masterGain, 2349.32, offset + 0.44, 0.44, 0.18, 'sine');
      }
    } else {
      // Loud 10-second continuous two-tone store alarm (20 cycles × 0.50s = 10.0s)
      for (let i = 0; i < 20; i++) {
        const offset = i * 0.5;
        scheduleTone(ctx, masterGain, 960.0, offset + 0.0, 0.22, 0.52, 'sawtooth');
        scheduleTone(ctx, masterGain, 1920.0, offset + 0.0, 0.22, 0.28, 'triangle');

        scheduleTone(ctx, masterGain, 1280.0, offset + 0.25, 0.22, 0.54, 'sawtooth');
        scheduleTone(ctx, masterGain, 2560.0, offset + 0.25, 0.22, 0.3, 'triangle');
      }
    }

    if (typeof window !== 'undefined') {
      activeStopTimer = window.setTimeout(() => {
        clearActiveRingtoneNodes();
      }, 10_200);
    }
    return true;
  } catch {
    clearActiveRingtoneNodes();
    return false;
  }
}

export function loadAlertsMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAlertsMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function loadFiredAlertKeys(storeDate: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(ALERT_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; keys?: string[] };
    if (parsed.date !== storeDate || !Array.isArray(parsed.keys)) {
      return new Set();
    }
    return new Set(parsed.keys);
  } catch {
    return new Set();
  }
}

export function saveFiredAlertKeys(storeDate: string, keys: Set<string>): void {
  try {
    window.localStorage.setItem(
      ALERT_STORAGE_KEY,
      JSON.stringify({ date: storeDate, keys: [...keys] })
    );
  } catch {
    // ignore storage errors
  }
}

export function findDueTaskAlerts(params: {
  company: Company;
  storeDate: string;
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
  firedKeys: Set<string>;
  now: Date;
}): DueTaskAlert[] {
  const { company, storeDate, checklists, tasks, completions, firedKeys, now } = params;
  if (!storeDate || tasks.length === 0) return [];

  const activeChecklistIds = new Set(checklists.filter((c) => c.is_active).map((c) => c.id));
  const completedTaskIds = new Set(
    completions.filter((c) => !c.undone_at && c.store_date === storeDate).map((c) => c.task_id)
  );

  const clock = storeNow(company, now);
  if (clock.storeDate !== storeDate) return [];

  const cutoff = Number.isFinite(company.day_cutoff_hours) ? company.day_cutoff_hours : 4;
  const graceWindow = Math.max(15, Number.isFinite(company.grace_minutes) ? company.grace_minutes : 15);
  const alerts: DueTaskAlert[] = [];

  for (const task of tasks) {
    if (!activeChecklistIds.has(task.checklist_id)) continue;
    if (completedTaskIds.has(task.id)) continue;
    if (!isDue(task, storeDate, company)) continue;

    const scheduledMins = parseTimeToStoreMinutes(task.scheduled_time, cutoff);
    const diffMins = scheduledMins - clock.storeMinutes;
    const scheduledLabel = formatScheduledTime(task.scheduled_time);

    // 1. 15 minutes before due time (0 < diff <= 15)
    if (diffMins > 0 && diffMins <= 15) {
      const key = `${storeDate}:${task.id}:before_15`;
      if (!firedKeys.has(key)) {
        alerts.push({
          key,
          task,
          kind: 'before_15',
          scheduledLabel,
          title: `Due in ${diffMins} min`,
          body: `${task.title} (${scheduledLabel})`,
        });
      }
    }

    // 2. Once due (within scheduled time up to grace window so stale tasks don't spam on launch)
    if (diffMins <= 0 && Math.abs(diffMins) <= graceWindow) {
      const key = `${storeDate}:${task.id}:due_now`;
      if (!firedKeys.has(key)) {
        alerts.push({
          key,
          task,
          kind: 'due_now',
          scheduledLabel,
          title: 'Task due now',
          body: `${task.title} (${scheduledLabel})`,
        });
      }
    }
  }

  return alerts;
}
