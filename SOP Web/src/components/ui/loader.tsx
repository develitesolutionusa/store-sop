import { BeatLoader, ClipLoader } from 'react-spinners';

interface AppLoaderProps {
  label?: string;
  size?: number;
  color?: string;
  variant?: 'dots' | 'ring';
  className?: string;
}

/**
 * Shared loading indicator powered by `react-spinners` styled to Store SOP's palette.
 */
export function AppLoader({
  label,
  size,
  color = 'var(--accent-saffron)',
  variant = 'dots',
  className = '',
}: AppLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 ${className}`}
    >
      {variant === 'ring' ? (
        <ClipLoader color={color} size={size ?? 32} speedMultiplier={0.9} />
      ) : (
        <BeatLoader color={color} size={size ?? 10} margin={5} speedMultiplier={0.85} />
      )}
      {label ? (
        <p className="text-sm font-medium text-[var(--text-muted)]">{label}</p>
      ) : (
        <span className="sr-only">Loading...</span>
      )}
    </div>
  );
}

/**
 * Compact inline spinner for buttons and tight inline loading slots.
 */
export function ButtonSpinner({ size = 16, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center justify-center leading-none">
      <ClipLoader color={color} size={size} speedMultiplier={1} />
    </span>
  );
}
