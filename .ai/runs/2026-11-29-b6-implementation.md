---
started: 2026-11-29
ended: 2026-11-29
outcome: success
agent: Codex
spec: .ai/specs/2026-11-29-seat-comparison.md
---

## Zadanie

Zatwierdzone porównanie maksymalnie trzech miejsc w bieżącym wydarzeniu. Implementacja i weryfikacja na `feat/seat-comparison`.

## Przebieg

- Sprawdzono punkt wyjścia `ce3f8dd`. Drzewo `src` odpowiada bazie `9ff82c7`.
- `61f8761` wprowadza stan porównania, kontekst odczytu obrazu, jawne
  kodowanie miniatur, dane per blok i dostępny dialog ładowany na żądanie.
- Przegląd React uwzględnił fokus natywnego dialogu, limit renderowania kart,
  obliczanie świeżości i ładowanie panelu przy pierwszym otwarciu.

## Weryfikacja

- Bazowy `npm run build` przeszedł. Moduł wejściowy `index-6w6m4vVK.js` miał 375 354 B, 118,07 kB gzip wg Vite i 117 640 B wg `gzip -n -c`.

- `npm run lint`, `npm run typecheck`, `npm run test` (272+1) i `npm run build`
  przeszły. Wejściowy `index-FGhxViy5.js` ma 120 653 B gzip, wzrost 3 013 B
  (2,94 KiB). Osobny moduł dialogu ma ok. 1,66 kB gzip wg Vite.
- Chromium 1440×900 WebGL2 SwiftShader, PL/EN potwierdził dodanie dwóch
  odległych foteli i zatoki, brak duplikatu, limit, trzy różne kadry
  535×360 (33 585, 42 995 i 30 954 B), pustą i pełną widownię, aktualizację
  dachu, oznaczenie starego profilu, odświeżenie wyłącznie na żądanie,
  fokus, Escape i powrót do dokładnego miejsca na tej samej scenie.
- Atrapowa blokada zachowała UUID, datę wygaśnięcia, koszyk i bilet ulgowy.
  Licznik zmalał z 276 do 57 s. Porównanie nie wykonało quote, create,
  release ani dodatkowego odczytu przy otwarciu panelu. Test zachował
  istniejące odświeżanie aktywnego bloku i własnej blokady.
- Chromium 390×844 w trybach WebGL2 i 2D potwierdził obsługę dotykiem,
  pionowy układ, rzeczywiste kadry i placeholder. Tryb 2D zweryfikował
  błąd jednego bloku, datę poprzedniego odczytu, wygaszenie po 30 s bez
  fetchu z panoramy, usunięcie i czyszczenie kart oraz reset przy zmianie
  wydarzenia. Brak poziomego overflow i błędów aplikacji w scenariuszach.
- Regresje jednostkowe i integracyjne sprawdzają obce ID, spóźnione wyniki
  R3F/native, podmianę karty przy usuwaniu i ponownym dodaniu, per-section
  świeżość oraz jednorazowy resize i odrzucenie zbyt ciężkiego obrazu.

## Wynik

B6 zweryfikowane lokalnie. Zrzuty i skrypt ponowienia są w
`docs/qa-evidence/seat-comparison-2026-11-29/`. Root obejrzał zrzuty oraz
potwierdził na integracji lint, typecheck, build, 273+1 testów i oba mobilne
scenariusze. Specyfikację przenosi root po integracji dowodów. Weryfikacja
nie obejmowała fizycznego GPU ani transakcji środowiska produkcyjnego.

## Lekcje

Uzupełniono `.ai/lessons/2026-11-21-crowd-mask-and-preview.md` o kontekst
kadru i przypisanie wyniku kodowania do konkretnej instancji karty.
