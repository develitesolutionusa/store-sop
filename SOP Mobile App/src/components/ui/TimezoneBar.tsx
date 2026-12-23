import { Check, Globe, Search, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';
import {
  detectDeviceTimezone,
  formatClockInTz,
  formatTimezoneLabel,
  getAvailableTimezones,
} from '../../lib/time';
import { RADIUS } from '../../theme/tokens';

export function TimezoneBanner({
  timezone,
  storeTimezone,
  now,
  label = 'Store time',
  actionLabel,
  onAction,
}: {
  timezone: string;
  storeTimezone?: string;
  now: Date;
  label?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  const deviceTz = detectDeviceTimezone();
  const showStoreDiff = Boolean(storeTimezone && storeTimezone !== timezone);
  const showDeviceDiff = !showStoreDiff && deviceTz !== timezone;

  return (
    <View style={[styles.banner, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.bannerLeft}>
        <Globe size={14} color={colors.saffron} />
        <Text style={[styles.bannerText, { color: colors.muted }]} numberOfLines={2}>
          {label}:{' '}
          <Text style={{ color: colors.ink, fontWeight: '700' }}>
            {formatClockInTz(now, timezone)}
          </Text>{' '}
          ({timezone})
          {showStoreDiff && storeTimezone
            ? ` · Store: ${formatClockInTz(now, storeTimezone)}`
            : showDeviceDiff
              ? ` · Device: ${formatClockInTz(now, deviceTz)}`
              : ''}
        </Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[styles.actionText, { color: colors.lateText }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function TimezonePickerModal({
  visible,
  title = 'Select time zone',
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title?: string;
  selected: string;
  onSelect: (tz: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const deviceTz = detectDeviceTimezone();
  const now = new Date();

  const items = useMemo(() => {
    const all = getAvailableTimezones([selected, deviceTz], true);
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((tz) => {
      const normalized = tz.toLowerCase().replace(/_/g, ' ');
      const label = formatTimezoneLabel(tz, now).toLowerCase();
      return normalized.includes(q) || label.includes(q);
    });
  }, [selected, deviceTz, query]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            },
          ]}
        >
          <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>{title}</Text>
            <Pressable onPress={onClose} accessibilityLabel="Close time zone picker" hitSlop={8}>
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>

          <View style={[styles.searchBox, { backgroundColor: colors.paper, borderColor: colors.border }]}>
            <Search size={16} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search city or region..."
              placeholderTextColor={colors.muted}
              style={[styles.searchInput, { color: colors.ink }]}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>

          <Pressable
            onPress={() => {
              onSelect(deviceTz);
              setQuery('');
              onClose();
            }}
            style={[styles.deviceBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
          >
            <Globe size={15} color={colors.saffron} />
            <Text style={[styles.deviceBtnText, { color: colors.ink }]}>
              Use this device ({formatClockInTz(now, deviceTz)} · {deviceTz})
            </Text>
          </Pressable>

          <ScrollView style={styles.list}>
            {items.map((tz) => {
              const active = tz === selected;
              return (
                <Pressable
                  key={tz}
                  onPress={() => {
                    onSelect(tz);
                    setQuery('');
                    onClose();
                  }}
                  style={[
                    styles.option,
                    { borderBottomColor: colors.border },
                    active && { backgroundColor: colors.lateSoft },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionTitle, { color: colors.ink }]}>
                      {formatTimezoneLabel(tz, now)}
                    </Text>
                    <Text style={[styles.optionSub, { color: colors.muted }]}>
                      Current time: {formatClockInTz(now, tz)}
                    </Text>
                  </View>
                  {active ? <Check size={18} color={colors.lateText} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  bannerText: {
    fontSize: 12,
    flex: 1,
    lineHeight: 16,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  deviceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    paddingHorizontal: 12,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: RADIUS.md,
  },
  deviceBtnText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  list: {
    marginTop: 6,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  optionSub: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
});
