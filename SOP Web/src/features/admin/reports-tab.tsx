import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Camera, Download, FileSpreadsheet, FileText, RotateCcw } from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import { fetchBoardData, undoCompletion } from '@/src/api/board';
import { fetchCompletionsRange } from '@/src/api/reports';
import {
  buildCsvReport,
  downloadCsv,
  exportExcelReport,
  exportPdfReport,
  type ReportExportRow,
} from '@/src/lib/export';
import {
  formatScheduledTime,
  formatTimestampInTz,
  formatTimezoneShort,
  isDue,
  minutesLate,
  parseTimeToStoreMinutes,
  shiftIsoDate,
  statusFor,
} from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { StatusIconCircle, StatusPill } from '@/src/components/ui/status-badge';
import { EmptyState } from '@/src/components/ui/empty-state';
import { PhotoPreviewDialog } from '@/src/components/ui/photo-preview-dialog';
import { TimezoneBanner } from '@/src/components/ui/timezone-bar';
import { useToast } from '@/src/components/ui/toast';
import type { Checklist, Company, Task, TaskCompletion, TaskStatus } from '@/src/types/domain';

interface DayReportRow {
  key: string;
  checklistId: string;
  checklistName: string;
  title: string;
  scheduledTime: string;
  status: TaskStatus;
  completion: TaskCompletion | null;
}

function buildRowsForDate(params: {
  date: string;
  company: Company;
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
  now: Date;
}): DayReportRow[] {
  const { date, company, checklists, tasks, completions, now } = params;
  const checklistMap = new Map<string, Checklist>();
  for (const c of checklists) checklistMap.set(c.id, c);

  const taskMap = new Map<string, Task>();
  for (const t of tasks) taskMap.set(t.id, t);

  const compByTask = new Map<string, TaskCompletion>();
  for (const c of completions) {
    if (c.store_date === date && !c.undone_at) {
      compByTask.set(c.task_id, c);
    }
  }

  const rows: DayReportRow[] = [];
  const seenTaskIds = new Set<string>();

  // 1. Add completions using stored snapshots (past edits never alter reports)
  for (const comp of compByTask.values()) {
    seenTaskIds.add(comp.task_id);
    const task = taskMap.get(comp.task_id);
    const checklist = task ? checklistMap.get(task.checklist_id) : undefined;
    const status = statusFor({
      scheduledTime: comp.scheduled_time_snapshot,
      targetStoreDate: date,
      company,
      completion: comp,
      now,
    });
    rows.push({
      key: comp.id,
      checklistId: checklist?.id || 'other',
      checklistName: checklist?.name || 'Checklist',
      title: comp.task_title_snapshot,
      scheduledTime: comp.scheduled_time_snapshot,
      status,
      completion: comp,
    });
  }

  // 2. Add uncompleted due tasks
  for (const task of tasks) {
    if (seenTaskIds.has(task.id)) continue;
    const checklist = checklistMap.get(task.checklist_id);
    if (!checklist || !checklist.is_active) continue;
    if (!isDue(task, date, company)) continue;

    const status = statusFor({
      scheduledTime: task.scheduled_time,
      targetStoreDate: date,
      company,
      completion: null,
      now,
    });
    rows.push({
      key: `${date}-${task.id}`,
      checklistId: checklist.id,
      checklistName: checklist.name,
      title: task.title,
      scheduledTime: task.scheduled_time,
      status,
      completion: null,
    });
  }

  rows.sort(
    (a, b) =>
      parseTimeToStoreMinutes(a.scheduledTime, company.day_cutoff_hours) -
      parseTimeToStoreMinutes(b.scheduledTime, company.day_cutoff_hours)
  );

  return rows;
}

function diffDaysInclusive(fromDate: string, toDate: string): number {
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / 86_400_000) + 1;
}

