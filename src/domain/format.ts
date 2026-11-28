export type Locale = 'pl' | 'en';

const locales: Readonly<Record<Locale, string>> = {
  pl: 'pl-PL',
  en: 'en-GB',
};

export function intlLocale(locale: Locale): string {
  if (locale !== 'pl' && locale !== 'en') throw new RangeError('Unsupported locale');
  return locales[locale];
}

function assertNonnegativeSafeInteger(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a nonnegative safe integer`);
}

export function formatMoney(locale: Locale, amountMinor: number, currency: string): string {
  intlLocale(locale);
  assertNonnegativeSafeInteger(amountMinor, 'amountMinor');
  if (!/^[A-Z]{3}$/.test(currency)) throw new RangeError('currency must be a three-letter uppercase code');

  const numberFormat = new Intl.NumberFormat(intlLocale(locale), {
    style: 'currency',
    currency,
  });
  const fractionDigits = numberFormat.resolvedOptions().maximumFractionDigits;
  if (fractionDigits === undefined) throw new RangeError('currency fraction digits are unavailable');
  // Dividing a safe integer as a Number can lose cents near MAX_SAFE_INTEGER.
  // Let Intl group the exact whole units, then insert the exact minor remainder.
  const scale = 10n ** BigInt(fractionDigits);
  const minor = BigInt(amountMinor);
  const fraction = String(minor % scale).padStart(fractionDigits, '0');
  return numberFormat.formatToParts(minor / scale)
    .map(part => part.type === 'fraction' ? fraction : part.value).join('');
}

export function formatCount(locale: Locale, count: number): string {
  assertNonnegativeSafeInteger(count, 'count');
  return new Intl.NumberFormat(intlLocale(locale), {maximumFractionDigits: 0}).format(count);
}
