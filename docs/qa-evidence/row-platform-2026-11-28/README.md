# Rząd i platformy — 2026-11-28

## Potwierdzone przyczyny

1. Lokalny helper gubił jednoelementowe odcinki po rozdzieleniu przy alejce.
   Dotyczyło to 20 rzędów: I-3/rzędy1–12, C1/C2/rzędy5 i30,
   C3/C4/rzędy19 i46. Nowy test wszystkich 38 078 pozycji najpierw padał,
   po poprawce przechodzi. Singleton otrzymuje pierścień; linie i pierścienie
   nie mają raycast i nie chowają się za geometrią krzeseł. Statusy foteli
   pozostają osobne: podkreślenie zajętego miejsca nie czyni go wolnym.
2. Publiczny alias nadal wskazywał starszy deployment
   `dpl_3akfbkDRBAoN1jCMEc9gWWcBRyZB`, assets `index-CKRB92_3.js` i
   `index-BcAI81q_.css`. CSS nie zawiera lokalnych row-actions/platform-symbol.
   Nie opublikowano dotychczas nowego rozmieszczenia dostępnych platform.

## Dowody

- lint/typecheck/build pass, 265 źródeł + 1 compiled API pass.
- `rowHighlight.test.ts`: każdy fotel każdego rzędu występuje dokładnie raz.
- `accessiblePlatforms.test.ts`: geometria i kolizje; root sprawdził dodatkowo
  komplet wszystkich ośmiu dostępnych ID i dokładne pozycje zatoki/opiekuna.
  Brak innych, niezmapowanych miejsc dostępnych w katalogu.
- `scripts/test-row-platforms.mjs`, Chromium WebGL2/SwiftShader na produkcyjnym
  build preview4187: II-2/1440×900, I-3/1440×900, III-2/390×844, I-3/390×844:
  pass. Jeden marker rzędu, platformy tylko w odpowiednich blokach, symbole
  34×34 px, brak poziomego overflow/pageerror/console.error. Wszystkie cztery
  obrazy obejrzane przez root. API wyłączone do lokalnego demo przez fixture.
- Pierwszy przebieg dev wykrył znane ostrzeżenie React/Html o synchronicznym
  unmount. Nie wyciszono go w teście; ponowiono na właściwym produkcyjnym
  bundle bez tych błędów. Nie deklarujemy naprawy starego warningu dev.
- Niezależny review Luny: brak blocking issues w poprawce.

Obrazy: [rzad](row-singleton-desktop.png), [platforma desktop](platform-desktop.png),
[platforma mobile](platform-mobile.png). Układ jest generycznym fixture demo,
nie oficjalnym planem dostępnych miejsc Enei.

## Odtworzenie

`npm run build`, następnie `npm exec vite preview -- --host 127.0.0.1 --port 4187`.
Uruchomić `scripts/test-row-platforms.mjs`, ustawiając PLAYWRIGHT_MODULE na
istniejącą instalację Playwright. QA_URL i CHROMIUM_PATH są opcjonalne.
Bez nowych zależności i bez operacji na produkcyjnej bazie.

## Do publikacji

Pakiet zawiera już wcześniejsze platformy/UX oraz lokalnie odebrane B5b.
Przed publikacją potrzebna jest zgoda właściciela na pakiet i przygotowaną
`database/20261126130000_accessible_platform_topology.sql`. Zmienia ona runId
ośmiu istniejących rekordów II-2 obu wydarzeń, zachowując ID/ceny/holdy.
Migracja i deploy nie zostały wykonane w tym przebiegu. Bez ich publikacji
publiczny link nadal pokazuje stary układ.
