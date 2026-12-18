export function ProgressBar({
  done,
  total,
}: {
  done: number;
  total: number;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-all duration-300 ease-out"
        style={{
          width: `${pct}%`,
          background: 'linear-gradient(90deg, #2F8F5B 0%, #44B074 100%)',
        }}
      />
    </div>
  );
}
