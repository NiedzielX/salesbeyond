---
started: 2026-11-29
ended: 2026-11-30
agent: c4b_checkout_ui, c4b_ui_finish
spec: .ai/specs/2026-11-29-stripe-sandbox-checkout.md
outcome: success
---

## Zadanie

Przygotować i zweryfikować klienta oraz panel płatności testowej Stripe Checkout w gałęzi `feat/sandbox-checkout-ui`.

## Przebieg

Prace wznowiono w worktree opartym na `28e041c`. Potwierdzona blokada v2 otwiera przygotowanie zamówienia, a osobny link otwiera hostowany Checkout. Zegar zamówienia wyświetla osobny termin. Bieżące zamówienie i potwierdzenie płatności pochodzą z API sesji. Aktywne zamówienie blokuje modyfikacje koszyka, blokady i wydarzenia również po zwolnieniu źródłowej blokady. Po potwierdzeniu płatności aplikacja usuwa z koszyka wyłącznie kupione miejsca i pozostawia potwierdzenie w panelu.

Klient zapisuje identyfikator blokady przed zgłoszeniem startu i używa go jako klucza przy ponowieniu po niepewnej odpowiedzi lub odświeżeniu strony. Serwer rozstrzyga status i budżet ponowienia. Przed jawnym wyjściem do Stripe aplikacja zapisuje w sesji karty język i profil klubu związane z identyfikatorem zamówienia i wydarzenia. Powrót bez tych parametrów odtwarza zapisany wygląd, a status nadal odczytuje z API.

Sprawdzenie istniejącego diffu wykazało błąd ładowania konstruktora z właściwościami parametrowymi w trybie Node `--experimental-strip-types`. Test odtwarzania blokady wykrywa również utratę metadanych pary zatoka/opiekun. Konstruktory używają jawnych właściwości, a snapshot potwierdzonej blokady zachowuje typ i pola pary.

## Weryfikacja

- `node --experimental-strip-types --test src/domain/checkoutFlow.test.ts src/domain/checkoutPresentation.test.ts src/domain/liveHold.test.ts src/integrations/checkoutClient.test.ts src/integrations/seatHoldClient.test.ts` — 55 zaliczonych.
- `npm run lint` i `npm run typecheck` — zaliczone.
- `git diff --check` — zaliczone.
- Pełne bramki i przeglądarkę z atrapą płatności prowadzi integracja C4b. Rzeczywisty Stripe sandbox E2E pozostaje odłożony wraz z decyzją o koncie.

## Wynik

Zakres klienta i UI gotowy do integracji. Testy pokrywają m.in. utraconą odpowiedź startu, odtworzenie statusu bez parametrów prezentacji, obcy identyfikator, chwilowy brak konfiguracji, niepewne anulowanie, zmianę ceny w odpowiedzi i zachowanie metadanych dostępności.

## Lekcje

Pola pary miejsc muszą przejść przez potwierdzoną blokadę do porównania snapshotu checkoutu. Sam poprawny parser API nie wystarcza, jeżeli kontroler odrzuca pola podczas projekcji danych.
