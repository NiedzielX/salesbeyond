---
status: implemented
created: 2026-11-26
owner: NiedzielX
related:
  - .ai/specs/2026-11-21-seatlayer-feature-parity.md
  - .ai/specs/2026-11-24-ticket-types-and-selection-policy.md
  - .ai/specs/2026-11-26-accessible-seating-and-event-config.md
  - docs/FAN_EXPERIENCE_ROADMAP.md
---

# B5b — konfiguracja klubu i lokalizacja buyer experience

## Problem

Obecny interfejs jest na stałe związany z jedną niebieską prezentacją i polskimi
tekstami rozsianymi po komponentach. To wystarcza dla pierwszego scenariusza
Enea-like, ale nie pozwala pokazać klubowi, że ten sam produkt może działać pod
jego marką. Formatowanie kwot i liczników jest również na stałe związane z
`pl-PL`, mimo że serwer przekazuje walutę wydarzenia.

Kolejny przyrost powinien udostępnić kontrolowaną konfigurację prezentacji i
pełny polski/angielski buyer flow. Nie może wprowadzać wielotenantowego backendu,
panelu konfiguracji ani traktować tłumaczenia jako zmiany autorytatywnej ceny.

## Cel i zakres

Wprowadzić jeden jawny `ClubPresentation` jako źródło nazwy, neutralnych tekstów
klubowych i tokenów kolorystycznych oraz lekki, typowany katalog tłumaczeń `pl`
i `en`. Enea/Poznań pozostaje domyślnym pierwszym profilem. Drugi, neutralny
profil demonstracyjny dowodzi możliwości rebrandingu bez podszywania się pod
rzeczywisty klub.

Język wybiera kibic widoczną kontrolką. Parametr `lang=pl|en` jest częścią
kanonicznego linku i zachowuje `event`, `seat` oraz dozwolony `renderer`. Profil
demonstracyjny jest wybierany wyłącznie przez bezpieczny parametr
`club=poznan-demo|club-demo`; nie dodajemy selektora klubu do ścieżki kupującego.

### Poza zakresem

- konta, workspaces, autoryzacja tenantów i zdalne pobieranie konfiguracji;
- panel organizatora, upload logo, fontów, CSS lub dowolnego HTML;
- oficjalne znaki, herby, sponsorzy i materiały klubów bez źródła/licencji;
- RTL, więcej niż `pl` i `en`, automatyczne tłumaczenie oraz CMS;
- nowa waluta, przeliczanie kursów lub zmiana kwot zwracanych przez backend;
- analityka, consent manager, checkout, płatności i wystawianie biletów;
- migracja bazy, zmiana sekretów, deploy i publikacja.

## Wymagania

B5b rozszerza istniejący, zatwierdzony routing B1 w `eventRoute.ts` i
`App.tsx` (obecne `pushState` i `popstate`), nie implementuje go ponownie.
Historia opisana w starej macierzy parity jest nieaktualnym stanem bazowym.

### R1 — bezpieczna konfiguracja prezentacji

- `ClubPresentation` zawiera stabilne ID, nazwę obiektu/scenariusza, neutralną
  etykietę lokalizacji oraz zamknięty zestaw tokenów: primary, primaryContrast,
  seat, selected, surface i focus.
- Dozwolone są tylko dwa lokalne rekordy. Nie ma zdalnego URL logo, CSS, HTML,
  fontu ani dowolnego koloru z query stringa.
- Domyślny `poznan-demo` zachowuje obecny charakter SalesBeyond/Enea-like.
  `club-demo` używa wyłącznie neutralnych danych i innej palety.
- Ten sam profil zasila CSS variables, natywną mapę 2D, własną scenę 3D,
  highlight wyboru i dostępny focus. Zmiana profilu nie zmienia geometrii,
  seat ID, event ID, ceny, dostępności, koszyka ani holda.
- Kolory tekstu, przycisków i fokusu spełniają WCAG AA dla zwykłego tekstu i
  widocznego fokusu w obu profilach. Tekst/primaryContrast na primary oraz
  tekst na surface: co najmniej 4.5:1; obrys focus względem surface i primary:
  co najmniej 3:1, ciągły obrys minimum 2 CSS px. Test obejmuje stany normal,
  hover, pressed i focus obu profili; disabled jest oznaczony osobno.
  Stan miejsca nie może być komunikowany
  wyłącznie kolorem.

### R2 — pełny typowany katalog tekstów

- Jeden typ kluczy tłumaczeń obejmuje header, intro, chooser wydarzenia, filtry,
  trybuny/sektory/rzędy/miejsca, dostępność, koszyk, typy biletów, quote/hold,
  błędy, countdown terminalny, modale, tour i teksty screen reader/live region.
- `pl` jest katalogiem źródłowym, `en` musi implementować dokładnie te same
  klucze. Brak klucza jest błędem typecheck/testu, nie pustym tekstem runtime.
