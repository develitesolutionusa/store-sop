interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'success' | 'late' | 'missed';
  className?: string;
}

export function StatCard({ label, value, hint, tone = 'default', className = '' }: StatCardProps) {
  const valueColor =
    tone === 'success'
      ? 'text-[#2F8F5B] dark:text-[#4AD187]'
      : tone === 'late'
        ? 'text-[#D9822B] dark:text-[#F0A453]'
        : tone === 'missed'
          ? 'text-[#C0392B] dark:text-[#F06D5E]'
          : 'text-[var(--text-ink)]';

  return (
    <div className={`card-surface overflow-hidden ${className}`}>
      <div
        aria-hidden="true"
        className="h-[3px] w-full"
        style={{
          background: 'linear-gradient(90deg, #F2BC4B 0%, #E8A317 65%, #D48E0D 100%)',
        }}
      />
      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-[var(--text-muted)] truncate">{label}</p>
        <p className={`mt-1.5 font-display text-3xl font-semibold tabular-nums ${valueColor}`}>
          {value}
        </p>
        {hint && (
          <p className="mt-1 text-xs text-[var(--text-muted)] truncate tabular-nums">{hint}</p>
        )}
      </div>
    </div>
  );
}
