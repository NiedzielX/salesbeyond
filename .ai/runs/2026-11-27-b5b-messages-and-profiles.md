---
started: 2026-11-27
ended: 2026-11-27
agent: root
spec: .ai/specs/2026-11-26-club-presentation-and-localization.md
outcome: partial
---

# B5b — komunikaty, scena i profile

## Zadanie

Kontynuacja zatwierdzonego B5b po `350e156`. Stan wyjściowy: czyste drzewo,
ostatnie bramki 250+1 pass, spec in-progress. Bez zmian infrastruktury/deployu.

## Przebieg

- Root: komunikaty wyboru, sesji i routingu przechowują klucz/parametry, aby
  zmieniały język także po wyświetleniu bez ponawiania operacji.
- Luna w izolowanym worktree: teksty tooltipów i oznaczeń 3D, bez geometrii.
- Druga Luna: ograniczony read-only audit integracji palety i lifecycle.
- `96dd766`: deskryptory komunikatów i URL-only hook prezentacji; początkowa
  paleta native chart i reaktywne kolory własnego fallbacku.
- `5fad970`, `61b75b6`: teksty 3D oraz waluta sceny/odświeżanie aria legacy.
- `2a81c2b`: jednostka palety instancji Luny; root przejrzał diff i podłączył
  paletę w Stadium bez zmiany zależności efektu tworzącego transformacje.
- Root poprawił etykietę trybuny koszyka (bez „Stand Trybuna II”) i podłączył
  walutę wydarzenia w App. Dla ceny tooltipu odzyskuje całkowite minor units
  przez Math.round, jak w pozostałych widokach, bez zmiany kwoty domenowej.
- `9719255`: końcowe podłączenie palety i waluty. Instrumentacja wykryła
  regenerację całego katalogu przy popstate wyłącznie dla walidacji fotela.
  `ea6e402` zastępuje ją isSeatInEvent: jeden odczyt indeksu, zamknięta lista
  eventów i filtr legacy. Ceny/statusy/renderowanie pozostają bez zmiany.

## Weryfikacja

- Lint, typecheck, 256 source tests + 1 compiled API oraz build: pass.
  Warning istniejącego chunku Stadium >500 kB pozostaje.
- Trzy nowe testy deskryptorów obejmują aktualizację istniejącego komunikatu,
  priorytety bootstrapu/odrzucone pozycje i zamknięte mapowanie routingu/reguł
  z rzeczywistym limitem eventu. Test palety chroni instancje, macierze i
  semantykę zajętości/koszyka. Test chartu sprawdza te same ID i współrzędne.
  Początkowa asercja referencji chartA/legacy-seat===chartB/legacy-seat była
  błędna (legacy sectorSeats od dawna tworzy rekordy); skorygowano test na
  niezmienione dane. Nie zmieniano generatora legacy dla dopasowania do testu.
- Browser WebGL SwiftShader 1440×900 / 390×844: zmiana profilu oraz PL/EN
  zachowuje ten sam canvas i koszyk, marker ROW/RZĄD reaguje. Niebieskie i
  neutralne fotele obejrzane na zrzutach. Zero pageerror i overflow.
- Browser z wymuszonym brakiem WebGL 1440/390: istniejący komunikat dodania i
  zmiany biletu przełącza język, zapis wyboru pozostaje identyczny. Odmowa
  localStorage daje tłumaczony komunikat i działające demo. Zrzuty obejrzane.
  Harness najpierw używał błędnego selektora basket-message, potem za wcześnie
  porównywał zapis przed automatycznym 3d→map. Po oczekiwaniu na zapis surface
  map przechodzi; koszyk nigdy nie znikał, różniło się tylko surface.
- Początkowy native plan obu profili na desktopie: obejrzane różne palety,
  bez zmiany danych. Live native palette nie jest udawana; ograniczenie niżej.
- Pełny App z mockiem API i prawdziwymi danymi zatoki: root odtworzył test
  agenta i dodał asercje. Hold pointer, koszyk=1, dziecko DOM renderera i
  requestCounts pozostały identyczne po PL/EN i popstate profilu. Countdown
  1:54→1:52→1:52→1:51→1:50, zero quote/create, pageerror i overflow przy
  1440×900 oraz 390×844. Mock expiry stałe; to test klienta, bez transakcji cloud.
  Dowód `/tmp/b5b-hold-profile-evidence.json`; zrzut mobile obejrzany przez root.
  Oczekiwanie agenta na webgl-error było błędem harnessu: produkcyjna logika
  przechodzi bezpośrednio do planu 2D. Root sprawdził właśnie ten fallback.
- Lokalny build produkcyjny na 4178: mobile WebGL, locale/profile zmienione,
  zero console.error i pageerror. Nie jest to deploy na Vercel.
- Główny JS 366.98→374.38 kB (gzip116.41→117.68); Stadium1035.06→1035.49 kB
  (gzip291.94→291.95), CSS46.99 kB. Bez nowej zależności.
- Instrumentowany test ujawnił route isValidSeat→seatsForEvent: przed poprawką
  StrictMode baseline geometria=2/katalog=4, po profilu katalog=5. To dodatkowa
  tablica 38 078 rekordów, choć memoizowana scena pozostawała ta sama.
  Po poprawce: geometria=2/katalog=2 i bez zmian po locale oraz profilu;
  identyczne referencje. Root przejrzał i ponowił probe, następnie zapisał
  przenośne build-presentation-probe.mjs i test-presentation-lifecycle.mjs w
  scripts. Oba node --check i rzeczywisty browser runner: pass. Test asertuje
  dodatnie wartości bazowe (brak pozornego 0→0) i ścisłą tożsamość referencji.
  Wynik `/tmp/b5b-presentation-regression.json`; dwa znane ostrzeżenia React
  development o synchronicznym unmount są jawnie raportowane. Produkcyjny
  bundle, sprawdzony oddzielnie, nie zgłaszał console.error/pageerror.

### Ponowienie probe

Przy uruchomionym dev :4177 (style), wykonać `node scripts/build-presentation-probe.mjs`,
udostępnić `/tmp/b5b-ac7-site` przez `python3 -m http.server 4183 --bind 127.0.0.1
--directory /tmp/b5b-ac7-site`, następnie `PLAYWRIGHT_MODULE=<ścieżka do istniejącego
pakietu Playwright> node scripts/test-presentation-lifecycle.mjs`. QA_SITE, QA_URL
i CHROMIUM_PATH pozwalają zmienić lokalizacje. Bez dodawania zależności projektu.

## Wynik

Zaimplementowany kolejny przyrost zatwierdzonego B5b, bez publikacji/migracji.
Spec nadal in-progress. Natywny silnik nie ma publicznego setTheme: setChart
rekonstruuje warstwy, resetuje stan i dopasowuje widok. Zatem początkowy profil
mapy działa, ale zmiana całej palety native 2D w istniejącej sesji pozostaje
otwarta; nie przebudowujemy chartu ani nie resetujemy stanu, żeby ją upozorować.
Legacy lookAroundHint jest ustawiany przy tworzeniu sesji; pusty string
włącza domyślne angielskie zdanie, nie ukrywa go. Jego live tłumaczenie wymaga
API silnika. Własna scena 3D i jej oznaczenia reagują bez remountu.

## Lekcje

`.ai/lessons/2026-11-27-native-theme-lifecycle.md` — ograniczenia publicznego API
motywu i legacy hintu oraz zachowanie stanu przy zmianie prezentacji.
