---
date: 2026-11-28
area: stadium-row-feedback
status: active
source: full authored row coverage regression
---

## Kontekst i przyczyna

Helper obrysu wyrzucał odcinek o jednym punkcie, bo Line wymaga więcej niż
jednego punktu. Znikały jednak realne miejsca przy alejkach: 20 rzędów w I-3
i narożnikach. Test z dwoma wielofotelowymi odcinkami tego nie wykrywał.

## Reguła

Zachowuj jednoelementowe odcinki i renderuj je osobnym widocznym symbolem.
Sprawdzaj pokrycie każdego miejsca wszystkich autorskich rzędów, nie tylko
syntetycznego odcinka. Obrys wyboru nie może zmieniać statusu fotela ani picking.
Przy powtórnym zgłoszeniu porównaj również opublikowane assets z lokalnym kodem.

## Jak sprawdzić

src/domain/rowHighlight.test.ts: pełne pokrycie 38 078 pozycji. Przed poprawką
test padał na I-3/rząd1. scripts/test-row-platforms.mjs: obrazy WebGL, marker
rzędu i dostępnych platform; uruchamiać również na produkcyjnym build preview.
