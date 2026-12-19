import { cx } from './ui';

/** ParcelMargin mark: a parcel whose right edge leaves a margin, drawn for this project. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={className}>
      <rect width="32" height="32" rx="8" fill="#0b1a33" />
      <path d="M8 11.5 16 7.5l8 4v9L16 24.5l-8-4z" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8 11.5 16 15.5l8-4M16 15.5v9" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M26.5 10v13" stroke="#10b981" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ inverse = false, className }: { inverse?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className={cx('text-lg font-semibold tracking-tight', inverse ? 'text-white' : 'text-navy-950')}>
        Parcel<span className={inverse ? 'text-emerald-400' : 'text-emerald-700'}>Margin</span>
      </span>
    </span>
  );
}
