import { useEffect, useId, useRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes } from 'react';
import { Link } from '../app/router';
import { IconAlert, IconAlertCircle, IconCheckCircle, IconInfo, IconX } from './icons';

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/* ------------------------------------------------------------------------------------------------
 * Buttons
 * ---------------------------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'inverse';
type ButtonSize = 'sm' | 'md' | 'lg';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-emerald-700 text-white shadow-sm hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600',
  secondary: 'border border-slate-300 bg-white text-slate-800 shadow-sm hover:bg-slate-50 disabled:text-slate-400',
  ghost: 'text-slate-700 hover:bg-slate-100 disabled:text-slate-400',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50 disabled:text-slate-400',
  inverse: 'bg-white text-navy-950 shadow-sm hover:bg-emerald-50',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-md px-3 text-sm',
  md: 'h-10 gap-2 rounded-lg px-4 text-sm',
  lg: 'h-12 gap-2 rounded-lg px-5 text-base',
};

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra?: string): string {
  return cx(
    // On narrow screens a long label wraps inside the button instead of pushing the page sideways.
    'inline-flex max-w-full items-center justify-center text-center font-medium transition-colors disabled:cursor-not-allowed sm:shrink-0 sm:whitespace-nowrap',
    FOCUS,
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    extra,
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize };

export function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}

export function ButtonLink({ to, variant = 'secondary', size = 'md', className, children }: { to: string; variant?: ButtonVariant; size?: ButtonSize; className?: string; children: ReactNode }) {
  return (
    <Link to={to} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Surfaces and text
 * ---------------------------------------------------------------------------------------------- */