- Teksty z liczbami używają funkcji z nazwanymi parametrami, bez konkatenacji
  zależnej od polskiej kolejności słów. Dane z backendu nie są interpretowane
  jako klucze tłumaczeń.
- Nazwy demonstracyjnych typów biletów mogą mieć lokalne etykiety prezentacji,
  ale ich stabilne `ticketTypeId`, adjustment i cena pozostają niezmienione.
- Nazwy/komunikaty rodzajów miejsc dostępnych oraz aria-label są tłumaczone.

### R3 — locale, URL i wznowienie

- Resolver akceptuje wyłącznie `pl|en`; brak/nieznany/zbyt długi parametr
  bezpiecznie daje `pl` i kanonizuje URL bez komunikacji z backendem.
- `lang` i `club` są zachowane przez zmianę eventu, fotela, Back/Forward,
  kopiowanie linku i renderer legacy. Historyczna kompatybilność adresów bez
  tych parametrów pozostaje bez zmian.
- Zmiana języka aktualizuje `document.documentElement.lang`, wszystkie widoczne
  teksty i aria/live labels bez remountu doświadczenia. Nie czyści wyboru,
  koszyka, quote ani aktywnego holda i nie restartuje odliczania.
- Język zapisuje się jako niewrażliwa preferencja lokalna, lecz jawny parametr
  URL ma pierwszeństwo. Profil klubu nie jest zapisywany do fan session.
- Zmiana `club` w URL podczas aktywnego holda może zmienić wyłącznie prezentację;
  nie zmienia eventu ani właściciela holda.
- Brak `lang` rozwiązuje się z poprawnej preferencji, następnie do `pl`;
  niepoprawny jawny parametr daje `pl` bez odczytu preferencji. Niepoprawny
  lub brakujący `club` daje `poznan-demo`. Dla duplikatów obu parametrów
  pierwsza wartość wygrywa. Kanoniczny URL zawsze zapisuje pojedynczy `lang`
  i `club` po event/seat/renderer, a nadmiar usuwa przez replaceState.
- Zmiana języka używa replaceState; Back/Forward odczytuje parametry z URL.
  Nie tworzymy oddzielnych wpisów historii dla samej prezentacji.

### R4 — formatowanie bez zmiany wartości

- Wspólny formatter dostaje `locale` i walutę z event/inventory/quote/hold.
  Kwota pozostaje całkowitą liczbą minor units; formatowanie nie wykonuje
  konwersji waluty ani zaokrąglenia domenowego.
- Liczniki, daty demonstracyjne i kwoty nie używają rozsianych, stałych
  `pl-PL`. `pl` mapuje się na `pl-PL`, a `en` na `en-GB`.
- Serwerowy `currency`, `priceMinor`, `subtotalMinor` i wersja pozostają
  autorytatywne. Klient odrzuca dotychczasowe niezgodne/mieszane waluty.
- Stałe polskie skróty w UI (`zł`) są zastąpione formatowaniem `Intl`, ale baza,
  API i demonstracyjne wydarzenia pozostają w PLN.

### R5 — granice architektury i wydajność

- Katalog tekstów i formatter są czystymi modułami bez React i bez nowej
  zależności. React otrzymuje mały context/hook z `locale`, `t` i formatterami.
- Komponenty nie importują bezpośrednio konkretnego katalogu językowego.
- Zmiana języka/profilu nie przebudowuje 38 078 rekordów ani geometrii; może
  zaktualizować materiały/kolory oraz widoczne etykiety.
- Lazy chunks 2D/3D nie dublują pełnych katalogów. Build nie dodaje nowej
  zależności ani zewnętrznych requestów wymaganych do działania.

## Kryteria akceptacji

- **AC1 (R1):** `poznan-demo` i `club-demo` mają różne, obejrzane palety w
  headerze, kontrolkach, mapie 2D i scenie 3D; zachowują ten sam event/seat ID,
  ceny i koszyk. Automatyczny test kontrastu przechodzi dla wymaganych par.
- **AC2 (R2):** statyczny test dowodzi identycznego zestawu kluczy `pl/en`.
  Browser flow panorama → event → sektor/rząd/fotel → koszyk → quote/hold →
  release nie zawiera polskiego tekstu w `en` poza nazwami własnymi i danymi.
- **AC3 (R2/R3):** aria-label, status live, komunikat błędu i terminalny stan
  holda zmieniają język. Przełączenie podczas countdown zachowuje hold ID,
  expiry i pozostały czas bez nowego quote/create.
  To samo sprawdzenie obejmuje zmianę profilu: identyczne ID wyboru/koszyka,
  hold ID i expiry oraz zero nowych quote/create.
