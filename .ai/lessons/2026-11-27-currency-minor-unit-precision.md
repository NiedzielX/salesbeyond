---
date: 2026-11-27
area: money-formatting
status: active
source: B5b AC5 regression before/after test
---

## Kontekst

Formatter przyjmował całkowite minor units do Number.MAX_SAFE_INTEGER.
Test graniczny sprawdzał wyłącznie obecność symbolu PLN, więc nie wykrył
utraty grosza: 9007199254740991 dawało prezentację kończącą się na 90, nie 91.

## Przyczyna

Dzielenie bezpiecznej liczby całkowitej przez 100 jako Number tworzy wartość
zmiennoprzecinkową bez wystarczającej precyzji części ułamkowej.

## Reguła

Rozdzielaj całkowite jednostki i resztę minor units w BigInt przed formatowaniem
dużych kwot. Zachowuj układ Intl.formatToParts, podstawiając dokładną resztę.
Testuj cyfry wyniku, a nie tylko symbol waluty, szczególnie na granicy kontraktu.
Nie przenoś sformatowanego tekstu ani BigInt do payloadów API: domena nadal
operuje na sprawdzonych całkowitych Number minor units.

## Jak sprawdzić

`node --experimental-strip-types --test src/domain/format.test.ts`; regresja
obu locale najpierw odtworzyła różnicę 9007199254740990/9007199254740991,
po poprawce przechodzi. Zwykłe kwoty i odrzucenie ujemnych wartości zachowane.