export function Card({
  className,
  children,
  tone = 'light',
  as: Tag = 'section',
  ...rest
}: {
  className?: string;
  children: ReactNode;
  tone?: 'light' | 'dark';
  as?: 'section' | 'div' | 'article';
  'aria-labelledby'?: string;
  'aria-live'?: 'polite';
}) {
  return (
    <Tag
      className={cx('rounded-xl border shadow-sm', tone === 'dark' ? 'border-navy-900 bg-navy-950 text-white' : 'border-slate-200 bg-white', className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
        {lead && <p className="mt-2 max-w-3xl text-slate-600">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type NoticeTone = 'info' | 'warning' | 'danger' | 'success';

const NOTICE_TONES: Record<NoticeTone, { box: string; icon: string; Icon: typeof IconInfo }> = {
  info: { box: 'border-navy-200 bg-navy-50 text-slate-800', icon: 'text-navy-600', Icon: IconInfo },
  warning: { box: 'border-amber-300 bg-amber-50 text-slate-900', icon: 'text-amber-700', Icon: IconAlert },
  danger: { box: 'border-red-300 bg-red-50 text-slate-900', icon: 'text-red-700', Icon: IconAlertCircle },
  success: { box: 'border-emerald-300 bg-emerald-50 text-slate-900', icon: 'text-emerald-700', Icon: IconCheckCircle },
};

export function Notice({ tone = 'info', title, children, action, className }: { tone?: NoticeTone; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  const { box, icon, Icon } = NOTICE_TONES[tone];
  return (
    <div className={cx('flex gap-3 rounded-lg border px-4 py-3 text-sm', box, className)} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon className={cx('mt-0.5 shrink-0', icon)} size={18} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cx(title ? 'mt-1' : undefined, 'leading-relaxed')}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700', className)}>
      {children}
    </span>
  );
}

/** KPI tile: label, value (proportional figures), optional sub-line. */
/** Average advance of a character in a semibold figure ("1 234.56 CHF"), in em, with a margin. */
const FIGURE_CHAR_EM = 0.56;

/**
 * A figure kept on one line: its size follows the width of its box and the length of the text,
 * up to `max` (a CSS length, a variable allowed), so a long amount shrinks instead of breaking
 * in the middle of a number. `break-words` stays as a last resort.
 */
export function FitFigure({ text, max, className, ...rest }: { text: string; max: string; className?: string } & HTMLAttributes<HTMLParagraphElement>) {
  const fit = `${(100 / (FIGURE_CHAR_EM * Math.max(text.length, 4))).toFixed(2)}cqi`;
  return (
    <div className="@container">
      <p {...rest} className={cx('leading-[1.15] font-semibold tracking-tight break-words', className)} style={{ fontSize: `min(${max}, ${fit})` }}>
        {text}
      </p>
    </div>
  );
}

export function StatTile({ label, value, sub, className }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={cx('rounded-xl border border-slate-200 bg-white p-4 shadow-sm', className)}>
      <p className="text-sm text-slate-600">{label}</p>
      {typeof value === 'string' ? (
        <FitFigure text={value} max="1.5rem" className="mt-1 text-slate-900" />
      ) : (
        <p className="mt-1 text-2xl font-semibold tracking-tight break-words text-slate-900">{value}</p>
      )}
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Form controls
 * ---------------------------------------------------------------------------------------------- */

const CONTROL = cx(
  'block w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm',
  'focus:border-emerald-600 focus:outline-2 focus:outline-offset-0 focus:outline-emerald-600/30 disabled:bg-slate-100 disabled:text-slate-500',
);

export function Field({ label, help, error, children, htmlFor, className }: { label: ReactNode; help?: ReactNode; error?: ReactNode; children: ReactNode; htmlFor: string; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-800">
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {help && !error && <p className="mt-1 text-xs text-slate-500">{help}</p>}
      {error && <p className="mt-1 text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(CONTROL, 'h-10 pr-8', className)} {...rest} />;
}

export function TextInput({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={cx(CONTROL, 'h-10', invalid && 'border-red-500', className)} aria-invalid={invalid || undefined} {...rest} />;
}

export function Checkbox({ label, checked, onChange, description }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; description?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 rounded border-slate-400 accent-emerald-700"
      />
      <label htmlFor={id} className="text-sm text-slate-800">
        {label}
        {description && <span className="mt-0.5 block text-xs text-slate-500">{description}</span>}
      </label>
    </div>
  );
}

export interface ChoiceOption<V extends string> {
  value: V;
  label: ReactNode;
  description?: ReactNode;
}

/** Radio group shown as selectable cards. */
export function RadioCards<V extends string>({ name, legend, options, value, onChange, columns = 3, hint }: { name: string; legend: ReactNode; options: ChoiceOption<V>[]; value: V; onChange: (value: V) => void; columns?: 2 | 3; hint?: ReactNode }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-800">{legend}</legend>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      <div className={cx('mt-2 grid grid-cols-1 gap-2', columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={option.value}
              className={cx(
                'flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald-600',
                selected ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600' : 'border-slate-300 bg-white hover:bg-slate-50',
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="mt-0.5 size-4 shrink-0 accent-emerald-700"
              />
              <span>
                <span className="font-medium text-slate-900">{option.label}</span>
                {option.description && <span className="mt-0.5 block text-xs text-slate-500">{option.description}</span>}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Compact toggle between a few values (e.g. month / week). */
export function Segmented<V extends string>({ label, options, value, onChange }: { label: string; options: Array<{ value: V; label: ReactNode }>; value: V; onChange: (value: V) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cx(
              'h-7 rounded-md px-2.5 text-xs font-medium transition-colors',
              FOCUS,
              selected ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Drawer (modal side panel)
 * ---------------------------------------------------------------------------------------------- */

export function Drawer({ open, onClose, title, closeLabel, children }: { open: boolean; onClose: () => void; title: ReactNode; closeLabel: string; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])');
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-navy-950/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-xl outline-none"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <h2 id={titleId} className="min-w-0 truncate text-lg font-semibold text-slate-900">
            {title}
          </h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label={closeLabel}>
            <IconX size={18} />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Tables
 * ---------------------------------------------------------------------------------------------- */

export const TABLE = {
  wrap: 'overflow-x-auto',
  table: 'w-full border-collapse text-left text-sm',
  th: 'whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tracking-wide text-slate-600 uppercase',
  thNum: 'whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2 text-right text-xs font-semibold tracking-wide text-slate-600 uppercase',
  td: 'border-b border-slate-100 px-3 py-2 align-top text-slate-800',
  tdNum: 'border-b border-slate-100 px-3 py-2 text-right align-top whitespace-nowrap text-slate-800 tabular-nums',
};
