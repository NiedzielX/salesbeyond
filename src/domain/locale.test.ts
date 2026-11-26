import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalizeLocaleParams, errorMessageKey, interpolate, isLocale, resolveLocale} from './locale.ts';

test('error presentation rejects inherited object keys and unknown codes',()=>{
 const messages={held:'hold.error.held'};
 assert.equal(errorMessageKey(messages,'held','generic'),'hold.error.held');
 for(const code of ['constructor','toString','__proto__','unknown'])assert.equal(errorMessageKey(messages,code,'generic'),'generic');
});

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

test('katalogi obejmują bezpieczne komunikaty serwera i stany holda', async () => {
  const [{default: pl}, {default: en}] = await Promise.all([
    import('../i18n/pl.ts'),
    import('../i18n/en.ts'),
  ]);
  const keys = [
    'hold.loadingService', 'hold.serviceUnavailable', 'hold.pendingQuote', 'hold.pendingCreate',
    'hold.pendingRelease', 'hold.pendingRefresh', 'hold.ambiguous', 'hold.quotedReady',
    'hold.released', 'hold.expired', 'hold.error.generic', 'hold.error.held', 'hold.error.unavailable',
    'hold.error.catalog_changed', 'hold.error.event_closed', 'hold.error.single_seat_gap',
    'hold.error.seat_limit', 'hold.error.below_minimum', 'hold.error.invalid_ticket_type',
    'hold.error.quote_expired', 'hold.error.quote_consumed', 'hold.error.rate_limited',
    'hold.error.not_found', 'hold.error.active_hold_exists', 'hold.error.invalid_request',
    'hold.error.idempotency_key_reused', 'hold.error.origin_not_allowed', 'hold.error.invalid_response',
    'hold.error.network_error', 'hold.error.backend_not_configured', 'hold.error.backend_unavailable',
    'hold.error.session_required', 'hold.error.companion_requires_bay', 'hold.error.invalid_price',
  ] as const;
  for (const key of keys) {
    assert.ok(pl[key], `Polish message for ${key}`);
    assert.ok(en[key], `English message for ${key}`);
  }
});
