import { useAppState } from '../app/state';
import { useI18n } from '../i18n';
import { Segmented } from './ui';

/** Currency filter shared by the result pages (currencies are never mixed or converted). */
export function CurrencySwitch() {
  const { t } = useI18n();
  const { state, dispatch } = useAppState();
  const currencies = state.result?.currencies.map((summary) => summary.currency) ?? [];
  if (currencies.length < 2) return null;
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-slate-600">{t.dashboard.currency}</span>
      <Segmented
        label={t.dashboard.currency}
        options={currencies.map((currency) => ({ value: currency, label: currency }))}
        value={state.currency ?? currencies[0] ?? ''}
        onChange={(currency) => dispatch({ type: 'setCurrency', currency })}
      />
    </div>
  );
}
