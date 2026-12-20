import { useId, useState } from 'react';
import type { CurrencyOrigin, FileKind, LoadedFile } from '../../app/files';
import { Field, Notice, Select, TextInput } from '../../components/ui';
import type { OrdersParseOptions } from '../../domain/normalize/normalize';
import type { DecimalSeparator } from '../../domain/parsers/amount';
import type { DayMonthOrder } from '../../domain/parsers/date';
import { useI18n } from '../../i18n';

interface FormatOptionsProps<O extends OrdersParseOptions> {
  file: LoadedFile<string, O>;
  dateMapped: boolean;
  currencyMapped: boolean;
  /** Where the default currency comes from, and which file is the other one. */
  currencyOrigin: { origin: CurrencyOrigin; other: FileKind };
  onChange: (patch: Partial<O>) => void;
  carrierName?: { value: string; onChange: (value: string) => void; visible: boolean };
}

/** Decimal separator, day/month order, default currency (and carrier name for single-carrier files). */
export function FormatOptions<O extends OrdersParseOptions>({
  file,
  dateMapped,
  currencyMapped,
  currencyOrigin,
  onChange,
  carrierName,
}: FormatOptionsProps<O>) {
  const { t } = useI18n();
  const id = useId();
  const [currencyDraft, setCurrencyDraft] = useState(file.options.defaultCurrency);
  // The default currency can change from outside (taken from the other file): follow it.
  const [shownCurrency, setShownCurrency] = useState(file.options.defaultCurrency);
  if (shownCurrency !== file.options.defaultCurrency) {
    setShownCurrency(file.options.defaultCurrency);
    setCurrencyDraft(file.options.defaultCurrency);
  }
  const currencyValid = /^[A-Za-z]{3}$/.test(currencyDraft.trim());
  const { detected } = file;

  const status = (isDetected: boolean) => (isDetected ? t.common.detected : t.common.toConfirm);
  const currencyHelp = (() => {
    if (currencyMapped) return t.import.defaultCurrencyHelp;
    switch (currencyOrigin.origin) {
      case 'user':
        return undefined;
      case 'file':
        return t.import.defaultCurrencyFrom.file;
      case 'otherFile':
        return t.import.defaultCurrencyFrom.otherFile(currencyOrigin.other);
      case 'fallback':
        return t.import.defaultCurrencyFrom.fallback;
    }
  })();

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field htmlFor={`${id}-decimal`} label={t.import.decimal} help={file.touched.decimalSeparator ? undefined : status(detected.decimalDetected)}>
          <Select
            id={`${id}-decimal`}
            value={file.options.decimalSeparator}
            onChange={(event) => onChange({ decimalSeparator: event.target.value as DecimalSeparator } as Partial<O>)}
          >
            <option value="dot">{t.import.decimalDot}</option>
            <option value="comma">{t.import.decimalComma}</option>
          </Select>
        </Field>
        {dateMapped && (
          <Field htmlFor={`${id}-date`} label={t.import.dateOrder} help={file.touched.dateOrder ? undefined : status(!detected.dateAmbiguous)}>
            <Select id={`${id}-date`} value={file.options.dateOrder} onChange={(event) => onChange({ dateOrder: event.target.value as DayMonthOrder } as Partial<O>)}>
              <option value="dmy">{t.import.dateDmy}</option>
              <option value="mdy">{t.import.dateMdy}</option>
            </Select>
          </Field>
        )}
        <Field
          htmlFor={`${id}-currency`}
          label={t.import.defaultCurrency}
          help={currencyHelp}
          error={currencyValid ? undefined : 'ISO 4217 (CHF, EUR, GBP…)'}
        >
          <TextInput
            id={`${id}-currency`}
            value={currencyDraft}
            maxLength={3}
            invalid={!currencyValid}
            autoComplete="off"
            spellCheck={false}
            className="uppercase"
            onChange={(event) => {
              const value = event.target.value.toUpperCase();
              setCurrencyDraft(value);
              if (/^[A-Z]{3}$/.test(value)) onChange({ defaultCurrency: value } as Partial<O>);
            }}
          />
        </Field>
        {carrierName?.visible && (
          <Field htmlFor={`${id}-carrier`} label={t.import.carrierName} help={t.import.carrierNameHelp}>
            <TextInput id={`${id}-carrier`} value={carrierName.value} maxLength={60} onChange={(event) => carrierName.onChange(event.target.value)} />
          </Field>
        )}
      </div>
      {dateMapped && detected.dateAmbiguous && !file.touched.dateOrder && <Notice tone="warning">{t.import.dateAmbiguous}</Notice>}
    </div>
  );
}