- **AC4 (R3):** deep link, kopiowany link, zmiana eventu oraz Back/Forward
  zachowują `lang`/`club` razem z `event`/`seat`; zły parametr wraca do
  bezpiecznego defaultu bez żądania obcego zasobu.
- **AC5 (R4):** testy kwot obejmują zero, kwotę ujemną odrzuconą wcześniej,
  grosze, duży safe integer i PLN w obu locale. Zmiana locale nie zmienia
  `priceMinor`, subtotalu ani payloadu quote/create.
  Osobne testy istniejących walidatorów sprawdzają niezgodną walutę
  inventory/quote/hold i odrzucenie mieszanego snapshotu.
- **AC6 (R1/R2):** desktop 1440×900 i mobile 390×844 w obu językach nie mają
  poziomego overflow, uciętych głównych akcji ani błędów konsoli; sprawdzony
  jest fallback 2D i WebGL2, jeśli środowisko go udostępnia.
- **AC7 (R5):** lint, typecheck, pełne testy i build przechodzą. Pomiar build
  porównuje rozmiar głównego i lazy chunków przed/po; brak nowych requestów
  cross-origin. Produkcyjny deploy pozostaje osobno autoryzowany.
  Test lifecycle zachowuje referencję katalogu i geometrii po zmianie locale
  oraz liczy zero dodatkowych wywołań generatora geometrii po zmianie profilu.

## Projekt rozwiązania

1. `src/data/clubPresentation.ts`: dwa zamknięte profile, resolver i tokeny.
2. `src/domain/locale.ts`, `src/domain/format.ts`: parser URL/preferencji,
   typowany kontrakt katalogu i formatowanie minor units/liczb.
3. `src/i18n/pl.ts`, `src/i18n/en.ts`: pełne katalogi bez zależności runtime.
4. `src/components/I18nProvider.tsx`: stan języka, `html[lang]`, stabilne API.
5. Rozdzielić duży `App.tsx` na istniejących granicach prezentacji; migrować
   teksty etapami, ale nie zostawiać mieszanego języka w ukończonym flow.
6. Przekazać locale/formattery do Basket, GroupFinder, SeatFilters,
   LiveHoldPanel, fallbacku/mapy i komunikatów sceny.
7. Zasilić CSS variables, native chart theme i materiały sceny profilem bez
   zmiany pozycji/ID. Testować brak pełnego rebuild katalogu/geometrii.
8. Test-first: kompletność katalogów, parsing/canonical URL, formatter,
   kontrast, brak zmiany payloadów i lifecycle aktywnego holda.
9. Browser QA w macierzy profil × język × desktop/mobile oraz WebGL/fallback.

## Ryzyka i otwarte pytania

- Rozwiązane 2026-11-27: brak `setTheme` uzupełnia lokalne publiczne
  `setPresentation`, korzystające z istniejącego `setCategoryColourOverride`.
  Kamera, statusy, zaznaczenia i obiekty planu pozostają zachowane; bez setChart.
  Transformacja bundlera sprawdza wersję 0.109.1 i SHA całych czterech modułów,
  nie zmienia zainstalowanych plików. Aktualizacja SDK wymaga ponownego audytu
  patcha; niezgodny runtime celowo przerywa build.
- Rozwiązane: publiczny port sesji aktualizuje hint aktywnej panoramy i buforuje
  najnowszy tekst podczas ładowania. Browser dowodzi zmiany istniejącego węzła
  CSS fallback i WebGL, bez wymiany canvasa/kamery. Pusty hint nadal oznacza
  default SDK. Scena geometryczna bez źródła panoramy nie pokazuje tego hintu.

- `App.tsx` zawiera wiele tekstów w dużych blokach JSX. Mechaniczna migracja
  może ukryć różnice zachowania; dzielić po istniejących komponentach i po
  każdym etapie uruchamiać testy głównej ścieżki.
- Pakiet nie wprowadza prawdziwego tenant modelu. Parametr `club` jest wyłącznie
  lokalnym fixture demo, nie granicą bezpieczeństwa ani konfiguracją klienta.
- Profile nie mogą wykorzystywać oficjalnych herbów/logotypów. Nazwa Enea
  Stadion pozostaje opisem pierwszego scenariusza, nie deklaracją partnerstwa.
- Pełne RTL i dodatkowe waluty wymagają osobnego zakresu oraz danych eventu.
- Specyfikacja nie upoważnia do implementacji przed zmianą statusu przez
  właściciela, ani do deployu/publikacji po implementacji.

## Niezależny przegląd

Świeży read-only review Luny wskazał zależność od B1, niejednoznaczną
kanonizację i niemierzalny kontrast. Root sprawdził kod: routing B1 już
obsługuje pushState/popstate. Dopisano jawną zależność, zasady query/defaultów,
progi kontrastu oraz dowody zachowania holda, waluty i geometrii.

## Realizacja

