import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formatCount, formatMoney, intlLocale} from './format.ts';

test('mapuje locale aplikacji na locale Intl', () => {
  assert.equal(intlLocale('pl'), 'pl-PL');
  assert.equal(intlLocale('en'), 'en-GB');
});

test('formatuje PLN minor units jako walutę w obu locale', () => {
  assert.match(formatMoney('pl', 0, 'PLN'), /0,00\s*zł/);
  assert.match(formatMoney('pl', 1234, 'PLN'), /12,34\s*zł/);
  assert.match(formatMoney('en', 1234, 'PLN'), /PLN\s*12\.34/);
  assert.match(formatMoney('en', Number.MAX_SAFE_INTEGER, 'PLN'), /PLN/);
});

test('formatuje liczniki lokalnie', () => {
  assert.equal(formatCount('pl', 0), '0');
  assert.equal(formatCount('pl', 1234), '1234');
  assert.equal(formatCount('en', 1234), '1,234');
});

test('preserves every minor unit even at the safe integer limit in both locales',()=>{
 for(const locale of ['pl','en'] as const){
  const formatted=formatMoney(locale,Number.MAX_SAFE_INTEGER,'PLN');
  assert.equal(formatted.replace(/\D/g,''),String(Number.MAX_SAFE_INTEGER));
 }
});

test('odrzuca nieobsługiwane locale, niepoprawne minor units, count i walutę', () => {
  assert.throws(() => intlLocale('fr' as never), RangeError);
  for (const invalid of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => formatMoney('pl', invalid, 'PLN'), RangeError);
    assert.throws(() => formatCount('en', invalid), RangeError);
  }
  assert.throws(() => formatMoney('pl', 1, ''), RangeError);
  assert.throws(() => formatMoney('pl', 1, 'pln'), RangeError);
  assert.throws(() => formatMoney('pl', 1, 'NOTACURRENCY'), RangeError);
});
