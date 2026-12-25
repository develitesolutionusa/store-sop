import { useCallback, useEffect, useState } from 'react';
import { showToast } from '../components/ui/AppToast';
import {
  cancelAllTaskAlerts,
  configureTaskNotificationHandler,
  loadAlertsMuted,
  saveAlertsMuted,
  sendTestTaskAlert,
  syncScheduledTaskAlerts,
} from '../lib/task-alerts';
import type { Checklist, Company, Task, TaskCompletion } from '../types/domain';

export interface MobileTaskAlertsController {
  muted: boolean;
  toggleMuted: () => void;
}

export function useTaskAlerts(params: {
  company: Company | null | undefined;
  storeDate: string;
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
}): MobileTaskAlertsController {
  const { company, storeDate, checklists, tasks, completions } = params;
  const [muted, setMuted] = useState(false);
  const [loadedPref, setLoadedPref] = useState(false);

  useEffect(() => {
    configureTaskNotificationHandler();
    loadAlertsMuted()
      .then((val) => setMuted(val))
      .finally(() => setLoadedPref(true));
  }, []);

  // Re-sync native scheduled alerts whenever tasks/completions/settings/mute state change
  const completedKey = completions
    .filter((c) => !c.undone_at && c.store_date === storeDate)
    .map((c) => c.task_id)
    .sort()
    .join(',');
  const taskScheduleKey = tasks
    .map((t) => `${t.id}:${t.scheduled_time}:${t.checklist_id}:${t.archived_on ?? ''}:${t.days_of_week.join('.')}`)
    .sort()
    .join('|');
  const checklistKey = checklists
    .map((c) => `${c.id}:${c.is_active ? 1 : 0}`)
    .sort()
    .join(',');

  useEffect(() => {
    if (!loadedPref || !company || !storeDate) return;
    void syncScheduledTaskAlerts({
      company,
      storeDate,
      checklists,
      tasks,
      completions,
      muted,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    loadedPref,
    company?.id,
    company?.timezone,
    company?.day_cutoff_hours,
    storeDate,
    muted,
    completedKey,
    taskScheduleKey,
    checklistKey,
  ]);

  const toggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      void saveAlertsMuted(next);
      if (next) {
        void cancelAllTaskAlerts();
        showToast.info('Alerts muted', 'Task ringtone reminders are turned off.');
      } else {
        void sendTestTaskAlert().then((ok) => {
          if (ok) {
            showToast.success('Alerts enabled', 'Rings 15 min before and when tasks are due.');
          } else {
            showToast.info(
              'Permission needed',
              'Enable notifications in phone settings to hear task alerts.'
            );
          }
        });
      }
      return next;
    });
  }, []);

  return { muted, toggleMuted };
}
