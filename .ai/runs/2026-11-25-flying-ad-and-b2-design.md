---
started: 2026-11-25
ended: 2026-11-26
agent: root
spec: .ai/specs/2026-11-26-accessible-seating-and-event-config.md
outcome: partial
---

# Latająca reklama i projekt B2

## Zadanie

Usunąć wizualną regresję reklamy Beyond zgłoszoną przez właściciela oraz przygotować
zatwierdzalną specyfikację B2: zatoki dla wózków, miejsca opiekuna, filtrowanie,
spójność 2D/3D/quote/hold i backendowe źródło konfiguracji wydarzenia.

## Przebieg

- Kadr właściciela wskazał ciemny, odłączony cień panelu reklamowego nad bramką.
- Dodano najpierw czerwony test, który potwierdził brak jawnego wyłączenia cienia.
- Panele i litery Beyond zachowano na szarych powierzchniach, ale otrzymały
  `castShadow: false`; pozostała architektura nadal rzuca cienie.
- Wykorzystano krótkie przeglądy delegowane do oceny B2 i źródła regresji reklamy.
- Zapisano draft B2 z atomową relacją zatoka/opiekun oraz backendowym źródłem
  polityki i typów biletów. Implementacja czeka na zatwierdzenie specyfikacji.

## Weryfikacja

- `node --experimental-strip-types --test src/integrations/beyondAdvertising.test.ts`
  przed poprawką: 1 pass / 1 fail, oczekiwane `undefined` zamiast `false`.
- Ten sam test po poprawce: 2 pass / 0 fail.
- `npm run lint`: pass.
- `npm run typecheck`: pass.
- `npm test`: pass, 215 testów źródłowych i 1 test skompilowanego API.
- `npm run build`: pass; pozostało wcześniejsze ostrzeżenie o rozmiarze chunka sceny.
- Przeglądarka automatyczna potwierdziła działający fallback 2D, lecz w sesji nie
  udostępniła WebGL. Wizualnego odbioru sceny 3D nie zaliczono na tej podstawie.

## Wynik

Poprawka reklamy przeszła bramki kodowe. Specyfikacja B2 jest kompletna, ale
pozostaje draftem i wymaga jawnego zatwierdzenia przed implementacją.

## Lekcje

Zaktualizowano istniejącą lekcję `2026-11-21-beyond-placement.md` o zakaz
odłączonych cieni reklamy.
