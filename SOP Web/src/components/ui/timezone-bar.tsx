import { useMemo, useState } from 'react';
import { Globe, Search } from 'lucide-react';
import {
  detectDeviceTimezone,
  formatClockInTz,
  formatTimezoneLabel,
  formatTimezoneShort,
  getAvailableTimezones,
} from '@/src/lib/time';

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
  const deviceTz = detectDeviceTimezone();
  const displayClock = formatClockInTz(now, timezone);
  const showStoreDiff = storeTimezone && storeTimezone !== timezone;
  const showDeviceDiff = !showStoreDiff && deviceTz !== timezone;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
        <Globe className="h-3.5 w-3.5 shrink-0 text-[#E8A317]" />
        <span className="text-[var(--text-muted)]">{label}:</span>
        <span className="font-semibold text-[var(--text-ink)] tabular-nums">
          {displayClock}
        </span>
        <span className="text-[var(--text-muted)]">({timezone})</span>
        {showStoreDiff && (
          <span className="text-[var(--text-muted)]">
            <span aria-hidden="true">· </span>
            Store:{' '}
            <span className="tabular-nums font-medium text-[var(--text-ink)]">
              {formatClockInTz(now, storeTimezone)}
            </span>
          </span>
        )}
        {showDeviceDiff && (
          <span className="text-[var(--text-muted)]">
            <span aria-hidden="true">· </span>
            Your device:{' '}
            <span className="tabular-nums font-medium text-[var(--text-ink)]">
              {formatClockInTz(now, deviceTz)}
            </span>
          </span>
        )}
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="font-medium text-[#B36416] hover:underline dark:text-[#F2BC4B] cursor-pointer shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function TimezoneSelect({
  id,
  value,
  onChange,
  disabled,
  ariaLabel,
  now,
  className = '',
  compact = false,
  includeAllWorld = false,
}: {
  id?: string;
  value: string;
  onChange: (nextTimezone: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  now?: Date;
  className?: string;
  compact?: boolean;
  includeAllWorld?: boolean;
}) {
  const deviceTz = detectDeviceTimezone();
  const options = useMemo(
    () => getAvailableTimezones([value, deviceTz], includeAllWorld),
    [value, deviceTz, includeAllWorld]
  );
  const instant = now ?? new Date();

  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-ink)] ${className}`}
    >
      {options.map((tz) => {
        const text = compact
          ? `${tz} (${formatTimezoneShort(tz, instant)})`
          : formatTimezoneLabel(tz, instant);
        return (
          <option key={tz} value={tz}>
            {tz === deviceTz ? `${text} — This device` : text}
          </option>
        );
      })}
    </select>
  );
}

export function SearchableTimezonePicker({
  id,
  value,
  onChange,
  now,
}: {
  id?: string;
  value: string;
  onChange: (nextTimezone: string) => void;
  now?: Date;
}) {
  const [query, setQuery] = useState('');
  const deviceTz = detectDeviceTimezone();
  const instant = now ?? new Date();

  const allZones = useMemo(
    () => getAvailableTimezones([value, deviceTz], true),
    [value, deviceTz]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allZones;
    return allZones.filter((tz) => {
      const normalized = tz.toLowerCase().replace(/_/g, ' ');
      const label = formatTimezoneLabel(tz, instant).toLowerCase();
      return normalized.includes(q) || label.includes(q);
    });
  }, [allZones, query, instant]);

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          id={id}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any country, city, or area (e.g. Karachi, London, Chicago)"
          aria-label="Search time zones"
          className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] pl-9 pr-3.5 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
        />
      </div>

      <div
        role="listbox"
        aria-label="Available time zones"
        className="max-h-60 overflow-y-auto rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] divide-y divide-[var(--border-line)]"
      >
        {filtered.length === 0 ? (
          <div className="px-4 py-4 text-sm text-[var(--text-muted)]">
            No time zones match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filtered.map((tz) => {
            const active = tz === value;
            return (
              <button
                key={tz}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => onChange(tz)}
                className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#E8A317]/15 text-[var(--text-ink)]'
                    : 'hover:bg-[var(--bg-secondary)] text-[var(--text-ink)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {formatTimezoneLabel(tz, instant)}
                    {tz === deviceTz && (
                      <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                        (This device)
                      </span>
                    )}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                  {formatClockInTz(instant, tz)}
                </span>
              </button>
            );
          })
        )}
      </div>

      <p className="text-xs text-[var(--text-muted)] tabular-nums">
        Showing {filtered.length} of {allZones.length} time zones worldwide
      </p>
    </div>
  );
}
