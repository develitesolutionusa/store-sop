import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';
import { RADIUS } from '../../theme/tokens';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseIso(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
    return { year: y, month: m - 1, day: d };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

function toIso(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function CalendarModal({
  visible,
  title = 'Select date',
  selectedDate,
  todayDate,
  minDate,
  maxDate,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title?: string;
  selectedDate: string;
  todayDate?: string;
  minDate?: string;
  maxDate?: string;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [viewYear, setViewYear] = useState(() => parseIso(selectedDate).year);
  const [viewMonth, setViewMonth] = useState(() => parseIso(selectedDate).month);

  useEffect(() => {
    if (!visible) return;
    const parsed = parseIso(selectedDate);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  }, [visible, selectedDate]);

  const weeks = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);

    const rows: Array<Array<number | null>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const canGoNextMonth = (() => {
    if (!maxDate) return true;
    const nextMonthStart =
      viewMonth === 11 ? toIso(viewYear + 1, 0, 1) : toIso(viewYear, viewMonth + 1, 1);
    return nextMonthStart <= maxDate;
  })();

  const canGoPrevMonth = (() => {
    if (!minDate) return true;
    const lastDayPrevMonth = new Date(Date.UTC(viewYear, viewMonth, 0));
    const prevEnd = toIso(
      lastDayPrevMonth.getUTCFullYear(),
      lastDayPrevMonth.getUTCMonth(),
      lastDayPrevMonth.getUTCDate()
    );
    return prevEnd >= minDate;
  })();

  const todaySelectable =
    Boolean(todayDate) &&
    (!maxDate || todayDate! <= maxDate) &&
    (!minDate || todayDate! >= minDate);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              marginBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
            <Pressable
              accessibilityLabel="Close calendar"
              onPress={onClose}
              hitSlop={10}
              style={styles.closeBtn}
            >
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>

          <View style={styles.monthBar}>
            <Pressable
              accessibilityLabel="Previous month"
              disabled={!canGoPrevMonth}
              onPress={goPrevMonth}
              style={[
                styles.navBtn,
                { backgroundColor: colors.secondary, opacity: canGoPrevMonth ? 1 : 0.35 },
              ]}
            >
              <ChevronLeft size={18} color={colors.ink} />
            </Pressable>
            <Text style={[styles.monthLabel, { color: colors.ink }]}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </Text>
            <Pressable
              accessibilityLabel="Next month"
              disabled={!canGoNextMonth}
              onPress={goNextMonth}
              style={[
                styles.navBtn,
                { backgroundColor: colors.secondary, opacity: canGoNextMonth ? 1 : 0.35 },
              ]}
            >
              <ChevronRight size={18} color={colors.ink} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((wd) => (
              <Text key={wd} style={[styles.weekdayText, { color: colors.muted }]}>
                {wd}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {weeks.map((row, rIdx) => (
              <View key={rIdx} style={styles.weekRow}>
                {row.map((day, cIdx) => {
                  if (day === null) {
                    return <View key={cIdx} style={styles.dayCell} />;
                  }
                  const iso = toIso(viewYear, viewMonth, day);
                  const isSelected = iso === selectedDate;
                  const isToday = iso === todayDate;
                  const disabled =
                    (Boolean(maxDate) && iso > maxDate!) ||
                    (Boolean(minDate) && iso < minDate!);

                  return (
                    <Pressable
                      key={cIdx}
                      disabled={disabled}
                      onPress={() => {
                        onSelect(iso);
                        onClose();
                      }}
                      style={[
                        styles.dayCell,
                        isSelected && { backgroundColor: colors.saffron },
                        !isSelected &&
                          isToday && {
                            borderWidth: 1,
                            borderColor: colors.saffron,
                          },
                        disabled && { opacity: 0.28 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          {
                            color: isSelected
                              ? colors.saffronText
                              : isToday
                                ? colors.saffron
                                : colors.ink,
                            fontWeight: isSelected || isToday ? '700' : '500',
                          },
                        ]}
                      >
                        {day}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            {todaySelectable && todayDate ? (
              <Pressable
                onPress={() => {
                  onSelect(todayDate);
                  onClose();
                }}
                style={[styles.footerBtn, { backgroundColor: colors.secondary }]}
              >
                <Text style={[styles.footerBtnText, { color: colors.ink }]}>Today</Text>
              </Pressable>
            ) : (
              <View />
            )}
            <Pressable
              onPress={onClose}
              style={[styles.footerBtn, { backgroundColor: colors.secondary }]}
            >
              <Text style={[styles.footerBtnText, { color: colors.ink }]}>Close</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: { fontSize: 16, fontWeight: '700' },
  closeBtn: { padding: 4 },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  navBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    paddingVertical: 6,
  },
  grid: {
    paddingBottom: 10,
    gap: 4,
  },
  dayCell: {
    flex: 1,
    height: 40,
    marginHorizontal: 2,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerBtn: {
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
