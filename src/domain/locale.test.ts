import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalizeLocaleParams, interpolate, isLocale, resolveLocale} from './locale.ts';

test('locale jest zamknięte do pl/en; URL ma pierwszeństwo, a błędny jawny wybór daje pl', () => {
  assert.equal(isLocale('pl'), true);
  assert.equal(isLocale('en'), true);
  assert.equal(isLocale('en-GB'), false);
  assert.equal(resolveLocale('en', 'pl'), 'en');
  assert.equal(resolveLocale('fr', 'en'), 'pl');
  assert.equal(resolveLocale('invalid-value-that-is-too-long', 'en'), 'pl');
  assert.equal(resolveLocale(null, 'en'), 'en');
  assert.equal(resolveLocale(null, 'fr'), 'pl');
  assert.equal(resolveLocale(null, null), 'pl');
});

test('interpoluje nazwane parametry i zgłasza brak wartości', () => {
  assert.equal(interpolate('Do {amount} dla {scope}', {amount: 65, scope: 'Sektor A'}), 'Do 65 dla Sektor A');
  assert.throws(() => interpolate('Witaj {name}'), RangeError);
});

test('kanonizuje lang i club po istniejących parametrach bez utraty ich wartości', () => {
  assert.equal(canonicalizeLocaleParams('?event=demo&seat=A-1&lang=fr&lang=en&club=bad&club=club-demo&renderer=local', 'pl'), '?event=demo&seat=A-1&renderer=local&lang=pl&club=poznan-demo');
  assert.equal(canonicalizeLocaleParams('?event=demo&club=club-demo&lang=en', 'en'), '?event=demo&lang=en&club=club-demo');
  assert.equal(canonicalizeLocaleParams('', 'pl'), '?lang=pl&club=poznan-demo');
});

test('katalogi pl/en mają te same klucze i nazwane placeholdery', async () => {
  const [{default: pl}, {default: en}] = await Promise.all([
    import('../i18n/pl.ts'),
    import('../i18n/en.ts'),
  ]);
  assert.deepEqual(Object.keys(en).sort(), Object.keys(pl).sort());
  const placeholders = (value: string) => [...value.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)].map(match => match[1]).sort();
  for (const key of Object.keys(pl) as (keyof typeof pl)[]) {
    assert.deepEqual(placeholders(pl[key]), placeholders(en[key]), `${key} placeholders`);
  }
});
