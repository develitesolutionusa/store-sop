import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Download,
  Filter,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { AppLoader } from '@/src/components/ui/loader';
import { fetchBoardData, undoCompletion } from '@/src/api/board';
import { fetchCompanyEmployees } from '@/src/api/employees';
import { fetchCompletionsRange } from '@/src/api/reports';
import { buildEmployeeSummaries } from '@/src/lib/employee-summary';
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
  secondsLate,
  parseTimeToStoreMinutes,
  shiftIsoDate,
  statusFor,
} from '@/src/lib/time';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { StatusIconCircle, StatusPill } from '@/src/components/ui/status-badge';
import { EmptyState } from '@/src/components/ui/empty-state';
import { PhotoPreviewDialog } from '@/src/components/ui/photo-preview-dialog';
import { ProgressBar } from '@/src/components/ui/progress-bar';
import { TimezoneBanner } from '@/src/components/ui/timezone-bar';
import { useToast } from '@/src/components/ui/toast';
import type {
  Checklist,
  Company,
  Profile,
  Task,
  TaskCompletion,
  TaskStatus,
} from '@/src/types/domain';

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

  // Export & employee summary range state (default last 7 days)
  const [fromDate, setFromDate] = useState(() => shiftIsoDate(todayStoreDate, -6));
  const [toDate, setToDate] = useState(todayStoreDate);
  const [filterEmployeeId, setFilterEmployeeId] = useState<string>('all');
  const [filterChecklistId, setFilterChecklistId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TaskStatus>('all');
  const [exportFormat, setExportFormat] = useState<'csv' | 'excel' | 'pdf'>('pdf');
  const [exporting, setExporting] = useState<'csv' | 'excel' | 'pdf' | null>(null);
  const prevTodayRef = useRef(todayStoreDate);

  // Employee-wise summary state
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [rangeCompletions, setRangeCompletions] = useState<TaskCompletion[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  useEffect(() => {
    const prevToday = prevTodayRef.current;
    if (!todayStoreDate || prevToday === todayStoreDate) return;
    prevTodayRef.current = todayStoreDate;
    setSelectedDate((curr) => (curr === prevToday || curr > todayStoreDate ? todayStoreDate : curr));
    setToDate((curr) => (curr === prevToday || curr > todayStoreDate ? todayStoreDate : curr));
    setFromDate((curr) => (curr > todayStoreDate ? todayStoreDate : curr));
  }, [todayStoreDate]);

  const rangeValidationError = useMemo(() => {
    if (!fromDate || !toDate) return 'Choose both From and To dates.';
    if (fromDate > toDate) return 'From date must be on or before To date.';
    if (toDate > todayStoreDate) return 'Future dates cannot be included.';
    if (diffDaysInclusive(fromDate, toDate) > 62) {
      return 'Range cannot exceed 62 days. Select a shorter range.';
    }
    return null;
  }, [fromDate, toDate, todayStoreDate]);

  const loadSummary = useCallback(async () => {
    if (rangeValidationError) {
      setSummaryLoading(false);
      setSummaryError(null);
      return;
    }
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const [emps, comps] = await Promise.all([
        fetchCompanyEmployees(company.id),
        fetchCompletionsRange(company.id, fromDate, toDate),
      ]);
      setEmployees(emps);
      setRangeCompletions(comps);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Could not load employee summary.'
      );
    } finally {
      setSummaryLoading(false);
    }
  }, [company.id, fromDate, toDate, rangeValidationError]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const employeeSummaries = useMemo(
    () =>
      buildEmployeeSummaries({
        employees,
        completions: rangeCompletions,
        graceMinutes: company.grace_minutes,
      }),
    [employees, rangeCompletions, company.grace_minutes]
  );

  const summaryTotalCheckoffs = useMemo(
    () => employeeSummaries.reduce((sum, row) => sum + row.total, 0),
    [employeeSummaries]
  );

  const applyPreset = (days: number) => {
    setToDate(todayStoreDate);
    setFromDate(days <= 1 ? todayStoreDate : shiftIsoDate(todayStoreDate, -(days - 1)));
  };

  const hasExportFilters =
    filterEmployeeId !== 'all' || filterChecklistId !== 'all' || filterStatus !== 'all';

  const resetExportFilters = () => {
    setFilterEmployeeId('all');
    setFilterChecklistId('all');
    setFilterStatus('all');
  };

  const collectRangeRows = useCallback(
    (
      rangeFrom: string,
      rangeTo: string,
      boardChecklists: Checklist[],
      boardTasks: Task[],
      completions: TaskCompletion[]
    ): DayReportRow[] => {
      const totalDays = diffDaysInclusive(rangeFrom, rangeTo);
      const rows: DayReportRow[] = [];
      for (let i = 0; i < totalDays; i++) {
        const dateStr = shiftIsoDate(rangeFrom, i);
        const dayComps = completions.filter((c) => c.store_date === dateStr);
        rows.push(
          ...buildRowsForDate({
            date: dateStr,
            company,
            checklists: boardChecklists,
            tasks: boardTasks,
            completions: dayComps,
            now,
          })
        );
      }
      return rows;
    },
    [company, now]
  );

  const applyExportFilters = useCallback(
    (rows: DayReportRow[]) =>
      rows.filter((r) => {
        if (filterChecklistId !== 'all' && r.checklistId !== filterChecklistId) {
          return false;
        }
        if (filterStatus !== 'all' && r.status !== filterStatus) {
          return false;
        }
        if (
          filterEmployeeId !== 'all' &&
          r.completion?.completed_by !== filterEmployeeId
        ) {
          return false;
        }
        return true;
      }),
    [filterChecklistId, filterStatus, filterEmployeeId]
  );

  const describeEmptyFilterMatch = useCallback(
    (allRangeRows: DayReportRow[]): string => {
      if (!hasExportFilters) {
        return 'No tasks were scheduled in the selected date range.';
      }
      const employeeRows =
        filterEmployeeId !== 'all'
          ? allRangeRows.filter((r) => r.completion?.completed_by === filterEmployeeId)
          : allRangeRows;
      const empStatusRows =
        filterStatus !== 'all'
          ? employeeRows.filter((r) => r.status === filterStatus)
          : employeeRows;
      if (filterChecklistId !== 'all' && empStatusRows.length > 0) {
        const otherChecklists = [...new Set(empStatusRows.map((r) => r.checklistName))];
        return `0 matching rows here — found ${empStatusRows.length} in ${otherChecklists.join(', ')}.`;
      }
      if (filterStatus !== 'all' && employeeRows.length > 0) {
        const labelFor = (s: TaskStatus) =>
          s === 'on_time' ? 'On Time' : s === 'late' ? 'Late' : s === 'missed' ? 'Missed' : 'Pending';
        const otherStatuses = [...new Set(employeeRows.map((r) => labelFor(r.status)))];
        return `0 matching rows here — found ${employeeRows.length} with status ${otherStatuses.join(', ')}.`;
      }
      return 'No rows match your current export filters.';
    },
    [hasExportFilters, filterEmployeeId, filterChecklistId, filterStatus]
  );

  const exportPreview = useMemo(() => {
    if (rangeValidationError || summaryLoading || loading || summaryError) {
      return null;
    }
    const allRangeRows = collectRangeRows(
      fromDate,
      toDate,
      checklists,
      tasks,
      rangeCompletions
    );
    const matched = applyExportFilters(allRangeRows);
    return {
      count: matched.length,
      emptyHint: matched.length === 0 ? describeEmptyFilterMatch(allRangeRows) : null,
    };
  }, [
    rangeValidationError,
    summaryLoading,
    loading,
    summaryError,
    fromDate,
    toDate,
    checklists,
    tasks,
    rangeCompletions,
    collectRangeRows,
    applyExportFilters,
    describeEmptyFilterMatch,
  ]);

  const employeeFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const emp of employees) {
      map.set(emp.id, emp.full_name);
    }
    for (const c of rangeCompletions) {
      if (!map.has(c.completed_by) && c.completed_by_name_snapshot) {
        map.set(c.completed_by, c.completed_by_name_snapshot);
      }
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [employees, rangeCompletions]);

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
      if (comp.store_date >= fromDate && comp.store_date <= toDate) {
        await loadSummary();
      }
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
    const allRangeRows: Array<{ dateStr: string; row: DayReportRow }> = [];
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
      for (const row of dayRows) {
        allRangeRows.push({ dateStr, row });
      }
    }

    const filteredRows = new Set(applyExportFilters(allRangeRows.map((x) => x.row)));
    for (const { dateStr, row: r } of allRangeRows) {
      if (!filteredRows.has(r)) continue;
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

    if (exportRows.length === 0) {
      pushToast({
        tone: 'info',
        message: describeEmptyFilterMatch(allRangeRows.map((x) => x.row)),
      });
      return null;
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

  const handleExport = () => {
    if (exportFormat === 'csv') {
      void handleExportCsv();
    } else if (exportFormat === 'excel') {
      void handleExportExcel();
    } else {
      void handleExportPdf();
    }
  };

  return (
    <div className="space-y-6">
      <TimezoneBanner timezone={company.timezone} now={now} />

      <Card padding="none" className="overflow-hidden">
        {/* 1. Header & Date Range */}
        <div className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
                Export Report
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Choose date range and export preferences.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:shrink-0">
              {[
                { label: 'Today', days: 1 },
                { label: '7 Days', days: 7 },
                { label: '30 Days', days: 30 },
              ].map((preset) => {
                const expectedFrom =
                  preset.days <= 1
                    ? todayStoreDate
                    : shiftIsoDate(todayStoreDate, -(preset.days - 1));
                const active = toDate === todayStoreDate && fromDate === expectedFrom;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => applyPreset(preset.days)}
                    className={`min-h-[38px] rounded-[10px] border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#E8A317] bg-[#E8A317] text-[#10303A]'
                        : 'border-[var(--border-line)] bg-[var(--bg-secondary)] text-[var(--text-ink)] hover:border-[#E8A317]/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-[520px]">
            <div>
              <label
                htmlFor="export-from"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                From Date
              </label>
              <input
                id="export-from"
                type="date"
                max={todayStoreDate}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1.5 h-[42px] w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums transition-colors focus:border-[#E8A317] focus:outline-none focus:ring-2 focus:ring-[#E8A317]/20"
              />
            </div>

            <div>
              <label
                htmlFor="export-to"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                To Date
              </label>
              <input
                id="export-to"
                type="date"
                max={todayStoreDate}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1.5 h-[42px] w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] tabular-nums transition-colors focus:border-[#E8A317] focus:outline-none focus:ring-2 focus:ring-[#E8A317]/20"
              />
            </div>
          </div>
          <p className="mt-2.5 text-xs text-[var(--text-muted)]">
            Up to 62 days (past &amp; today only).
          </p>
        </div>

        {/* 2. Export Filters */}
        <div className="border-t border-[var(--border-line)] p-5 sm:p-6">
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-[#E8A317]" />
              <h3 className="text-sm font-semibold text-[var(--text-ink)]">
                Export Filters
              </h3>
            </div>
            <button
              type="button"
              disabled={!hasExportFilters}
              onClick={resetExportFilters}
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1 text-xs font-semibold transition-colors ${
                hasExportFilters
                  ? 'text-[#E8A317] hover:bg-[#E8A317]/10'
                  : 'cursor-not-allowed text-[var(--text-muted)] opacity-50'
              }`}
            >
              <X className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="export-employee"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Employee
              </label>
              <select
                id="export-employee"
                value={filterEmployeeId}
                onChange={(e) => setFilterEmployeeId(e.target.value)}
                className="mt-1.5 h-[42px] w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] transition-colors focus:border-[#E8A317] focus:outline-none focus:ring-2 focus:ring-[#E8A317]/20"
              >
                <option value="all">All Employees</option>
                {employeeFilterOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="export-checklist"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Checklist
              </label>
              <select
                id="export-checklist"
                value={filterChecklistId}
                onChange={(e) => setFilterChecklistId(e.target.value)}
                className="mt-1.5 h-[42px] w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] transition-colors focus:border-[#E8A317] focus:outline-none focus:ring-2 focus:ring-[#E8A317]/20"
              >
                <option value="all">All Checklists</option>
                {checklists.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="export-status"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Status
              </label>
              <select
                id="export-status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | TaskStatus)}
                className="mt-1.5 h-[42px] w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] transition-colors focus:border-[#E8A317] focus:outline-none focus:ring-2 focus:ring-[#E8A317]/20"
              >
                <option value="all">All Statuses</option>
                <option value="on_time">On Time</option>
                <option value="late">Late</option>
                <option value="missed">Missed</option>
                <option value="pending">Pending</option>
              </select>
            </div>
          </div>
        </div>

        {/* 3. Export Options */}
        <div className="border-t border-[var(--border-line)] p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[var(--text-ink)]">
                Export Options
              </h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                CSV &amp; Excel keep all languages; PDF uses standard Latin fonts.
              </p>
              {exportPreview && (
                <p
                  className={`mt-1.5 text-xs font-medium tabular-nums ${
                    exportPreview.count === 0 ? 'text-[#D9822B]' : 'text-[#2F8F5B]'
                  }`}
                >
                  {exportPreview.count === 0
                    ? exportPreview.emptyHint
                    : `${exportPreview.count} row${exportPreview.count === 1 ? '' : 's'} ready to export`}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:shrink-0">
              <div className="w-full sm:w-[160px]">
                <label
                  htmlFor="export-format"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Export Format
                </label>
                <select
                  id="export-format"
                  value={exportFormat}
                  onChange={(e) =>
                    setExportFormat(e.target.value as 'csv' | 'excel' | 'pdf')
                  }
                  className="mt-1.5 h-[42px] w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm font-medium text-[var(--text-ink)] transition-colors focus:border-[#E8A317] focus:outline-none focus:ring-2 focus:ring-[#E8A317]/20"
                >
                  <option value="csv">CSV</option>
                  <option value="excel">Excel</option>
                  <option value="pdf">PDF</option>
                </select>
              </div>

              <Button
                variant="primary"
                onClick={handleExport}
                loading={exporting !== null}
                disabled={exporting !== null}
                className="h-[42px] min-h-[42px] w-full sm:w-auto sm:min-w-[132px]"
              >
                <Download className="h-4 w-4" />
                Export
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-1 border-b border-[var(--border-line)] px-4 sm:px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-[#E8A317]" />
            <h2 className="font-display text-lg font-semibold text-[var(--text-ink)]">
              Employee summary
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            {fromDate} to {toDate}
            {!rangeValidationError && !summaryLoading && !summaryError
              ? ` · ${employeeSummaries.length} staff · ${summaryTotalCheckoffs} check-offs`
              : ''}
          </span>
        </div>

        {rangeValidationError ? (
          <div className="px-4 sm:px-5 py-6 text-sm text-[var(--text-muted)]">
            {rangeValidationError}
          </div>
        ) : summaryLoading ? (
          <div className="flex h-36 items-center justify-center">
            <AppLoader label="Loading employee summary..." />
          </div>
        ) : summaryError ? (
          <div className="flex flex-col items-start gap-3 px-4 sm:px-5 py-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#C0392B]">{summaryError}</p>
            <Button variant="secondary" size="sm" onClick={loadSummary}>
              Retry
            </Button>
          </div>
        ) : employeeSummaries.length === 0 ? (
          <div className="px-4 sm:px-5 py-6 text-sm text-[var(--text-muted)]">
            No employees or check-offs found in this date range.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-line)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-3 py-3 text-right">Done</th>
                    <th className="px-3 py-3 text-right">On time</th>
                    <th className="px-3 py-3 text-right">Late</th>
                    <th className="px-3 py-3 w-44">On-time %</th>
                    <th className="px-3 py-3 text-right">Avg late</th>
                    <th className="px-3 py-3 text-right">Days</th>
                    <th className="px-5 py-3 text-right">Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {employeeSummaries.map((row) => (
                    <tr key={row.userId} className="hover:bg-[var(--bg-secondary)]/40">
                      <td className="px-5 py-3.5 font-medium text-[var(--text-ink)]">
                        <span>{row.name}</span>
                        {!row.isActive && (
                          <span className="ml-2 rounded-md bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-[var(--text-ink)]">
                        {row.total}
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-[#2F8F5B] font-medium">
                        {row.onTime}
                      </td>
                      <td
                        className={`px-3 py-3.5 text-right tabular-nums font-medium ${
                          row.late > 0 ? 'text-[#D9822B]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {row.late}
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1">
                            <ProgressBar done={row.onTime} total={row.total} />
                          </div>
                          <span
                            className={`w-10 text-right text-xs font-semibold tabular-nums ${
                              row.onTimePct === null
                                ? 'text-[var(--text-muted)]'
                                : row.onTimePct >= 85
                                  ? 'text-[#2F8F5B]'
                                  : 'text-[#D9822B]'
                            }`}
                          >
                            {row.onTimePct === null ? '—' : `${row.onTimePct}%`}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-[var(--text-muted)]">
                        {row.avgLateMinutes === null ? '—' : `${row.avgLateMinutes}m`}
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-[var(--text-muted)]">
                        {row.daysActive}
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs tabular-nums text-[var(--text-muted)]">
                        {row.photos} photo{row.photos === 1 ? '' : 's'} · {row.notes} note
                        {row.notes === 1 ? '' : 's'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-[var(--border-line)] md:hidden">
              {employeeSummaries.map((row) => (
                <li key={row.userId} className="space-y-2.5 px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-medium text-sm text-[var(--text-ink)]">
                        {row.name}
                      </span>
                      {!row.isActive && (
                        <span className="ml-2 rounded-md bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                          Inactive
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        row.onTimePct === null
                          ? 'text-[var(--text-muted)]'
                          : row.onTimePct >= 85
                            ? 'text-[#2F8F5B]'
                            : 'text-[#D9822B]'
                      }`}
                    >
                      {row.onTimePct === null ? 'No activity' : `${row.onTimePct}% on time`}
                    </span>
                  </div>
                  <ProgressBar done={row.onTime} total={row.total} />
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">Done</p>
                      <p className="text-sm font-semibold tabular-nums text-[var(--text-ink)]">
                        {row.total}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">On time</p>
                      <p className="text-sm font-semibold tabular-nums text-[#2F8F5B]">
                        {row.onTime}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">Late</p>
                      <p
                        className={`text-sm font-semibold tabular-nums ${
                          row.late > 0 ? 'text-[#D9822B]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {row.late}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">Days</p>
                      <p className="text-sm font-semibold tabular-nums text-[var(--text-ink)]">
                        {row.daysActive}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {row.avgLateMinutes !== null ? `Avg late: ${row.avgLateMinutes}m · ` : ''}
                    {row.photos} photo{row.photos === 1 ? '' : 's'} · {row.notes} note
                    {row.notes === 1 ? '' : 's'}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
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
                              secondsLateCount={secondsLate(row.completion, {
                                timezone: company.timezone,
                                dayCutoffHours: company.day_cutoff_hours,
                              })}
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
