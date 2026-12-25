import { formatLateDuration } from '@/src/lib/time';
import type { TaskStatus } from '@/src/types/domain';

export function StatusIconCircle({ status }: { status: TaskStatus }) {
  if (status === 'on_time') {
    return (
      <span
        aria-hidden="true"
        className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#2F8F5B]/12 text-[#2F8F5B] dark:bg-[#38A86C]/20 dark:text-[#57CF8D]"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
    );
  }

  if (status === 'late') {
    return (
      <span
        aria-hidden="true"
        className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#D9822B]/14 text-[#D9822B] dark:bg-[#E6933E]/22 dark:text-[#F2A65A]"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15.5 14" />
        </svg>
      </span>
    );
  }

  if (status === 'missed') {
    return (
      <span
        aria-hidden="true"
        className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#C0392B]/12 text-[#C0392B] dark:bg-[#E05244]/22 dark:text-[#F4766A]"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#6A7F84]/12 text-[#6A7F84] dark:bg-[#8FA8AC]/18 dark:text-[#A4BDC1]"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="12" cy="12" r="5" />
      </svg>
    </span>
  );
}

export function StatusPill({
  status,
  minutesLateCount,
  secondsLateCount,
}: {
  status: TaskStatus;
  minutesLateCount?: number;
  secondsLateCount?: number;
}) {
  if (status === 'on_time') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2F8F5B]/12 px-2.5 py-1 text-xs font-medium text-[#247348] dark:bg-[#38A86C]/20 dark:text-[#66DBA0] whitespace-nowrap shrink-0">
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        On time
      </span>
    );
  }

  if (status === 'late') {
    const totalSecs =
      secondsLateCount !== undefined
        ? Math.max(0, secondsLateCount)
        : Math.max(0, (minutesLateCount ?? 0) * 60);
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D9822B]/14 px-2.5 py-1 text-xs font-medium text-[#B36416] dark:bg-[#E6933E]/22 dark:text-[#F5B06C] whitespace-nowrap shrink-0 tabular-nums">
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15.5 14" />
        </svg>
        Late by {formatLateDuration(totalSecs)}
      </span>
    );
  }

  if (status === 'missed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C0392B]/12 px-2.5 py-1 text-xs font-medium text-[#A32D21] dark:bg-[#E05244]/22 dark:text-[#F68478] whitespace-nowrap shrink-0">
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
        Missed
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#6A7F84]/12 px-2.5 py-1 text-xs font-medium text-[#52656A] dark:bg-[#8FA8AC]/18 dark:text-[#B5CBCE] whitespace-nowrap shrink-0">
      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="12" r="5" />
      </svg>
      Pending
    </span>
  );
}
