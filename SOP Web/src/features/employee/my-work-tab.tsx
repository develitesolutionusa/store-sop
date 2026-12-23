import { useEffect, useState } from 'react';
import { Camera, History } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import { fetchEmployeeHistory } from '@/src/api/board';
import {
  formatTimestampInTz,
  formatTimezoneShort,
  minutesAfterScheduledInTz,
  minutesLate,
} from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { StatusPill } from '@/src/components/ui/status-badge';
import { EmptyState } from '@/src/components/ui/empty-state';
import { Button } from '@/src/components/ui/button';
import { PhotoPreviewDialog } from '@/src/components/ui/photo-preview-dialog';
import type { Company, TaskCompletion } from '@/src/types/domain';

export function MyWorkTab({
  userId,
  company,
  displayTimezone,
}: {
  userId: string;
  company: Company;
  displayTimezone?: string;
}) {
  const activeTz = displayTimezone || company.timezone;
  const [rows, setRows] = useState<TaskCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ path: string; title: string } | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchEmployeeHistory(userId, 40);
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [userId]);

  if (loading) {
    return (
      <div className="card-surface flex h-64 items-center justify-center">
        <AppLoader label="Loading work history..." />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<History className="h-6 w-6" />}
        title="Couldn't load your work history"
        description={error}
        action={<Button onClick={load}>Retry</Button>}
      />
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<History className="h-6 w-6" />}
        title="No check-offs recorded yet"
        description="Complete tasks on the Today tab and your recent check-offs will appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      <Card padding="none" className="overflow-hidden">
        <div className="border-b border-[var(--border-line)] px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
            Last {rows.length} check-offs
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Showing your recent completed tasks · Times in {formatTimezoneShort(activeTz)} ({activeTz})
          </p>
        </div>

        <ul className="divide-y divide-[var(--border-line)]">
          {rows.map((item) => {
            const useTzCalc = activeTz !== company.timezone;
            const minsAfter = useTzCalc
              ? minutesAfterScheduledInTz(item, activeTz, company.day_cutoff_hours)
              : item.minutes_after_scheduled;
            const isLate = minsAfter > company.grace_minutes;
            const status = isLate ? 'late' : 'on_time';

            return (
              <li
                key={item.id}
                className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm text-[var(--text-ink)]">
                    {item.task_title_snapshot}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                    {item.store_date}
                    <span aria-hidden="true"> · </span>
                    Done at {formatTimestampInTz(item.completed_at, activeTz)}{' '}
                    {formatTimezoneShort(activeTz, new Date(item.completed_at))}
                  </p>
                  {item.note && (
                    <p className="mt-1 text-xs text-[var(--text-ink)]">
                      Note: {item.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.photo_path && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setPreview({
                          path: item.photo_path!,
                          title: item.task_title_snapshot,
                        })
                      }
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Photo
                    </Button>
                  )}
                  <StatusPill
                    status={status}
                    minutesLateCount={
                      activeTz !== company.timezone
                        ? minutesLate(item, {
                            timezone: activeTz,
                            dayCutoffHours: company.day_cutoff_hours,
                          })
                        : minutesLate(item)
                    }
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <PhotoPreviewDialog
        photoPath={preview?.path ?? null}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
