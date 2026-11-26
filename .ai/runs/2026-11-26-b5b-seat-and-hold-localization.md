---
started: 2026-11-26
ended: 2026-11-26
agent: root
spec: .ai/specs/2026-11-26-club-presentation-and-localization.md
outcome: partial
---

# B5b — karta miejsca, blokada i przeglądanie stadionu

Po ukończeniu platform (`fa97618`) kontynuujemy zatwierdzone B5b.
Root wydziela SeatPreviewCard i namespace tekstów karty/akcji. Luna tłumaczy
LiveHoldPanel w osobnym worktree, bez zmian hooka lub żądań API.

## Niezmienniki

- Karta wyświetla dokładne minor units live inventory i event.currency.
- Podgląd, dodanie/usunięcie, przelot i powrót zachowują istniejące handlery.
- Locale nie kluczuje/remontuje eventu ani holda i nie uruchamia mutacji.
- Zmiany katalogów root i agenta zostaną scalone z zachowaniem obu namespace.

## Przebieg

- `84751df`: wydzielona karta fotela i komunikaty podglądu/akcji PL/EN.
- `04b7ed5`: panel holda PL/EN, bez zmian transportu i hooka; praca Luny.
- `f0ede7f`: root zachował niestandardowe nazwy biletów i odrzuca odziedziczone
  nazwy pól przy mapowaniu kodu błędu (`constructor`, `toString`, `__proto__`).
- `99c8077`: kontrolki widowni Luny; root integrował callback bez zmiany
  zatrzymywania wycieczki i przełączania sylwetek. Konflikt katalogów rozwiązano
  z zachowaniem obu namespace i jawnych importów `.ts` do node:test.
- Root kontynuuje zatwierdzony zakres: SeatBrowser, EventChooser, etykiety
  sceny, breadcrumb i porównywanie sąsiednich foteli. Callbacki wyboru, range,
  roving tabindex, filtry i zasady blokad zachowane.
- Luna niezależnie przejrzała ekstrakcję SeatBrowser: brak must-fix.
- `e6b7d12`: przeglądanie, nawigacja sceny i modale; `ae861e1`: mapa/fallback
  Luny. Root zweryfikował cleanup i catch efektu ładowania locale; zmiana
  locale nie jest zależnością tworzenia chartu.
- Root uzupełnia adapter o callback prezentacji aktualnej ceny/rodzaju miejsca.
  Funkcja czyta najnowszy locale bez ponownego tworzenia mapy. Waluta eventu
  trafia jawnie do obu wariantów planu, zamiast stałego PLN w fallbacku.
- `face54c`: callback ceny/waluty oraz poprawka trwałych znaczników panoramy.

## Weryfikacja

- Lint, typecheck, 248 testów źródłowych + 1 test wyemitowanego API i build:
  pass dla karty/holda oraz pierwszej integracji przeglądarki miejsc.
- Chromium 1440×900 / 390×844: karta PL→EN→PL zachowuje fotel/koszyk,
  pokazuje dokładnie PLN 85.00; brak błędów JS i overflow. Obejrzane zrzuty
  `/tmp/seat-card-en-390.png`, `/tmp/seat-card-en-1440.png`.
- Kontrolowany stan klienta LiveHoldPanel: istniejący active hold przy zmianie
  locale zachowuje ID, expiresAt, mount count=1 i countdown 2:00→2:00;
  quote/create/release/refresh=0. Terminal released, błąd pary i nieznany kod
  mają tekst EN. Test desktop/mobile, obejrzane zrzuty. To harness stanu
  klienta, nie nowy test transakcji ani produkcyjna blokada.
- Browser matrix: fallback 2D i rzeczywisty WebGL, każdy 1440/390, pass:
  back→rząd, ArrowRight na gridzie, range→rząd 2, skrót→rząd 1,
  bay→koszyk, PL/EN bez resetu, wybór wydarzenia i widownia. Zero pageerror
  oraz poziomego overflow; zrzuty wszystkich czterech wariantów obejrzane.
- Końcowe lint/typecheck, 250 testów źródłowych + 1 test API i build: pass.
  Test adaptera dowodzi zmiany etykiety/ceny inventory bez tworzenia drugiego
  renderera i bez interpretowania nieznanego ID.
- Rozmiar głównego JS: 351.31→366.98 kB, gzip 112.40→116.41 kB względem
  początku tego przyrostu. Chunk geometrii Stadium nadal 1035.06 kB
  (gzip 291.94); bez nowej zależności. Istniejący warning chunk >500 kB.
- Końcowy ponowny browser QA po integracji potwierdził tożsamość węzła
  renderera po PL/EN. Modale EN 1440/390 obejrzane, bez overflow. Po poprawce
  panoramy ponowiono całą macierz WebGL/fallback × 1440/390: pass, zero
  pageerror i poziomego overflow. Obejrzano końcowe zrzuty. Dodatkowy browser
  test obu szerokości potwierdził zachowanie koszyka oraz odtworzenie wybranego
  miejsca po panorama→sektor→pierwszy rząd→podgląd.
- Oględziny wykryły powiększone symbole native map po bay→basket→back→overview.
  Bez koszyka znikały po animacji; z koszykiem pozostawały mimo 1500 ms.
  Diagnoza Luny i review root: `select(chosenIds)` tworzy trwałe znaczniki także
  w panoramie. Poprawka czyści zaznaczenie renderera w panoramie, zachowując
  koszyk aplikacji; po wejściu do sektora odtwarza highlight. Test regresji
  najpierw padł, potem przeszedł (również późny progressive reveal). Starszy
  test oczekiwał dziewięciu znaczników w panoramie: świadomie zmieniono go na
  zero w panoramie i dziewięć po ponownym wejściu do sektora. Obejrzany nowy
  zrzut desktopu potwierdził brak dużych symboli przy niepustym koszyku.
- Smoke konsoli development: WebGL zgłasza ostrzeżenie React o synchronicznym
  unmount root (Html/R3F). Lokalny build produkcyjny (`vite preview` 4178)
  sprawdzony w Chromium mobile WebGL i fallback: zero console.error/pageerror.
  Nie nazywamy tego publikacją ani dowodem braku ostrzeżenia w development.

## Wynik i granice

Przyrost lokalny, bez migracji i publikacji. B5b nadal in-progress: pozostały
dynamiczne komunikaty domenowe/sesji/routingu, tooltipy sceny 3D i pełne kolory
profili wraz z odbiorem lifecycle/całego flow.
Nie deklarujemy pełnego odbioru AC2/AC3/AC7 ani gotowej wersji produkcyjnej.

## Lekcje

Lekcja: `.ai/lessons/2026-11-26-native-overview-selection-markers.md`.
Regresja mapowania kodów błędu ma test w locale.test.ts.
