import { useCallback, useEffect, useRef, useState } from 'react';
import { toast as sonnerToast } from 'sonner';
import {
  findDueTaskAlerts,
  loadAlertsMuted,
  loadFiredAlertKeys,
  playTaskRingtone,
  saveAlertsMuted,
  saveFiredAlertKeys,
  stopTaskRingtone,
  unlockTaskAlertAudio,
  type TaskAlertKind,
} from '@/src/lib/task-alerts';
import type { Checklist, Company, Task, TaskCompletion } from '@/src/types/domain';

export interface TaskAlertsController {
  muted: boolean;
  toggleMuted: () => void;
  testRingtone: (kind: TaskAlertKind) => void;
}

export function useTaskAlerts(params: {
  company: Company | null | undefined;
  storeDate: string;
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
}): TaskAlertsController {
  const { company, storeDate, checklists, tasks, completions } = params;
  const [muted, setMuted] = useState<boolean>(() => loadAlertsMuted());
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const latestRef = useRef({ company, storeDate, checklists, tasks, completions });
  latestRef.current = { company, storeDate, checklists, tasks, completions };

  // Unlock browser AudioContext on the first user interaction
  useEffect(() => {
    const unlock = () => {
      unlockTaskAlertAudio();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const checkAlerts = useCallback(() => {
    const { company: c, storeDate: sd, checklists: cls, tasks: ts, completions: comps } =
      latestRef.current;
    if (!c || !sd || ts.length === 0) return;

    const fired = loadFiredAlertKeys(sd);
    const due = findDueTaskAlerts({
      company: c,
      storeDate: sd,
      checklists: cls,
      tasks: ts,
      completions: comps,
      firedKeys: fired,
      now: new Date(),
    });

    if (due.length === 0) return;

    let changed = false;
    for (const alert of due) {
      fired.add(alert.key);
      changed = true;

      if (alert.kind === 'due_now') {
        sonnerToast.warning(`${alert.title}: ${alert.body}`, {
          duration: 11000,
          action: {
            label: 'Stop',
            onClick: () => stopTaskRingtone(),
          },
        });
      } else {
        sonnerToast.info(`${alert.title}: ${alert.body}`, {
          duration: 11000,
          action: {
            label: 'Stop',
            onClick: () => stopTaskRingtone(),
          },
        });
      }

      if (
        typeof document !== 'undefined' &&
        document.hidden &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(alert.title, {
            body: alert.body,
            tag: alert.key,
          });
        } catch {
          // ignore notification constructor restrictions on some browsers
        }
      }
    }

    if (changed) {
      saveFiredAlertKeys(sd, fired);
    }

    if (!mutedRef.current) {
      const hasDueNow = due.some((a) => a.kind === 'due_now');
      playTaskRingtone(hasDueNow ? 'due_now' : 'before_15');
    }
  }, []);

  useEffect(() => {
    checkAlerts();
    const id = window.setInterval(checkAlerts, 10_000);
    return () => window.clearInterval(id);
  }, [checkAlerts, storeDate, tasks.length, completions.length]);

  const toggleMuted = useCallback(() => {
    unlockTaskAlertAudio();
    setMuted((prev) => {
      const next = !prev;
      saveAlertsMuted(next);
      if (!next) {
        playTaskRingtone('before_15');
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
          void Notification.requestPermission().catch(() => {});
        }
        sonnerToast.success('Task loud 10s ringtone enabled.', {
          duration: 10500,
          action: {
            label: 'Stop',
            onClick: () => stopTaskRingtone(),
          },
        });
      } else {
        stopTaskRingtone();
        sonnerToast.info('Task ringtone alerts muted.');
      }
      return next;
    });
  }, []);

  const testRingtone = useCallback((kind: TaskAlertKind) => {
    unlockTaskAlertAudio();
    const played = playTaskRingtone(kind);
    if (played) {
      sonnerToast.info(
        kind === 'before_15'
          ? 'Playing loud 10s reminder chime.'
          : 'Playing loud 10s alarm ringtone.',
        {
          duration: 10500,
          action: {
            label: 'Stop',
            onClick: () => stopTaskRingtone(),
          },
        }
      );
    } else {
      sonnerToast.error('Audio is blocked or unavailable in this browser.');
    }
  }, []);

  return { muted, toggleMuted, testRingtone };
}
