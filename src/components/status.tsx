import type { IssueSeverity, OrderStatus } from '../domain/types';
import { useI18n } from '../i18n';
import { IconAlert, IconAlertCircle, IconCheckCircle, IconInfo, IconMinusCircle, IconUnlink } from './icons';
import { cx } from './ui';

/**
 * Status colours are reserved for states and always come with an icon and a label
 * (never colour alone). Icon tones are dark enough for 3:1 contrast on their tint.
 */
const ORDER_STATUS_STYLE: Record<OrderStatus, { box: string; icon: string; Icon: typeof IconInfo }> = {
  confirmed: { box: 'border-green-200 bg-green-50', icon: 'text-green-700', Icon: IconCheckCircle },
  review: { box: 'border-amber-200 bg-amber-50', icon: 'text-amber-700', Icon: IconAlert },
  unmatched: { box: 'border-orange-200 bg-orange-50', icon: 'text-orange-700', Icon: IconUnlink },
  excluded: { box: 'border-slate-200 bg-slate-100', icon: 'text-slate-500', Icon: IconMinusCircle },
};

export function StatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const { t } = useI18n();
  const { box, icon, Icon } = ORDER_STATUS_STYLE[status];
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-800', box, className)}>
      <Icon size={14} className={icon} />
      {t.status[status]}
    </span>
  );
}

export function StatusIcon({ status, size = 18 }: { status: OrderStatus; size?: number }) {
  const { icon, Icon } = ORDER_STATUS_STYLE[status];
  return <Icon size={size} className={icon} />;
}

const SEVERITY_STYLE: Record<IssueSeverity, { box: string; icon: string; Icon: typeof IconInfo }> = {
  error: { box: 'border-red-200 bg-red-50', icon: 'text-red-700', Icon: IconAlertCircle },
  warning: { box: 'border-amber-200 bg-amber-50', icon: 'text-amber-700', Icon: IconAlert },
  info: { box: 'border-navy-200 bg-navy-50', icon: 'text-navy-600', Icon: IconInfo },
};

export function SeverityBadge({ severity }: { severity: IssueSeverity }) {
  const { t } = useI18n();
  const { box, icon, Icon } = SEVERITY_STYLE[severity];
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-800', box)}>
      <Icon size={14} className={icon} />
      {t.severity[severity]}
    </span>
  );
}
