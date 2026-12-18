export function LogoMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dims =
    size === 'sm'
      ? 'h-9 w-9 text-lg rounded-[10px]'
      : size === 'lg'
        ? 'h-12 w-12 text-2xl rounded-[14px]'
        : 'h-10 w-10 text-xl rounded-[12px]';

  return (
    <div
      aria-hidden="true"
      className={`${dims} shrink-0 flex items-center justify-center font-display font-semibold text-[#10303A] shadow-sm`}
      style={{
        background: 'linear-gradient(135deg, #F6CE6E 0%, #E8A317 58%, #C88208 100%)',
        boxShadow:
          '0 2px 6px rgba(232, 163, 23, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.45)',
      }}
    >
      S
    </div>
  );
}
