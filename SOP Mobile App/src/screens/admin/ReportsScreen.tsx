import {
  Calendar,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { fetchBoardData } from '../../api/board';
import { fetchCompletionsRange } from '../../api/reports';
import { AppButton } from '../../components/ui/AppButton';
import { AppCard } from '../../components/ui/AppCard';
import { AppLoader } from '../../components/ui/AppLoader';
import { showToast } from '../../components/ui/AppToast';
import { CalendarModal } from '../../components/ui/CalendarModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { PhotoPreviewModal } from '../../components/ui/PhotoPreviewModal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TimezoneBanner } from '../../components/ui/TimezoneBar';
import { useTheme } from '../../hooks/useTheme';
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
  minutesLate,
  parseTimeToStoreMinutes,
  shiftIsoDate,
  statusFor,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Checklist, Company, Task, TaskCompletion } from '../../types/domain';

type CalendarTarget = 'daily' | 'from' | 'to' | null;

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
}): ReportExportRow[] {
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

  const rows: Array<{ scheduledTime: string; exportRow: ReportExportRow }> = [];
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
    });
  }

  rows.sort(
    (a, b) =>
      parseTimeToStoreMinutes(a.scheduledTime, company.day_cutoff_hours) -
      parseTimeToStoreMinutes(b.scheduledTime, company.day_cutoff_hours)
  );
  return rows.map((r) => r.exportRow);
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
  const [fromDate, setFromDate] = useState(() => shiftIsoDate(todayStoreDate, -6));
  const [toDate, setToDate] = useState(todayStoreDate);
  const [exportMode, setExportMode] = useState<ExportMode>('download');
  const [exporting, setExporting] = useState<'csv' | 'excel' | 'pdf' | null>(null);
  const prevTodayRef = useRef(todayStoreDate);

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

  const buildRangeExportRows = async (): Promise<ReportExportRow[] | null> => {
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

    const [board, rangeCompletions] = await Promise.all([
      fetchBoardData(company.id, todayStoreDate, true),
      fetchCompletionsRange(company.id, fromDate, toDate),
    ]);

    const allRows: ReportExportRow[] = [];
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
      allRows.push(...dayRows);
    }
    return allRows;
  };

  const handleExport = async (format: 'csv' | 'excel' | 'pdf') => {
    setExporting(format);
    try {
      const exportRows = await buildRangeExportRows();
      if (!exportRows) return;
      if (exportRows.length === 0) {
        showToast.info('No data', 'No tasks were scheduled in the selected date range.');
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
        <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.saffron} />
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

      <AppCard style={styles.exportCard}>
        <View style={styles.exportHeader}>
          <View>
            <View style={styles.exportTitleRow}>
              <Download size={16} color={colors.saffron} />
              <Text style={[styles.heading, { color: colors.ink }]}>Export report</Text>
            </View>
            <Text style={[styles.exportSub, { color: colors.muted }]}>Max 62 days</Text>
          </View>
          <View style={[styles.modeToggle, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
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
            { label: '7 days', days: 7 },
            { label: '30 days', days: 30 },
          ].map((preset) => {
            const expectedFrom =
              preset.days <= 1
                ? todayStoreDate
                : shiftIsoDate(todayStoreDate, -(preset.days - 1));
            const active = toDate === todayStoreDate && fromDate === expectedFrom;
            return (
              <Pressable
                key={preset.label}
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
          <Pressable
            accessibilityLabel="Choose From date"
            onPress={() => setCalendarTarget('from')}
            style={[
              styles.rangeBtn,
              { backgroundColor: colors.paper, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.rangeLabel, { color: colors.muted }]}>From</Text>
            <View style={styles.rangeValueRow}>
              <Calendar size={14} color={colors.saffron} />
              <Text style={[styles.rangeValue, { color: colors.ink }]}>{fromDate}</Text>
            </View>
          </Pressable>

          <Pressable
            accessibilityLabel="Choose To date"
            onPress={() => setCalendarTarget('to')}
            style={[
              styles.rangeBtn,
              { backgroundColor: colors.paper, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.rangeLabel, { color: colors.muted }]}>To</Text>
            <View style={styles.rangeValueRow}>
              <Calendar size={14} color={colors.saffron} />
              <Text style={[styles.rangeValue, { color: colors.ink }]}>{toDate}</Text>
            </View>
          </Pressable>
        </View>

        <View style={styles.exportBtnsRow}>
          <AppButton
            label="CSV"
            variant="ghost"
            size="sm"
            loading={exporting === 'csv'}
            disabled={exporting !== null}
            onPress={() => handleExport('csv')}
            icon={<FileSpreadsheet size={14} color={colors.ink} />}
            style={{ flex: 1 }}
          />
          <AppButton
            label="Excel"
            variant="ghost"
            size="sm"
            loading={exporting === 'excel'}
            disabled={exporting !== null}
            onPress={() => handleExport('excel')}
            icon={<FileSpreadsheet size={14} color={colors.ink} />}
            style={{ flex: 1 }}
          />
          <AppButton
            label="PDF"
            variant="primary"
            size="sm"
            loading={exporting === 'pdf'}
            disabled={exporting !== null}
            onPress={() => handleExport('pdf')}
            icon={<FileText size={14} color={colors.saffronText} />}
            style={{ flex: 1 }}
          />
        </View>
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
                    <StatusBadge status={status} minutesLateCount={minutesLate(r.comp)} />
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
  exportCard: {
    gap: 10,
  },
  exportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exportTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  exportSub: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  modeToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 2,
  },
  modeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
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
    minHeight: 34,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rangeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rangeBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  rangeLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  rangeValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rangeValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  exportBtnsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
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
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  time: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 2 },
  note: { fontSize: 12, marginTop: 3 },
});
