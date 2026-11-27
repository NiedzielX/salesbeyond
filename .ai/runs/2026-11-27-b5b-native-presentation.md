---
started: 2026-11-27
ended: 2026-11-27
agent: root
spec: .ai/specs/2026-11-26-club-presentation-and-localization.md
outcome: success
---

# B5b — publiczne API prezentacji silnika

## Zadanie

Kontynuacja po `cb103e7`, czyste drzewo i 256+1 testów jako ostatni stan
zweryfikowany. Domknąć live paletę native i live hint legacy, zachowując
geometrię, pozycję kamery, zaznaczenia, dostępność oraz hold. Bez publikacji.

## Przebieg

- Dwie ograniczone analizy Luny: dokładna ścieżka re-ink native 2D oraz
  aktualizacja hintu aktywnej sesji legacy. Bez równoległych zapisów do SDK.
- Implementacja: niewielkie jawne rozszerzenie API przypiętego
  runtime, jako odtwarzalny lokalny patch sprawdzający wersję i hash. Aplikacja
  ma wywoływać publiczną metodę, bez prywatnych selektorów/properties runtime.
  Brak nowej zależności lub zmiany wersji SDK; oryginalne pliki i nagłówki
  zachowane poza minimalną zmianą prezentacji.
- Audyt wykazał istniejące publiczne setCategoryColourOverride. Rozszerzenie
  setPresentation aktualizuje theme, pierścienie i markery oraz korzysta z tej
  metody do ponownego malowania/cache. Nie używa setChart ani remountu.
- Build Vite i esbuild optimizeDeps otrzymują ten sam transform czterech
  modułów ESM, sprawdzający wersję i SHA całości. Hash definicji w nazwie
  pluginu unieważnia cache optymalizatora. Brak zmian node_modules/lockfile.
- Legacy ma jawny port prezentacji, bufor ostatniego hintu w sesji i
  uzgodnienie tekstu po asynchronicznym otwarciu panoramy. Adapter mapy
  deduplikuje identyczne palety i ignoruje aktualizacje po dispose.
- Numery foteli dobierają czarny/biały tekst o kontraście co najmniej 4.5.
- Commity fundamentu: 20082aa, c08ced9; integracja w commicie tego logu.

## Weryfikacja

- npm run lint, npm run typecheck, npm test, npm run build: pass;
  263 testy źródeł + 1 test skompilowanego API. Logi poleceń:
  /tmp/b5b-native-release-tests.log i /tmp/b5b-native-release-build.log.
- Testy transformacji: wszystkie cztery rzeczywiste moduły, SHA, idempotencja,
  odmowa innej wersji/źródła, parse esbuild; pliki zainstalowane nietknięte.
- PLAYWRIGHT_MODULE=/opt/codex/cua_node/lib/node_modules/playwright/index.mjs
  node scripts/test-native-map-presentation.mjs: pass na dev 4185.
  Rzeczywisty SDK: kolory/fokus/selection zmienione, te same obiekty chartu,
  foteli, kamera, statusy, owned hold i wybór, zero dodatkowych callbacks.
  Wynik /tmp/b5b-native-retained-regression.json; obejrzane before/after PNG.
- Analogiczny scripts/test-legacy-presentation.mjs: pass. Ten sam węzeł hintu
  EN→PL→EN dla CSS fallback i aktywnej panoramy WebGL. Ten sam canvas/kamera;
  390×844 i 1440×900 bez overflow/błędów. Wynik
  /tmp/b5b-legacy-retained-regression.json. Obejrzany aktywny WebGL screen
  /tmp/b5b-legacy-webgl-active.png. Gradient jest syntetycznym źródłem testowym,
  nie materiałem stadionu. Geometryczny POV bez getSeatView nie montuje hintu.
- Pełny App, produkcyjny bundle na preview 4186, kontrolowane same-origin API:
  /tmp/b5b-production-app.mjs → /tmp/b5b-native-production-app.json: pass.
  Desktop i mobile: hold UUID/expiry/koszyk/natywny DOM zachowane; countdown
  maleje, locale/profil nie dodają żądań. Obejrzany mobile screen
  /tmp/b5b-hold-profile-390.png; brak błędów i overflow.
- /tmp/b5b-full-flow.mjs → /tmp/b5b-full-flow.json: pass, bundle preview.
  EN quote → PL confirm → EN release → PL terminal; dokładnie 1 quote POST,
  1 create POST, 1 release DELETE. Cena 8500 minor units i hold pointer
  zachowane. Obejrzany /tmp/b5b-flow-release-pl-mobile.png.
- React checklist: inicjalizacja lazy i cleanup zachowane, najnowszy profil
  dociera po async mount, efekt profilu nie odtwarza renderera; bez nowych
  requestów. Przegląd własnego diffu bez dodatkowych zmian zakresu.
- Build main 374.64 kB (gzip 117.83), native 564.52 (175.47), Stadium
  1035.49 (291.95); main poprzedniego przyrostu ~374 kB, przed B5b ~366 kB.
  Brak nowych zależności; nie ogłaszamy optymalizacji ciężkiego SDK.

## Wynik

Zamknięte dwie luki API prezentacji. B5b pozostaje in-progress do końcowego
zestawienia wszystkich AC. Test App używa mocka transportu, nie potwierdza
nowych transakcji Supabase. Brak publikacji, migracji i zmian sekretów.
Stary legacy navigator ma osobny przypadek stop=row przy arriveAtSeatEye;
nie zmieniono go w tym przyroście i nie użyto jako dowodu panoramy. Główny
custom3D i buyer flow nie przechodzą przez tę testową ścieżkę.

## Lekcje

Zaktualizowano .ai/lessons/2026-11-27-native-theme-lifecycle.md: publiczny
repaint, identyczny transform obu bundlerów, cache i snapshot iteracji Map.
