export type Locale = 'pl' | 'en';

export function isLocale(value: unknown): value is Locale {
  return value === 'pl' || value === 'en';
}

/** Error codes select only explicitly configured keys, never inherited names. */
export function errorMessageKey<K extends string>(messages:Readonly<Record<string,K>>,code:string,fallback:K):K{
 return Object.hasOwn(messages,code)?messages[code]:fallback;
}

export function resolveLocale(urlLocale: string | null, storedLocale: string | null): Locale {
  if (urlLocale !== null) return isLocale(urlLocale) ? urlLocale : 'pl';
  return isLocale(storedLocale) ? storedLocale : 'pl';
}

export function interpolate(template: string, params: Record<string, string | number> = {}): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (_match, name: string) => {
    if (!Object.hasOwn(params, name)) throw new RangeError(`Missing translation parameter: ${name}`);
    return String(params[name]);
  });
}

export function canonicalizeLocaleParams(search: string, locale: Locale): string {
  const source = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const clubValue = source.get('club');
  const club = clubValue === 'club-demo' || clubValue === 'poznan-demo' ? clubValue : 'poznan-demo';
  const canonical = new URLSearchParams();
  for (const [key, value] of source) {
    if (key !== 'lang' && key !== 'club') canonical.append(key, value);
  }
  canonical.set('lang', locale);
  canonical.set('club', club);
  return `?${canonical.toString()}`;
}
