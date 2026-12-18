import React from 'react';

type ButtonVariant = 'primary' | 'ghost' | 'secondary' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const sizeClasses =
    size === 'sm'
      ? 'min-h-[44px] px-3.5 py-2 text-xs'
      : size === 'lg'
        ? 'min-h-[48px] px-6 py-3 text-base'
        : 'min-h-[44px] px-4 py-2.5 text-sm';

  const variantClasses =
    variant === 'primary'
      ? 'btn-saffron border border-transparent'
      : variant === 'danger'
        ? 'bg-[#C0392B] text-white hover:bg-[#A93226] active:scale-[0.98] border border-transparent font-medium'
        : variant === 'secondary'
          ? 'bg-[#10303A] text-white hover:bg-[#174250] dark:bg-[#EEF4F2] dark:text-[#0B1B1F] dark:hover:bg-white active:scale-[0.98] border border-transparent font-medium'
          : 'bg-transparent text-[var(--text-ink)] border border-[var(--border-line)] hover:bg-[var(--bg-secondary)] active:scale-[0.98] font-medium';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-[12px] whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8A317] disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses} ${variantClasses} ${className}`}
      {...props}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
        />
      )}
      {children}
    </button>
  );
}
