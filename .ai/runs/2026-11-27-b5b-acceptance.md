---
started: 2026-11-27
ended: 2026-11-28
agent: root
spec: .ai/specs/2026-11-26-club-presentation-and-localization.md
outcome: success
---

## Zadanie

Końcowa macierz AC B5b po 0bc276a. Przegląd dowodów, utrwalenie powtarzalnej
regresji flow klienta i uzupełnienie konkretnych luk. Bez publikacji i migracji.

## Przebieg

- Czyste drzewo na starcie. Jeden niezależny reviewer Luna, read-only,
  ograniczony do AC i istniejących dowodów, bez ponawiania pełnych bramek.
- Dotychczasowy browser quote/create/release był tylko w /tmp. Przenosimy
  kontrolowany fixture transportu do scripts; bez nowych zależności/DB.

## Weryfikacja

- Niezależny review Luny: AC2–AC7 wykazane; AC1 wymagał realnych stanów CSS.
  Root sprawdził istniejące testy tokenów i dodał browser normal/hover/active/
  focus-visible. Oba profile pass; ratio i kroki w docs/qa-evidence/b5b-2026-11-27.
- Nowy test granicy safe integer odtworzył zgubiony grosz w formatMoney.
  BigInt whole/remainder + Intl.formatToParts naprawia oba locale. Review
  Luny bez uwag. Red/green: /tmp/b5b-amount-before.log, b5b-amount-after.log.
- Pełne końcowe bramki: lint/typecheck/build pass, 264+1 testów pass.
  /tmp/b5b-final-{lint,types,tests,build}.log. Build 13.45 s; znany warning
  dużych chunków bez zmiany zakresu optymalizacji.
- Trwały scripts/test-localized-buyer-flow.mjs: pass po buildzie;
  /tmp/b5b-final-flow.json. Quote zachowany przez zmianę locale i profilu,
  jedna wycena, jedna blokada i jedno zwolnienie. Dokładny payload sprawdzony.
- scripts/test-club-contrast.mjs: 8 kombinacji pass; minimum text/primary5.41,
  text/surface15.56, focus/primary3.28 i focus/surface4.21. Root obejrzał
  /tmp/b5b-contrast-club-demo.png. Brak pageerror.

## Wynik

B5b odebrane lokalnie, macierz AC1–AC7 zapisana w trwałym QA README.
Bez publikacji i cloud DB. 2026-11-28 właściciel wskazał ponownie problemy
rzędu/platform; ich osobny przebieg ma pierwszeństwo po zamknięciu tego etapu.

## Lekcje

Stosujemy istniejącą lekcję native-theme-lifecycle i rozdział dowodu klienta
od transakcji produkcyjnych.