export function AdminReportsTab({
  company,
  todayStoreDate,
  now,
}: {
  company: Company;
  todayStoreDate: string;
  now: Date;
}) {
  const { pushToast } = useToast();
  const [selectedDate, setSelectedDate] = useState(todayStoreDate);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dayCompletions, setDayCompletions] = useState<TaskCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUndoId, setBusyUndoId] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ path: string; title: string } | null>(
    null
  );

  // Export range state (default last 7 days)
  const [fromDate, setFromDate] = useState(() => shiftIsoDate(todayStoreDate, -6));
  const [toDate, setToDate] = useState(todayStoreDate);
  const [exporting, setExporting] = useState<'csv' | 'excel' | 'pdf' | null>(null);

  const loadDay = useCallback(async () => {
    if (!selectedDate) return;
    setLoading(true);
    setError(null);
    try {
      const board = await fetchBoardData(company.id, selectedDate, true);
      setChecklists(board.checklists);
      setTasks(board.tasks);
      setDayCompletions(board.completions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load daily report.');
    } finally {
      setLoading(false);
    }
  }, [company.id, selectedDate]);

  useEffect(() => {
    loadDay();
  }, [loadDay]);

  const rowsByChecklist = useMemo(() => {
    const allRows = buildRowsForDate({
      date: selectedDate,
      company,
      checklists,
      tasks,
      completions: dayCompletions,
      now,
    });
    const groups = new Map<string, { name: string; rows: DayReportRow[] }>();
    for (const c of checklists) {
      const rows = allRows.filter((r) => r.checklistId === c.id);
      if (rows.length > 0 || c.is_active) {
        groups.set(c.id, { name: c.name, rows });
      }
    }
    const otherRows = allRows.filter((r) => !groups.has(r.checklistId));
    if (otherRows.length > 0) {
      groups.set('other', { name: 'Other', rows: otherRows });
    }
    return [...groups.entries()];
  }, [selectedDate, company, checklists, tasks, dayCompletions, now]);

  const handleUndo = async (comp: TaskCompletion) => {
    setBusyUndoId(comp.id);
    try {
      await undoCompletion(comp.id);
      await loadDay();
      pushToast({ tone: 'info', message: `Undid "${comp.task_title_snapshot}".` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not undo check-off.',
      });
    } finally {
      setBusyUndoId(null);
    }
  };

  const buildRangeExportRows = async (): Promise<ReportExportRow[] | null> => {
    if (!fromDate || !toDate) {
      pushToast({ tone: 'error', message: 'Choose both From and To dates.' });
      return null;
    }
    if (fromDate > toDate) {
      pushToast({ tone: 'error', message: 'From date must be on or before To date.' });
      return null;
    }
    if (toDate > todayStoreDate) {
      pushToast({ tone: 'error', message: 'Future dates cannot be included in exports.' });
      return null;
    }
    const totalDays = diffDaysInclusive(fromDate, toDate);
    if (totalDays > 62) {
      pushToast({
        tone: 'error',
        message: 'Export range cannot exceed 62 days. Select a shorter range.',
      });
      return null;
    }

    const [board, rangeCompletions] = await Promise.all([
      fetchBoardData(company.id, todayStoreDate, true),
      fetchCompletionsRange(company.id, fromDate, toDate),
    ]);

    const exportRows: ReportExportRow[] = [];
    for (let i = 0; i < totalDays; i++) {
      const dateStr = shiftIsoDate(fromDate, i);
      const dayComps = rangeCompletions.filter((c) => c.store_date === dateStr);
      const dayRows = buildRowsForDate({
        date: dateStr,
        company,
        checklists: board.checklists,
        tasks: board.tasks,
        completions: dayComps,
        now,
      });

      for (const r of dayRows) {
        exportRows.push({
          date: dateStr,
          checklist: r.checklistName,
          task: r.title,
          scheduled: formatScheduledTime(r.scheduledTime),
          status: r.status,
          doneBy: r.completion?.completed_by_name_snapshot || '',
          doneAt: r.completion
            ? formatTimestampInTz(r.completion.completed_at, company.timezone)
            : '',
          minutesAfter: r.completion ? r.completion.minutes_after_scheduled : '',
          note: r.completion?.note || '',
          hasPhoto: Boolean(r.completion?.photo_path),
        });
      }
    }

    return exportRows;
  };

  const handleExportCsv = async () => {
    setExporting('csv');
    try {
      const rows = await buildRangeExportRows();
      if (!rows) return;
      const csv = buildCsvReport(rows);
      downloadCsv(`store-sop-${fromDate}-to-${toDate}.csv`, csv);
      pushToast({ tone: 'success', message: `Exported ${rows.length} rows to CSV.` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'CSV export failed.',
      });
    } finally {
      setExporting(null);
    }
  };

  const handleExportExcel = async () => {
    setExporting('excel');
    try {
      const rows = await buildRangeExportRows();
      if (!rows) return;
      await exportExcelReport({ fromDate, toDate, rows });
      pushToast({ tone: 'success', message: `Exported ${rows.length} rows to Excel.` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Excel export failed.',
      });
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      const rows = await buildRangeExportRows();
      if (!rows) return;
      await exportPdfReport({
        companyName: company.name,
        fromDate,
        toDate,
        rows,
      });
      pushToast({ tone: 'success', message: `Exported ${rows.length} rows to PDF.` });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'PDF export failed.',
      });
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <TimezoneBanner timezone={company.timezone} now={now} />

      <Card padding="lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
              Export range
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Up to 62 days (past &amp; today only). CSV &amp; Excel keep all languages; PDF replaces non-Latin scripts with &ldquo;?&rdquo;.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
            <div>
              <label
                htmlFor="export-from"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                From
              </label>
              <input
                id="export-from"
                type="date"
                max={todayStoreDate}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1 w-full sm:w-auto min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="export-to"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                To
              </label>
              <input
                id="export-to"
                type="date"
                max={todayStoreDate}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1 w-full sm:w-auto min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
              />
            </div>

            <Button
              variant="secondary"
              onClick={handleExportCsv}
              loading={exporting === 'csv'}
              disabled={exporting !== null}
              className="w-full sm:w-auto"
            >
              <FileSpreadsheet className="h-4 w-4" />
              CSV
            </Button>

            <Button
              variant="secondary"
              onClick={handleExportExcel}
              loading={exporting === 'excel'}
              disabled={exporting !== null}
              className="w-full sm:w-auto"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel
            </Button>

            <Button
              variant="primary"
              onClick={handleExportPdf}
              loading={exporting === 'pdf'}
              disabled={exporting !== null}
              className="w-full sm:w-auto"
            >
              <FileText className="h-4 w-4" />
              PDF
            </Button>
          </div>
        </div>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <Calendar className="h-5 w-5 text-[#E8A317]" />
          <h2 className="font-display text-xl font-semibold text-[var(--text-ink)]">
            Daily log
          </h2>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <label
            htmlFor="report-date-picker"
            className="text-sm font-medium text-[var(--text-muted)] shrink-0"
          >
            Store date
          </label>
          <input
            id="report-date-picker"
            type="date"
            max={todayStoreDate}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums"
          />
        </div>
      </div>

      {loading ? (
        <div className="card-surface flex h-64 items-center justify-center">
          <AppLoader label="Loading report..." />
        </div>
      ) : error ? (
        <EmptyState
          icon={<Download className="h-6 w-6" />}
          title="Couldn't load report"
          description={error}
          action={<Button onClick={loadDay}>Retry</Button>}
        />
      ) : rowsByChecklist.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-6 w-6" />}
          title="No tasks on this date"
          description="Choose another store date or add scheduled tasks in the Tasks tab."
        />
      ) : (
        <div className="space-y-5">
          {rowsByChecklist.map(([id, group]) => (
            <Card key={id} padding="none" className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-line)] px-4 sm:px-5 py-4">
                <h3 className="font-display text-lg font-semibold text-[var(--text-ink)]">
                  {group.name}
                </h3>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {group.rows.length} tasks
                </span>
              </div>

              {group.rows.length === 0 ? (
                <div className="px-4 sm:px-5 py-6 text-sm text-[var(--text-muted)]">
                  No tasks scheduled in {group.name} on {selectedDate}.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-line)]">
                  {group.rows.map((row) => (
                    <li
                      key={row.key}
                      className="flex flex-col gap-3 px-4 sm:px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <StatusIconCircle status={row.status} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                              {formatScheduledTime(row.scheduledTime)}
                            </span>
                            <StatusPill
                              status={row.status}
                              minutesLateCount={minutesLate(row.completion)}
                            />
                          </div>
                          <p className="mt-0.5 text-sm font-medium text-[var(--text-ink)]">
                            {row.title}
                          </p>
                          {row.completion ? (
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {row.completion.completed_by_name_snapshot} at{' '}
                              <span className="tabular-nums">
                                {formatTimestampInTz(
                                  row.completion.completed_at,
                                  company.timezone
                                )}{' '}
                                <span className="opacity-75">
                                  {formatTimezoneShort(
                                    company.timezone,
                                    new Date(row.completion.completed_at)
                                  )}
                                </span>
                              </span>
                              {row.completion.note ? ` · "${row.completion.note}"` : ''}
                            </p>
                          ) : (
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              Not marked done
                            </p>
                          )}
                        </div>
                      </div>

                      {row.completion && (
                        <div className="flex items-center gap-2 shrink-0">
                          {row.completion.photo_path && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setPreviewPhoto({
                                  path: row.completion!.photo_path!,
                                  title: row.title,
                                })
                              }
                            >
                              <Camera className="h-3.5 w-3.5" />
                              Photo
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            loading={busyUndoId === row.completion.id}
                            onClick={() => handleUndo(row.completion!)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Undo
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}

      <PhotoPreviewDialog
        photoPath={previewPhoto?.path ?? null}
        title={previewPhoto?.title}
        onClose={() => setPreviewPhoto(null)}
      />
    </div>
  );
}
