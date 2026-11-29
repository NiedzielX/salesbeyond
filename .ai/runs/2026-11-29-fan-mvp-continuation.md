---
started: 2026-11-29
ended: 2026-11-29
agent: root
spec: .ai/specs/2026-11-17-functional-stadium-mvp.md
outcome: success
---

## Zadanie

Właściciel zlecił kontynuację z agentami. Czyste drzewo9ff82c7, produkcja
f61fab0,265+1 testów i poprzedni odbiór aktualnych zmian zakończony.
Nie powtarzamy zakończonych migracji, holdów, lokalizacji ani platform.

## Przebieg

- Luna: aktualny audyt rzeczywiście brakujących funkcji. Wynik: nie znaleziono
  konkretnej luki w zaimplementowanym, zatwierdzonym flow; część historycznych
  zapisów draftu parity i planu nie odzwierciedla aktualnego kodu.
- Druga Luna: konkretna browser macierz widowni i POV na produkcji, bez
  mutacji backendu/holdów; artefakty wyłącznie /tmp do weryfikacji root.
- Root: sprawdzenie dowodów i statusów wcześniejszych zatwierdzonych pakietów;
  przygotowanie konkretnego następnego feature do review, bez implementacji
  niezatwierdzonego zakresu.

## Weryfikacja

- B1: produkcyjny browser desktop/mobile, cenyA65/B78, replace fotela,
  A/B Back/Forward i dwa różne koszyki odtworzone poprawnie, błędy/overflow0.
  Root przejrzał skrypt i JSON oraz obrazy. Nie zamykamy całego B1: AC4 i
  dodatkowe races/deep-link cases pozostają osobnymi krokami.
- Agentowy C5 początkowo nie dostarczył właściwych scen: obrazy nad foldem,
  nieistniejący seatId i timeout0. Root odrzucił ten dowód, zatrzymał dalsze
  próby agenta i sam wykonał ograniczony test po onReady, na prawidłowych ID,
  ze screenshot elementu viewport i timeout30s.
- Root C5: trzy perspektywy WebGL2, crowd empty/full/empty, same seat/canvas,
  brak błędów/overflow, sześć obrazów obejrzanych. Nie jest to pomiar realGPU.
- Trwałe skrypty i JSON/PNG: docs/qa-evidence/fan-mvp-2026-11-29.
- Pełne bramki: lint/typecheck/build pass,265+1 testów, build10.55s;
  /tmp/20261129-{lint,typecheck,tests,build}.log. Node --check obu QA probes
  i git diff --check pass. Znany warning dużych chunków bez regresji runtime.
- Draft B6 po niezależnym świeżym review Luny doprecyzował capture ID/generation,
  per-section freshness, explicit refresh, limit pamięci i budżet buildu.
  Zapytano właściciela przez async o zatwierdzenie; brak odpowiedzi nie jest zgodą.

## Wynik

Kontynuacja dała nowy produkcyjny dowód historii/koszyków i rzeczywistych
widoków z symulowaną widownią. Poprawiono nieaktualne twierdzenie B1 o braku
backendu drugiego eventu. Nie znaleziono potwierdzonego błędu produktu w tych
przebiegach i nie wprowadzano fikcyjnych poprawek. B6 czeka na decyzję;
bez implementacji draftu, nowych migracji lub publikacji.

Po tym przyroście podjęto następny zatwierdzony krok B1 AC4: agent testuje
własny anonimowy hold demo i blokadę zmiany eventu przez chooser/historię/URL,
z obowiązkowym release i cleanupem. Log pozostaje otwarty do wyniku.

## Zamknięcie przebiegu

Właściciel następnie jawnie zatwierdziłB6; implementacja ma osobny log.
B1 active hold: chooser/Back/Forward/manual URL blokują przejścieA→B,
release odblokowuje wybór. Osobny realny quote/create/release eventB pass.
Cleanup obu sesji zweryfikowany, brak aktywnego holda. Root obejrzał obrazy
oraz zapisał JSON/skrypty w katalogu evidence. Poprzednie „czeka na decyzję”
i „agent testuje” opisują stan sprzed tej aktualizacji.
Przy oglądaniu obrazów holda wykryto rzeczywistą regresję cenyB (94 zamiast78);
naprawa i testy mają osobny log2026-11-29-event-b-basket-price.md.
Bez nowej migracji i publikacji w tym przebiegu.

## Lekcje

Zaktualizowano .ai/lessons/2026-11-21-crowd-mask-and-preview.md: browser
proof musi sprawdzać kanoniczny ID i faktyczny viewport po zakończeniu lotu.
