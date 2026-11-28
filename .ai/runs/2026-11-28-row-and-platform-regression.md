---
started: 2026-11-28
ended: 2026-11-28
agent: root
spec: .ai/specs/2026-11-17-functional-stadium-mvp.md
outcome: success
---

## Zadanie

Właściciel ponownie wskazał niepełny rząd i przypadkowe położenie miejsc
dostępnych. Naprawa istniejącego zatwierdzonego UX; geometria platform według
`.ai/specs/implemented/2026-11-26-accessible-platform-layout.md`.
Bez samodzielnego wdrożenia lub zmiany cloud inventory.

## Przebieg

- Dwa ograniczone audyty read-only Luny. Root sprawdził ich wnioski na kodzie.
- Vercel alias wskazuje dpl_3akfbkDRBAoN1jCMEc9gWWcBRyZB; publiczny HTML
  ładuje index-CKRB92_3.js i index-BcAI81q_.css. CSS nie ma row-actions ani
  platform-symbol, obecnych lokalnie. Starszy opublikowany układ tłumaczy
  powtarzające się zgłoszenie dostępnych miejsc; nie deklarujemy publikacji.
- Rzeczywista lokalna luka rzędu: helper wyrzuca jednoelementowe odcinki.
  Root policzył 20 niepełnych rzędów w I-3 i narożnikach. Test całości przed
  poprawką, następnie zachowanie singletonu i widoczny marker bez raycast.
- Agent dostępności zgłosił brak fixture w swojej sesji; root odrzucił ten
  niepotwierdzony wniosek: plik istnieje, mapuje zatokę i opiekuna. Geometria
  nie jest przestawiana na podstawie samego raportu agenta.

## Weryfikacja

- Test rowHighlight najpierw exit1, po zmianie targeted 6/6 pass.
  /tmp/row-regression-before.log i /tmp/row-platform-after.log.
- Lint/typecheck/build pass; 265+1 testów pass. Logi
  /tmp/row-platform-{lint,types,tests,build}.log. Build 11.02s.
- Root sprawdził wszystkie osiem ID dostępnych: są dokładnie zbiorem zatok
  i opiekunów platform; pozycje zgodne z accessiblePlatformSurfaceForSeat,
  brak dodatkowych rozrzuconych zatok w lokalnym katalogu.
- Rzeczywisty WebGL na preview4187, cztery przypadki desktop/mobile, pass;
  /tmp/row-platform-browser-production.json. Root obejrzał wszystkie obrazy,
  trzy zapisano trwale w docs/qa-evidence/row-platform-2026-11-28.
- Dev-first browser wykazał znane warningi React/Html synchronicznego unmount;
  nie wyciszono ich, ponowiono ten sam test na produkcyjnym bundle bez błędów.
- Niezależny read-only review Luny poprawki rzędu: brak blocking issues.
- git diff --check i node --check nowego skryptu pass.

## Wynik

Naprawiony lokalny singleton i zasłanianie obrysu przez krzesła; nowa regresja
obejmuje całość stadionu. Platformy lokalnie są już spójne; publiczny bundle
jest starszy. Przygotowano konkretne dowody i listę publikacji z istniejącą
migracją topologii. Nie wykonano deployu/migracji ani zmiany danych/sekretów.

## Lekcje

.ai/lessons/2026-11-28-row-highlight-singletons.md: singleton też jest rzędem;
test pełnego katalogu oraz porównanie produkcyjnego bundle.
