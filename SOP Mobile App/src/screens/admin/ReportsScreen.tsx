import {
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Users,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { fetchBoardData } from '../../api/board';
import { fetchCompanyEmployees } from '../../api/employees';
import { fetchCompletionsRange } from '../../api/reports';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { AppLoader } from '../../components/ui/AppLoader';
import { showToast } from '../../components/ui/AppToast';
import { CalendarModal } from '../../components/ui/CalendarModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { PhotoPreviewModal } from '../../components/ui/PhotoPreviewModal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TimezoneBanner } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
import { buildEmployeeSummaries } from '../../lib/employee-summary';
import {
  shareCsvReport,
  shareExcelReport,
  sharePdfReport,
  type ExportMode,
  type ExportResult,
  type ReportExportRow,
} from '../../lib/export';
import {
  formatScheduledTime,
  formatTimestampInTz,
  formatTimezoneShort,
  isDue,
  secondsLate,
  parseTimeToStoreMinutes,
  shiftIsoDate,
  statusFor,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type {
  Checklist,
  Company,
  Profile,
  Task,
  TaskCompletion,
  TaskStatus,
} from '../../types/domain';

type CalendarTarget = 'daily' | 'from' | 'to' | null;
type ExportFormat = 'csv' | 'excel' | 'pdf';
type PickerTarget = 'employee' | 'checklist' | 'status' | 'format' | null;

interface PickerOption {
  value: string;
  label: string;
}

interface ExportCandidateRow {
  checklistId: string;
  completedBy: string | null;
  exportRow: ReportExportRow;
}

const STATUS_OPTIONS: PickerOption[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'on_time', label: 'On Time' },
  { value: 'late', label: 'Late' },
  { value: 'missed', label: 'Missed' },
  { value: 'pending', label: 'Pending' },
];

const FORMAT_OPTIONS: PickerOption[] = [
  { value: 'csv', label: 'CSV' },
  { value: 'excel', label: 'Excel' },
  { value: 'pdf', label: 'PDF' },
];

function diffDaysInclusive(fromDate: string, toDate: string): number {
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / 86_400_000) + 1;
}

function buildRowsForDate(params: {
  date: string;
  company: Company;
  checklists: Checklist[];
  tasks: Task[];
  completions: TaskCompletion[];
  now: Date;
}): ExportCandidateRow[] {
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

  const rows: Array<{ scheduledTime: string; candidate: ExportCandidateRow }> = [];
  const seenTaskIds = new Set<string>();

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
      scheduledTime: comp.scheduled_time_snapshot,
      candidate: {
        checklistId: checklist?.id || 'other',
        completedBy: comp.completed_by,
        exportRow: {
          date,
          checklist: checklist?.name || 'Checklist',
          task: comp.task_title_snapshot,
          scheduled: formatScheduledTime(comp.scheduled_time_snapshot),
          status,
          doneBy: comp.completed_by_name_snapshot || '',
          doneAt: formatTimestampInTz(comp.completed_at, company.timezone),
          minutesAfter: comp.minutes_after_scheduled,
          note: comp.note || '',
          hasPhoto: Boolean(comp.photo_path),
        },
      },
    });
  }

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
      scheduledTime: task.scheduled_time,
      candidate: {
        checklistId: checklist.id,
        completedBy: null,
        exportRow: {
          date,
          checklist: checklist.name,
          task: task.title,
          scheduled: formatScheduledTime(task.scheduled_time),
          status,
          doneBy: '',
          doneAt: '',
          minutesAfter: '',
          note: '',
          hasPhoto: false,
        },
      },
    });
  }

  rows.sort(
    (a, b) =>
      parseTimeToStoreMinutes(a.scheduledTime, company.day_cutoff_hours) -
      parseTimeToStoreMinutes(b.scheduledTime, company.day_cutoff_hours)
  );
  return rows.map((r) => r.candidate);
}