Właściciel zatwierdził specyfikację 2026-11-26. Rozpoczęto implementację
formatowania jako pierwszego niezależnego modułu.

Pierwszy przyrost UI: provider, nagłówek, filtry, share, koszyk i propozycje grup
są zlokalizowane. Route/link zachowuje lang/club; podstawowe przyciski/fokus
korzystają z profilu. Full gates: 237+1 testów, lint/typecheck/build pass.
Browser desktop/mobile 2D potwierdził zachowanie fotela/koszyka i historii oraz
zmianę komunikatu propozycji w locale. Pozostałe AC nadal otwarte; pełny pakiet
i przełączenie z aktywnym holdem nie są jeszcze odebrane.

Kolejny przyrost: karta fotela i akcje, panel holda, przeglądanie trybun/sektorów/
rzędów, wybór wydarzenia oraz kontrolki widowni mają PL/EN. Browser desktop i
390×844, WebGL/fallback: grid keyboard, pierwszy rząd, back i koszyk zachowane.
Kontrolowany harness aktywnego holda potwierdził ID/expiry/countdown, pojedynczy
mount i zero nowych operacji przy zmianie języka. To dowód prezentacji klienta;
pełny AC3 obejmujący profil oraz pełny scenariusz serwera nadal pozostaje otwarty.
Log `.ai/runs/2026-11-26-b5b-seat-and-hold-localization.md` opisuje granice.

QA ujawnił błąd istniejącego planu 2D: restore koszyka w panoramie tworzył duże
trwałe znaczniki foteli. Adapter ukrywa wyłącznie znaczniki panoramy; stan
koszyka i odtworzenie podświetleń w sektorze pozostają zachowane. Test regresji
obejmuje późny reveal. Modale i etykiety sceny/mapy oraz natywna cena/rodzaj
miejsca korzystają z locale, bez ponownego tworzenia renderera.

Przyrost 2026-11-27: deskryptory komunikatów wyboru/sesji/routingu, tooltipy
własnej sceny 3D i aria mają PL/EN; paleta instancji reaguje bez zmiany macierzy.
256+1 testów, lint/typecheck/build pass. Chromium 1440×900/390×844 potwierdził
profil/locale, stały canvas, koszyk i marker rzędu. Pełny App z mockiem API
potwierdził stały hold pointer, nieprzerwany countdown i zero nowych requestów
przy locale/profilu; bez nowych transakcji produkcyjnych. Native początkowe
palety obejrzane. Otwarte ograniczenia API są zapisane w ryzykach; spec nadal
in-progress. Log `.ai/runs/2026-11-27-b5b-messages-and-profiles.md`.

AC7 lifecycle ma instrumentowany browser proof: po locale i profilu ani
generator geometrii, ani katalog nie są wywoływane ponownie, referencje są
identyczne. Probe zapisano w scripts/build-presentation-probe.mjs oraz
scripts/test-presentation-lifecycle.mjs. Naprawiono również walidację routingu,
która wcześniej tworzyła pełny katalog tylko do sprawdzenia jednego ID.

Przyrost native presentation: 263+1 testów, lint/typecheck/build pass. Trwałe
browser regresje `scripts/test-native-map-presentation.mjs` oraz
`scripts/test-legacy-presentation.mjs` weryfikują rzeczywisty przypięty SDK.
Pełny App z bundle produkcyjnym i kontrolowanym API zachowuje hold/koszyk,
countdown, natywny plan oraz liczbę requestów przy zmianie locale/profilu,
na 1440×900 i 390×844. Numery foteli mają kontrast ≥4.5 dla obu palet.
Scenariusz bundle preview EN quote → PL confirm → EN release → PL terminal
przeszedł z pojedynczymi operacjami i kwotą 8500 minor units; transport
kontrolowany w przeglądarce, bez transakcji produkcyjnych.
Log `.ai/runs/2026-11-27-b5b-native-presentation.md`. Bez publikacji ani operacji
na cloud DB. Końcowy odbiór całej macierzy AC pozostaje osobnym krokiem.

Końcowy przegląd wykrył polski tytuł karty w EN; poprawiono title i description
przy inicjalizacji, przełączeniu locale i popstate. Regresja browser najpierw
odtworzyła błąd, następnie przeszła na desktop/mobile. Domyślny HTML przed
hydratacją pozostaje PL. Log `.ai/runs/2026-11-27-b5b-page-metadata.md`.

Odbiór 2026-11-28: AC1–AC7 zestawione w
`docs/qa-evidence/b5b-2026-11-27/README.md`. Niezależny reviewer Luna sprawdził
lukę stanów CSS oraz poprawkę dokładnych minor units; brak must-fix. Browser
kontrastu 8/8, trwały quote/create/release oraz końcowe lint/typecheck/build
i 264+1 testów pass. Wdrożenie pozostaje poza tym pakietem.
