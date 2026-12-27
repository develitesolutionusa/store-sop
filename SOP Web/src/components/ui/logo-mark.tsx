export function LogoMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dims =
    size === 'sm'
      ? 'h-9 w-9 rounded-[10px]'
      : size === 'lg'
        ? 'h-12 w-12 rounded-[14px]'
        : 'h-10 w-10 rounded-[12px]';

  return (
    <div
      aria-hidden="true"
      className={`${dims} shrink-0 overflow-hidden bg-[#082A33] ring-1 ring-[#E8A317]/35 shadow-sm`}
      style={{
        boxShadow: '0 2px 8px rgba(8, 42, 51, 0.35), 0 1px 2px rgba(232, 163, 23, 0.22)',
      }}
    >
      <img
        src="/dailyops-icon.png"
        alt="DailyOps"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
    </div>
  );
}