export function ReportsScreen({
  company,
  todayStoreDate,
  now,
}: {
  company: Company;
  todayStoreDate: string;
  now: Date;
}) {
  const { colors } = useTheme();
  const [selectedDate, setSelectedDate] = useState(todayStoreDate);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [completions, setCompletions] = useState<TaskCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ path: string; title: string } | null>(null);

  // Calendar & export range state
  const [calendarTarget, setCalendarTarget] = useState<CalendarTarget>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [fromDate, setFromDate] = useState(() => shiftIsoDate(todayStoreDate, -6));
  const [toDate, setToDate] = useState(todayStoreDate);
  const [exportMode, setExportMode] = useState<ExportMode>('download');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('pdf');
  const [filterEmployeeId, setFilterEmployeeId] = useState<string>('all');
  const [filterChecklistId, setFilterChecklistId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TaskStatus>('all');
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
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

  const load = useCallback(
    async (isPull = false) => {
      if (!selectedDate) return;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetchBoardData(company.id, selectedDate, true);
        setChecklists(res.checklists);
        setTasks(res.tasks);
        setCompletions(res.completions);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load daily report.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [company.id, selectedDate]
  );

  useEffect(() => {
    load(false);
  }, [load]);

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

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([load(true), loadSummary()]);
  }, [load, loadSummary]);

  const hasExportFilters =
    filterEmployeeId !== 'all' || filterChecklistId !== 'all' || filterStatus !== 'all';

  const resetExportFilters = () => {
    setFilterEmployeeId('all');
    setFilterChecklistId('all');
    setFilterStatus('all');
  };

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

  const collectRangeRows = useCallback(
    (
      rangeFrom: string,
      rangeTo: string,
      boardChecklists: Checklist[],
      boardTasks: Task[],
      comps: TaskCompletion[]
    ): ExportCandidateRow[] => {
      const totalDays = diffDaysInclusive(rangeFrom, rangeTo);
      const out: ExportCandidateRow[] = [];
      for (let i = 0; i < totalDays; i++) {
        const dateStr = shiftIsoDate(rangeFrom, i);
        const dayComps = comps.filter((c) => c.store_date === dateStr);
        out.push(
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
      return out;
    },
    [company, now]
  );

  const applyExportFilters = useCallback(
    (rows: ExportCandidateRow[]) =>
      rows.filter((r) => {
        if (filterChecklistId !== 'all' && r.checklistId !== filterChecklistId) {
          return false;
        }
        if (filterStatus !== 'all' && r.exportRow.status !== filterStatus) {
          return false;
        }
        if (filterEmployeeId !== 'all' && r.completedBy !== filterEmployeeId) {
          return false;
        }
        return true;
      }),
    [filterChecklistId, filterStatus, filterEmployeeId]
  );

  const describeEmptyFilterMatch = useCallback(
    (allRangeRows: ExportCandidateRow[]): string => {
      if (!hasExportFilters) {
        return 'No tasks were scheduled in the selected date range.';
      }
      const employeeRows =
        filterEmployeeId !== 'all'
          ? allRangeRows.filter((r) => r.completedBy === filterEmployeeId)
          : allRangeRows;
      const empStatusRows =
        filterStatus !== 'all'
          ? employeeRows.filter((r) => r.exportRow.status === filterStatus)
          : employeeRows;
      if (filterChecklistId !== 'all' && empStatusRows.length > 0) {
        const otherChecklists = [...new Set(empStatusRows.map((r) => r.exportRow.checklist))];
        return `0 matching rows here — found ${empStatusRows.length} in ${otherChecklists.join(', ')}.`;
      }
      if (filterStatus !== 'all' && employeeRows.length > 0) {
        const labelFor = (s: TaskStatus) =>
          s === 'on_time'
            ? 'On Time'
            : s === 'late'
              ? 'Late'
              : s === 'missed'
                ? 'Missed'
                : 'Pending';
        const otherStatuses = [...new Set(employeeRows.map((r) => labelFor(r.exportRow.status)))];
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

  const buildRangeExportRows = async (): Promise<{
    rows: ReportExportRow[];
    emptyMessage: string;
  } | null> => {
    if (fromDate > toDate) {
      showToast.error('Invalid dates', 'From date must be on or before To date.');
      return null;
    }
    if (toDate > todayStoreDate) {
      showToast.error('Invalid dates', 'Future dates cannot be included in exports.');
      return null;
    }
    const totalDays = diffDaysInclusive(fromDate, toDate);
    if (totalDays > 62) {
      showToast.error('Range too long', 'Export range cannot exceed 62 days.');
      return null;
    }

    const [board, comps] = await Promise.all([
      fetchBoardData(company.id, todayStoreDate, true),
      fetchCompletionsRange(company.id, fromDate, toDate),
    ]);

    const allRangeRows = collectRangeRows(
      fromDate,
      toDate,
      board.checklists,
      board.tasks,
      comps
    );
    const filtered = applyExportFilters(allRangeRows);
    return {
      rows: filtered.map((r) => r.exportRow),
      emptyMessage: describeEmptyFilterMatch(allRangeRows),
    };
  };

  const handleExport = async () => {
    const format = exportFormat;
    setExporting(format);
    try {
      const resultData = await buildRangeExportRows();
      if (!resultData) return;
      const { rows: exportRows, emptyMessage } = resultData;
      if (exportRows.length === 0) {
        showToast.info('No data', emptyMessage);
        return;
      }

      const label = format === 'csv' ? 'CSV' : format === 'excel' ? 'Excel' : 'PDF';
      let result: ExportResult;

      if (format === 'csv') {
        result = await shareCsvReport({ fromDate, toDate, rows: exportRows, mode: exportMode });
      } else if (format === 'excel') {
        result = await shareExcelReport({ fromDate, toDate, rows: exportRows, mode: exportMode });
      } else {
        result = await sharePdfReport({
          companyName: company.name,
          fromDate,
          toDate,
          rows: exportRows,
          mode: exportMode,
        });
      }

      if (result.status === 'saved') {
        showToast.success(`${label} downloaded`, `Saved ${result.fileName}`);
      } else if (result.status === 'shared') {
        showToast.success(`${label} ready`, `Prepared ${exportRows.length} rows.`);
      }
    } catch (err) {
      showToast.error(
        'Export failed',
        err instanceof Error ? err.message : 'Could not export report.'
      );
    } finally {
      setExporting(null);
    }
  };

  const applyPreset = (days: number) => {
    setToDate(todayStoreDate);
    setFromDate(days <= 1 ? todayStoreDate : shiftIsoDate(todayStoreDate, -(days - 1)));
  };

  const activeChecklistIds = new Set(checklists.filter((c) => c.is_active).map((c) => c.id));
  const compByTask = new Map<string, TaskCompletion>();
  for (const c of completions) {
    if (!c.undone_at) compByTask.set(c.task_id, c);
  }

  const rows = [
    ...completions
      .filter((c) => !c.undone_at)
      .map((c) => ({
        key: c.id,
        title: c.task_title_snapshot,
        scheduledTime: c.scheduled_time_snapshot,
        comp: c as TaskCompletion | null,
      })),
    ...tasks
      .filter(
        (t) =>
          activeChecklistIds.has(t.checklist_id) &&
          !compByTask.has(t.id) &&
          isDue(t, selectedDate, company)
      )
      .map((t) => ({
        key: `${selectedDate}-${t.id}`,
        title: t.title,
        scheduledTime: t.scheduled_time,
        comp: null as TaskCompletion | null,
      })),
  ].sort(
    (a, b) =>
      parseTimeToStoreMinutes(a.scheduledTime, company.day_cutoff_hours) -
      parseTimeToStoreMinutes(b.scheduledTime, company.day_cutoff_hours)
  );

  const canGoNext = selectedDate < todayStoreDate;

  const calendarSelected =
    calendarTarget === 'from'
      ? fromDate
      : calendarTarget === 'to'
        ? toDate
        : selectedDate;

  const calendarTitle =
    calendarTarget === 'from'
      ? 'Select From date'
      : calendarTarget === 'to'
        ? 'Select To date'
        : 'Pick store date';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefreshAll} tintColor={colors.saffron} />
      }
    >
      <AppCard style={styles.dateBar}>
        <Pressable
          accessibilityLabel="Previous day"
          onPress={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
          style={[styles.navBtn, { backgroundColor: colors.secondary }]}
        >
          <ChevronLeft size={20} color={colors.ink} />
        </Pressable>
        <Pressable
          accessibilityLabel="Open calendar"
          onPress={() => setCalendarTarget('daily')}
          style={[styles.dateCenter, { backgroundColor: colors.secondary }]}
        >
          <Calendar size={16} color={colors.saffron} />
          <Text style={[styles.dateText, { color: colors.ink }]}>{selectedDate}</Text>
          <ChevronDown size={15} color={colors.muted} />
        </Pressable>
        <Pressable
          accessibilityLabel="Next day"
          disabled={!canGoNext}
          onPress={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
          style={[
            styles.navBtn,
            { backgroundColor: colors.secondary, opacity: canGoNext ? 1 : 0.35 },
          ]}
        >
          <ChevronRight size={20} color={colors.ink} />
        </Pressable>
      </AppCard>

      <TimezoneBanner timezone={company.timezone} now={now} />

      <AppCard padded={false}>
        {/* 1. Export Report & Date Range */}
        <View style={styles.exportSection}>
          <View style={styles.exportHeader}>
            <View style={styles.exportHeaderText}>
              <Text style={[styles.heading, { color: colors.ink }]}>Export Report</Text>
              <Text style={[styles.exportDesc, { color: colors.muted }]}>
                Choose date range and export preferences.
              </Text>
            </View>
            <View
              style={[
                styles.modeToggle,
                { backgroundColor: colors.secondary, borderColor: colors.border },
              ]}
            >
              {([
                { key: 'download', label: 'Save' },
                { key: 'share', label: 'Share' },
              ] as const).map((opt) => {
                const active = exportMode === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setExportMode(opt.key)}
                    style={[
                      styles.modeBtn,
                      active && { backgroundColor: colors.saffron },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeText,
                        { color: active ? colors.saffronText : colors.ink },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.presetRow}>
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
                <Pressable
                  key={preset.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => applyPreset(preset.days)}
                  style={[
                    styles.presetBtn,
                    {
                      backgroundColor: active ? colors.saffron : colors.secondary,
                      borderColor: active ? colors.saffron : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      { color: active ? colors.saffronText : colors.ink },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.rangeRow}>
            <View style={styles.rangeField}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>From Date</Text>
              <Pressable
                accessibilityLabel="Choose From date"
                onPress={() => setCalendarTarget('from')}
                style={[
                  styles.selectField,
                  { backgroundColor: colors.paper, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.rangeValue, { color: colors.ink }]} numberOfLines={1}>
                  {fromDate}
                </Text>
                <Calendar size={15} color={colors.muted} />
              </Pressable>
            </View>

            <View style={styles.rangeField}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>To Date</Text>
              <Pressable
                accessibilityLabel="Choose To date"
                onPress={() => setCalendarTarget('to')}
                style={[
                  styles.selectField,
                  { backgroundColor: colors.paper, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.rangeValue, { color: colors.ink }]} numberOfLines={1}>
                  {toDate}
                </Text>
                <Calendar size={15} color={colors.muted} />
              </Pressable>
            </View>
          </View>

          <Text style={[styles.exportHint, { color: colors.muted }]}>
            Up to 62 days (past &amp; today only).
          </Text>
        </View>

        {/* 2. Export Filters */}
        <View
          style={[
            styles.exportSection,
            { borderTopWidth: 1, borderTopColor: colors.border },
          ]}
        >
          <View style={styles.filterHeader}>
            <View style={styles.filterTitleRow}>
              <Filter size={15} color={colors.saffron} />
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                Export Filters
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={!hasExportFilters}
              onPress={resetExportFilters}
              style={[
                styles.resetFilterBtn,
                { opacity: hasExportFilters ? 1 : 0.45 },
              ]}
            >
              <X size={14} color={hasExportFilters ? colors.saffron : colors.muted} />
              <Text
                style={[
                  styles.resetFilterText,
                  { color: hasExportFilters ? colors.saffron : colors.muted },
                ]}
              >
                Reset Filters
              </Text>
            </Pressable>
          </View>

          <View style={styles.filterStack}>
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>Employee</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Filter by employee"
                onPress={() => setPickerTarget('employee')}
                style={[
                  styles.selectField,
                  { backgroundColor: colors.paper, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.selectText, { color: colors.ink }]} numberOfLines={1}>
                  {filterEmployeeId === 'all'
                    ? 'All Employees'
                    : employeeFilterOptions.find((e) => e.id === filterEmployeeId)?.name ||
                      'All Employees'}
                </Text>
                <ChevronDown size={16} color={colors.muted} />
              </Pressable>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>Checklist</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Filter by checklist"
                onPress={() => setPickerTarget('checklist')}
                style={[
                  styles.selectField,
                  { backgroundColor: colors.paper, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.selectText, { color: colors.ink }]} numberOfLines={1}>
                  {filterChecklistId === 'all'
                    ? 'All Checklists'
                    : checklists.find((c) => c.id === filterChecklistId)?.name ||
                      'All Checklists'}
                </Text>
                <ChevronDown size={16} color={colors.muted} />
              </Pressable>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>Status</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Filter by status"
                onPress={() => setPickerTarget('status')}
                style={[
                  styles.selectField,
                  { backgroundColor: colors.paper, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.selectText, { color: colors.ink }]} numberOfLines={1}>
                  {STATUS_OPTIONS.find((s) => s.value === filterStatus)?.label ||
                    'All Statuses'}
                </Text>
                <ChevronDown size={16} color={colors.muted} />
              </Pressable>
            </View>
          </View>
        </View>

        {/* 3. Export Options */}
        <View
          style={[
            styles.exportSection,
            { borderTopWidth: 1, borderTopColor: colors.border },
          ]}
        >
          <View style={styles.optionsIntro}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Export Options
            </Text>
            <Text style={[styles.exportHint, { color: colors.muted }]}>
              CSV &amp; Excel keep all languages; PDF uses standard Latin fonts.
            </Text>
            {exportPreview ? (
              <Text
                style={[
                  styles.previewText,
                  {
                    color:
                      exportPreview.count === 0 ? colors.lateText : colors.successText,
                  },
                ]}
              >
                {exportPreview.count === 0
                  ? exportPreview.emptyHint
                  : `${exportPreview.count} row${exportPreview.count === 1 ? '' : 's'} ready to export`}
              </Text>
            ) : null}
          </View>

          <View style={styles.optionsRow}>
            <View style={styles.formatCol}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                Export Format
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose export format"
                onPress={() => setPickerTarget('format')}
                style={[
                  styles.selectField,
                  { backgroundColor: colors.paper, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.selectText, { color: colors.ink }]}>
                  {FORMAT_OPTIONS.find((f) => f.value === exportFormat)?.label || 'PDF'}
                </Text>
                <ChevronDown size={16} color={colors.muted} />
              </Pressable>
            </View>

            <View style={styles.exportActionCol}>
              <AppButton
                label="Export"
                variant="primary"
                loading={exporting !== null}
                disabled={exporting !== null}
                onPress={handleExport}
                icon={<Download size={16} color={colors.saffronText} />}
                style={{ minHeight: 44 }}
              />
            </View>
          </View>
        </View>
      </AppCard>

      <AppCard padded={false}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <View style={styles.exportTitleRow}>
            <Users size={16} color={colors.saffron} />
            <Text style={[styles.heading, { color: colors.ink }]}>Employee summary</Text>
          </View>
          <Text style={[styles.count, { color: colors.muted }]}>
            {!rangeValidationError && !summaryLoading && !summaryError
              ? `${employeeSummaries.length} staff · ${summaryTotalCheckoffs}`
              : `${fromDate}`}
          </Text>
        </View>
        {rangeValidationError ? (
          <View style={styles.summaryState}>
            <Text style={[styles.sub, { color: colors.muted }]}>{rangeValidationError}</Text>
          </View>
        ) : summaryLoading ? (
          <AppLoader label="Loading employee summary..." style={{ paddingVertical: 28 }} />
        ) : summaryError ? (
          <View style={styles.summaryState}>
            <Text style={[styles.sub, { color: colors.missed }]}>{summaryError}</Text>
            <AppButton
              label="Retry"
              variant="ghost"
              size="sm"
              onPress={loadSummary}
              style={{ marginTop: 8, alignSelf: 'flex-start' }}
            />
          </View>
        ) : employeeSummaries.length === 0 ? (
          <View style={styles.summaryState}>
            <Text style={[styles.sub, { color: colors.muted }]}>
              No employees or check-offs found from {fromDate} to {toDate}.
            </Text>
          </View>
        ) : (
          employeeSummaries.map((emp, idx) => (
            <View
              key={emp.userId}
              style={[
                styles.summaryRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
              ]}
            >
              <View style={styles.summaryTopRow}>
                <View style={styles.summaryNameWrap}>
                  <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
                    {emp.name}
                  </Text>
                  {!emp.isActive ? (
                    <Text
                      style={[
                        styles.inactiveTag,
                        { color: colors.muted, backgroundColor: colors.secondary },
                      ]}
                    >
                      Inactive
                    </Text>
                  ) : null}
                </View>
                <Text
                  style={[
                    styles.summaryPct,
                    {
                      color:
                        emp.onTimePct === null
                          ? colors.muted
                          : emp.onTimePct >= 85
                            ? colors.successText
                            : colors.lateText,
                    },
                  ]}
                >
                  {emp.onTimePct === null ? 'No activity' : `${emp.onTimePct}% on time`}
                </Text>
              </View>

              <ProgressBar value={emp.onTime} total={emp.total} />

              <View style={styles.summaryMetricsRow}>
                <View style={styles.summaryMetric}>
                  <Text style={[styles.summaryMetricLabel, { color: colors.muted }]}>Done</Text>
                  <Text style={[styles.summaryMetricValue, { color: colors.ink }]}>{emp.total}</Text>
                </View>
                <View style={styles.summaryMetric}>
                  <Text style={[styles.summaryMetricLabel, { color: colors.muted }]}>On time</Text>
                  <Text style={[styles.summaryMetricValue, { color: colors.successText }]}>
                    {emp.onTime}
                  </Text>
                </View>
                <View style={styles.summaryMetric}>
                  <Text style={[styles.summaryMetricLabel, { color: colors.muted }]}>Late</Text>
                  <Text
                    style={[
                      styles.summaryMetricValue,
                      { color: emp.late > 0 ? colors.lateText : colors.muted },
                    ]}
                  >
                    {emp.late}
                  </Text>
                </View>
                <View style={styles.summaryMetric}>
                  <Text style={[styles.summaryMetricLabel, { color: colors.muted }]}>Days</Text>
                  <Text style={[styles.summaryMetricValue, { color: colors.ink }]}>
                    {emp.daysActive}
                  </Text>
                </View>
              </View>

              <Text style={[styles.summaryFoot, { color: colors.muted }]}>
                {emp.avgLateMinutes !== null ? `Avg late: ${emp.avgLateMinutes}m · ` : ''}
                {emp.photos} photo{emp.photos === 1 ? '' : 's'} · {emp.notes} note
                {emp.notes === 1 ? '' : 's'}
              </Text>
            </View>
          ))
        )}
      </AppCard>

      {loading ? (
        <AppLoader label="Loading report..." style={{ marginTop: 40 }} />
      ) : error ? (
        <EmptyState
          icon={<Calendar size={22} color={colors.missed} />}
          title="Couldn't load report"
          description={error}
          actionLabel="Retry"
          onAction={() => load(false)}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Calendar size={22} color={colors.muted} />}
          title="No tasks on this date"
          description="Tap the calendar above to choose another store date."
        />
      ) : (
        <AppCard padded={false}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.ink }]}>Daily log</Text>
            <Text style={[styles.count, { color: colors.muted }]}>{rows.length} items</Text>
          </View>
          {rows.map((r, idx) => {
            const status = statusFor({
              scheduledTime: r.scheduledTime,
              targetStoreDate: selectedDate,
              company,
              completion: r.comp,
              now,
            });
            return (
              <View
                key={r.key}
                style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.metaRow}>
                    <Text style={[styles.time, { color: colors.muted }]}>
                      {formatScheduledTime(r.scheduledTime)}
                    </Text>
                    <StatusBadge
                      status={status}
                      secondsLateCount={secondsLate(r.comp, {
                        timezone: company.timezone,
                        dayCutoffHours: company.day_cutoff_hours,
                      })}
                    />
                  </View>
                  <Text style={[styles.title, { color: colors.ink }]}>{r.title}</Text>
                  <Text style={[styles.sub, { color: colors.muted }]}>
                    {r.comp
                      ? `${r.comp.completed_by_name_snapshot} at ${formatTimestampInTz(r.comp.completed_at, company.timezone)} ${formatTimezoneShort(company.timezone, new Date(r.comp.completed_at))}`
                      : 'Not marked done'}
                  </Text>
                  {r.comp?.note ? (
                    <Text style={[styles.note, { color: colors.ink }]}>Note: {r.comp.note}</Text>
                  ) : null}
                </View>
                {r.comp?.photo_path ? (
                  <AppButton
                    label="Photo"
                    variant="ghost"
                    size="sm"
                    onPress={() => setPreview({ path: r.comp!.photo_path!, title: r.title })}
                    icon={<Camera size={13} color={colors.ink} />}
                  />
                ) : null}
              </View>
            );
          })}
        </AppCard>
      )}

      <CalendarModal
        visible={calendarTarget !== null}
        title={calendarTitle}
        selectedDate={calendarSelected}
        todayDate={todayStoreDate}
        maxDate={calendarTarget === 'from' ? toDate : todayStoreDate}
        minDate={calendarTarget === 'to' ? fromDate : undefined}
        onClose={() => setCalendarTarget(null)}
        onSelect={(iso) => {
          if (calendarTarget === 'daily') {
            setSelectedDate(iso);
          } else if (calendarTarget === 'from') {
            setFromDate(iso);
            if (iso > toDate) setToDate(iso);
          } else if (calendarTarget === 'to') {
            setToDate(iso);
            if (iso < fromDate) setFromDate(iso);
          }
        }}
      />

      <Modal
        visible={pickerTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerTarget(null)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setPickerTarget(null)}
        >
          <Pressable
            style={[
              styles.sheetCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() => {}}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.sheetTitle, { color: colors.ink }]}>
                {pickerTarget === 'employee'
                  ? 'Select Employee'
                  : pickerTarget === 'checklist'
                    ? 'Select Checklist'
                    : pickerTarget === 'status'
                      ? 'Select Status'
                      : 'Export Format'}
              </Text>
              <Pressable
                accessibilityLabel="Close picker"
                onPress={() => setPickerTarget(null)}
                style={styles.sheetCloseBtn}
              >
                <X size={18} color={colors.muted} />
              </Pressable>
            </View>
            <ScrollView style={styles.sheetList}>
              {(pickerTarget === 'employee'
                ? [
                    { value: 'all', label: 'All Employees' },
                    ...employeeFilterOptions.map((e) => ({ value: e.id, label: e.name })),
                  ]
                : pickerTarget === 'checklist'
                  ? [
                      { value: 'all', label: 'All Checklists' },
                      ...checklists.map((c) => ({ value: c.id, label: c.name })),
                    ]
                  : pickerTarget === 'status'
                    ? STATUS_OPTIONS
                    : FORMAT_OPTIONS
              ).map((opt) => {
                const currentVal =
                  pickerTarget === 'employee'
                    ? filterEmployeeId
                    : pickerTarget === 'checklist'
                      ? filterChecklistId
                      : pickerTarget === 'status'
                        ? filterStatus
                        : exportFormat;
                const selected = currentVal === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      if (pickerTarget === 'employee') {
                        setFilterEmployeeId(opt.value);
                      } else if (pickerTarget === 'checklist') {
                        setFilterChecklistId(opt.value);
                      } else if (pickerTarget === 'status') {
                        setFilterStatus(opt.value as 'all' | TaskStatus);
                      } else if (pickerTarget === 'format') {
                        setExportFormat(opt.value as ExportFormat);
                      }
                      setPickerTarget(null);
                    }}
                    style={[
                      styles.sheetOption,
                      {
                        borderBottomColor: colors.border,
                        backgroundColor: selected ? colors.secondary : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.sheetOptionText,
                        {
                          color: selected ? colors.saffron : colors.ink,
                          fontWeight: selected ? '700' : '500',
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {selected ? <Check size={17} color={colors.saffron} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <PhotoPreviewModal
        photoPath={preview?.path ?? null}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    gap: 8,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenter: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  dateText: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  exportSection: {
    padding: 16,
    gap: 12,
  },
  exportHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  exportHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  exportTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  exportDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  exportHint: {
    fontSize: 11,
    lineHeight: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  modeToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 2,
  },
  modeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  rangeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rangeField: {
    flex: 1,
    gap: 5,
  },
  fieldGroup: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  selectField: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  rangeValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  filterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  filterTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  resetFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 4,
  },
  resetFilterText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterStack: {
    gap: 10,
  },
  optionsIntro: {
    gap: 3,
  },
  previewText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  formatCol: {
    flex: 1,
    gap: 5,
  },
  exportActionCol: {
    flex: 1,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    maxHeight: '65%',
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetList: {
    paddingBottom: 20,
  },
  sheetOption: {
    minHeight: 50,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  sheetOptionText: {
    fontSize: 15,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  heading: { fontSize: 16, fontWeight: '700' },
  count: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  row: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  time: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 2 },
  note: { fontSize: 12, marginTop: 3 },
  summaryState: { padding: 14 },
  summaryRow: { padding: 14, gap: 8 },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  inactiveTag: {
    fontSize: 10,
    fontWeight: '600',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  summaryPct: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  summaryMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryMetric: {
    flex: 1,
    alignItems: 'center',
  },
  summaryMetricLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  summaryMetricValue: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  summaryFoot: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});
