import React, { useEffect, useState } from 'react';
import { Globe, Megaphone, Sliders } from 'lucide-react';
import { updateCompanySettings } from '@/src/api/reports';
import { companySettingsSchema } from '@/src/lib/schemas';
import { detectDeviceTimezone, formatClockInTz } from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { TimezoneSelect } from '@/src/components/ui/timezone-bar';
import { useToast } from '@/src/components/ui/toast';
import type { Company } from '@/src/types/domain';

export function AdminSettingsTab({
  company,
  onCompanyUpdated,
}: {
  company: Company;
  onCompanyUpdated: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [timezone, setTimezone] = useState(company.timezone);
  const [graceMinutes, setGraceMinutes] = useState(String(company.grace_minutes));
  const [undoMinutes, setUndoMinutes] = useState(String(company.undo_minutes));
  const [dayCutoffHours, setDayCutoffHours] = useState(String(company.day_cutoff_hours));
  const [notice, setNotice] = useState(company.notice || '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingNotice, setSavingNotice] = useState(false);
  const deviceTz = detectDeviceTimezone();

  useEffect(() => {
    setTimezone(company.timezone);
    setGraceMinutes(String(company.grace_minutes));
    setUndoMinutes(String(company.undo_minutes));
    setDayCutoffHours(String(company.day_cutoff_hours));
    setNotice(company.notice || '');
  }, [
    company.timezone,
    company.grace_minutes,
    company.undo_minutes,
    company.day_cutoff_hours,
    company.notice,
  ]);

  const saveAll = async (nextNotice: string | null, isNoticeAction: boolean) => {
    const parsed = companySettingsSchema.safeParse({
      timezone,
      grace_minutes: Number(graceMinutes),
      undo_minutes: Number(undoMinutes),
      day_cutoff_hours: Number(dayCutoffHours),
      notice: nextNotice,
    });
    if (!parsed.success) {
      pushToast({
        tone: 'error',
        message: parsed.error.issues[0]?.message || 'Check your settings values.',
      });
      return;
    }

    if (isNoticeAction) setSavingNotice(true);
    else setSavingSettings(true);

    try {
      await updateCompanySettings(company.id, parsed.data);
      await onCompanyUpdated();
      pushToast({
        tone: 'success',
        message: isNoticeAction
          ? nextNotice
            ? 'Announcement posted for all staff.'
            : 'Announcement cleared.'
          : 'Store settings saved.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not save settings.',
      });
    } finally {
      setSavingNotice(false);
      setSavingSettings(false);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    saveAll(notice.trim() || null, false);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card padding="lg">
        <div className="flex items-center gap-2.5">
          <Sliders className="h-5 w-5 text-[#E8A317]" />
          <h2 className="font-display text-xl font-semibold text-[var(--text-ink)]">
            Timing &amp; schedule rules
          </h2>
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Control how on-time windows, undo windows, and store day rollovers behave.
        </p>

        <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="setting-timezone"
                className="block text-sm font-medium text-[var(--text-ink)]"
              >
                Store time zone
              </label>
              {timezone !== deviceTz && (
                <button
                  type="button"
                  onClick={() => setTimezone(deviceTz)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#B36416] hover:underline dark:text-[#F2BC4B] cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  Use my device ({deviceTz})
                </button>
              )}
            </div>
            <TimezoneSelect
              id="setting-timezone"
              value={timezone}
              onChange={setTimezone}
              className="mt-1.5 w-full"
            />
            <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
              Current time in selected zone:{' '}
              <strong className="font-semibold text-[var(--text-ink)]">
                {formatClockInTz(new Date(), timezone)}
              </strong>
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="setting-grace"
                className="block text-sm font-medium text-[var(--text-ink)]"
              >
                On-time window (min)
              </label>
              <input
                id="setting-grace"
                type="number"
                min={0}
                max={180}
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="setting-undo"
                className="block text-sm font-medium text-[var(--text-ink)]"
              >
                Undo window (min)
              </label>
              <input
                id="setting-undo"
                type="number"
                min={0}
                max={60}
                value={undoMinutes}
                onChange={(e) => setUndoMinutes(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="setting-cutoff"
                className="block text-sm font-medium text-[var(--text-ink)]"
              >
                Day cutoff hour (0–12)
              </label>
              <input
                id="setting-cutoff"
                type="number"
                min={0}
                max={12}
                value={dayCutoffHours}
                onChange={(e) => setDayCutoffHours(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
              />
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            A day cutoff of 4 means tasks finished between midnight and 3:59 AM count toward
            the previous business day.
          </p>

          <Button type="submit" loading={savingSettings}>
            Save settings
          </Button>
        </form>
      </Card>

      <Card padding="lg">
        <div className="flex items-center gap-2.5">
          <Megaphone className="h-5 w-5 text-[#E8A317]" />
          <h2 className="font-display text-xl font-semibold text-[var(--text-ink)]">
            Announcement for staff
          </h2>
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Displayed at the top of every employee&apos;s Today checklist screen.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="setting-notice"
              className="block text-sm font-medium text-[var(--text-ink)]"
            >
              Message
            </label>
            <textarea
              id="setting-notice"
              rows={4}
              maxLength={500}
              value={notice}
              onChange={(e) => setNotice(e.target.value)}
              placeholder="e.g. Health inspection Friday morning — double-check sanitizer logs."
              className="mt-1.5 w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] p-3.5 text-sm text-[var(--text-ink)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              loading={savingNotice}
              disabled={!notice.trim()}
              onClick={() => saveAll(notice.trim(), true)}
            >
              Post announcement
            </Button>
            {company.notice && (
              <Button
                variant="ghost"
                loading={savingNotice}
                onClick={() => {
                  setNotice('');
                  saveAll(null, true);
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
