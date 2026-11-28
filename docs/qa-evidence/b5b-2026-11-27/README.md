# B5b — odbiór lokalny

Zakres: dwie zamknięte prezentacje klubowe i PL/EN. To odbiór kodu lokalnego,
nie dowód publikacji na Vercel. Browser: Chromium, desktop 1440×900 i mobile
390×844; WebGL2 przez SwiftShader oraz fallback bez WebGL. Wszystkie wywołania
API w nowych testach flow są przechwycone przez lokalny fixture. Transakcje
produkcyjne nie były wykonywane w ramach B5b.

## Macierz kryteriów

| AC | Dowód |
|---|---|
| AC1 — profile i kontrast | `clubPresentation.test.ts`, `fullChart.test.ts`, `seatPicking.test.ts`; rzeczywisty SDK w `test-native-map-presentation.mjs`: zmienione kolory i focus, te same obiekty chartu, statusy, kamera, selection i owned hold. Browser obu palet we własnym 3D i 2D opisany w logach messages-and-profiles/native-presentation. `test-club-contrast.mjs`: rzeczywiste normal, hover, pointer active i keyboard focus-visible obu profili. |
| AC2 — kompletność PL/EN | `locale.test.ts` sprawdza klucze i placeholdery. Browser nawigacji/preview/modali w logu seat-and-hold-localization; `test-localized-buyer-flow.mjs` sprawdza EN quote → PL confirm → EN release → PL terminal. `test-legacy-presentation.mjs` zmienia aktywny hint CSS/WebGL bez wymiany węzła. |
| AC3 — dostępność i aktywny hold | Logi seat-and-hold-localization, messages-and-profiles i native-presentation: aria/status/błąd/terminal reagują na język; pełny App zachowuje UUID, expiry, koszyk i malejący countdown, bez nowych requestów przy locale/profilu. Trwały flow dodatkowo zachowuje quote podczas zmiany języka/profilu przed create. |
| AC4 — link i historia | `locale.test.ts`, `eventRoute.test.ts`, `fanSession.test.ts`; browser zmiany eventu i Back w ui-integration. Złe parametry wracają do zamkniętego defaultu. `test-locale-metadata.mjs` sprawdza również popstate i dokument. |
| AC5 — kwoty i payloady | `format.test.ts`, `liveHold.test.ts`, `seatHoldClient.test.ts`. Browser flow sprawdza dokładne items/version/avoidSingle quote i token create; jedna operacja każdego rodzaju. Nowa regresja granicy safe integer potwierdza dokładne grosze w obu językach. |
| AC6 — mały/duży ekran | Logi seat-and-hold-localization, messages-and-profiles i native-presentation: PL/EN, 2D i WebGL, oba rozmiary, obejrzane zrzuty, bez pageerror/console.error i overflow. Nowy flow obejmuje terminal mobile. Brak testu na fizycznym telefonie/czytniku pozostaje jawną granicą demo. |
| AC7 — bramki i lifecycle | Pełne lint/typecheck/test/build; test instrumentowany `build-presentation-probe.mjs` + `test-presentation-lifecycle.mjs`: dodatnie liczniki początkowe i bez dodatkowych wywołań ani zmiany referencji katalogu/geometrii. Build raportuje rozmiary; bez nowych zależności lub wymaganych requestów zewnętrznych. |

Wskazane logi znajdują się w `.ai/runs/` pod datami 2026-11-26/27 z prefiksem
`b5b-`. Historyczne stwierdzenia o braku API prezentacji zostały rozwiązane
w przyroście native-presentation; nie są aktualnymi blokadami.

## Kontrast rzeczywistego CSS

| Profil | Tekst primary (normal/hover/pressed/focus) | Tekst surface | Focus/surface | Focus/primary |
|---|---:|---:|---:|---:|
| poznan-demo | 5.41 | 15.56 | 17.74 | 3.28 |
| club-demo | 15.06 | 15.56 | 4.21 | 3.58 |

Obrys jest solid i ≥2 px. Disabled pozostaje osobnym stanem i nie jest
zaliczany jako aktywna kontrolka. Testy tokenów obejmują dodatkowo numery foteli.

## Powtórzenie bez dostępu do usług

Uruchomić `npm run build` i `npm run dev -- --port 4185` lub preview na 4186.
Istniejący pakiet Playwright wskazać przez `PLAYWRIGHT_MODULE`; nie instalować
zależności w projekcie wyłącznie do tego QA. `CHROMIUM_PATH` nadpisuje domyślny
`/usr/bin/chromium`.

```sh
QA_URL=http://127.0.0.1:4186 node --experimental-strip-types scripts/test-localized-buyer-flow.mjs
QA_URL=http://127.0.0.1:4186 node scripts/test-club-contrast.mjs
QA_URL=http://127.0.0.1:4186 node scripts/test-locale-metadata.mjs
QA_URL=http://127.0.0.1:4185 node scripts/test-native-map-presentation.mjs
QA_URL=http://127.0.0.1:4185 node scripts/test-legacy-presentation.mjs
```

Instrumentowany probe lifecycle ma osobny opis uruchomienia w logu
`2026-11-27-b5b-messages-and-profiles.md`. Nowe testy klienta nie zastępują
wcześniejszych testów transakcyjnych PostgreSQL/HTTP w innych pakietach.

## Granice wydania

Publikacja, migracja dostępnych platform i zmiany cloud są poza B5b.
Dokładna wersja SDK i SHA czterech modułów są celowo przypięte; ich zmiana
wymaga przeglądu rozszerzenia publicznego API. Duże chunki Stadium/native
pozostają znanym warningiem, bez deklaracji poprawy wydajności w tym pakiecie.
Stary legacy navigator ma odrębny przypadek stop=row przy arriveAtSeatEye;
nie został zmieniony ani użyty jako dowód aktywnej panoramy.
