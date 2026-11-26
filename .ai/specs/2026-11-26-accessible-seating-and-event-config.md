---
status: in-progress
created: 2026-11-26
owner: product-owner
related:
  - .ai/specs/2026-11-21-seatlayer-feature-parity.md
  - .ai/specs/2026-11-24-ticket-types-and-selection-policy.md
  - docs/FAN_EXPERIENCE_ROADMAP.md
---

# B2 — miejsca dostępne i backendowa konfiguracja wydarzenia

## Problem

Katalog rozróżnia dziś wyłącznie zwykłe fotele. Nie przedstawia zatok dla wózków
ani powiązanych miejsc opiekuna. Jednocześnie `minSeats`, `maxSeats` i typy biletów
są odwzorowane zarówno w bazie, jak i statycznym katalogu klienta, co grozi
rozjazdem komunikatu UI z autorytatywną polityką serwera.

## Cel i zakres

Dodać jawnie demonstracyjne miejsca dostępne do pełnej ścieżki kibica oraz uczynić
inventory backendu źródłem konfiguracji wyboru i typów biletów.

Zakres:

- `wheelchair_bay` jako miejsce bez modelu krzesła oraz `companion_seat` jako
  fizyczny fotel powiązany z jedną zatoką;
- mały fixture demo w dwóch wybranych blokach, bez deklaracji zgodności z
  oficjalnym planem Enea Stadionu;
- filtr dostępności, legenda, etykiety i wybór w 2D, 3D, panelu oraz klawiaturą;
- opcja atomowego dodania pary zatoka + opiekun; miejsca opiekuna nie można dodać
  samodzielnie, dopóki fixture wydarzenia ma taką regułę;
- zachowanie typu miejsca i relacji w inventory, quote, hold, restore i release;
- `minSeats`, `maxSeats`, `ticketTypes` i domyślny typ w odpowiedzi inventory;
- statyczny katalog pozostaje bezpiecznym trybem demo, ale po udanym odczycie
  UI używa konfiguracji serwera i ignoruje jej spóźnione odpowiedzi innego eventu.

### Poza zakresem

- twierdzenie, że fixture odpowiada oficjalnym miejscom dostępnym Enei;
- zakup, weryfikacja uprawnień, dane medyczne, dokumenty i profil kibica;
- automatyczne ustalanie potrzeb użytkownika;
- zmiana płatności, panel organizatora lub oficjalny cennik;
- publikacja i migracja produkcyjna bez osobnej zgody właściciela.

## Wymagania

- **R1 — model:** element inventory ma `kind: seat | wheelchair_bay | companion_seat`
  oraz opcjonalne `pairId`/`pairedSeatId`. Zatoka zachowuje stabilne ID i pozycję,
  ale nie jest renderowana jako krzesło.
- **R2 — dane demo:** fixture jest deterministyczny, wersjonowany i opisany jako
  demonstracyjny. Nie zmienia ID pozostałych 38 078 foteli.
- **R3 — relacja:** backend waliduje zgodność pary w quote/create. Companion z
  regułą `requires_pair` bez zatoki daje `companion_requires_bay`; brak jednego
  elementu atomowej pary nie może utworzyć częściowego holda.
- **R4 — UX:** filtr „Miejsca dostępne” zawęża wyniki i liczniki, ale nie usuwa
  istniejącego koszyka ani możliwości obejrzenia miejsca spoza filtra. Rodzaj
  miejsca jest podany tekstem, ikoną i w legendzie, nie wyłącznie kolorem.
- **R5 — 2D/3D:** zatoka ma odrębny marker/płaską platformę; companion zachowuje
  fotel. Picking, URL, panel, kamera i podgląd używają tego samego ID.
- **R6 — dostępność interfejsu:** sterowanie działa przez Tab/Enter/Space i dotyk;
  nazwa dostępna zawiera sektor, rząd, numer i rodzaj. Cele dotykowe mają 44 px.
- **R7 — koszyk:** dodanie zatoki pokazuje wybór „sama zatoka” lub „z opiekunem”
  zgodnie z polityką eventu. Atomowa para liczy się jako dwa elementy limitu,
  ma dwie pozycje cenowe i wspólną czytelną relację.
- **R8 — source of truth:** pełne inventory zwraca `selectionPolicy`, dozwolone
  `ticketTypes` i `defaultTicketTypeId`. Klient waliduje odpowiedź i używa jej
  dla komunikatów, selektorów oraz quote; serwer nadal ponownie waliduje create.
- **R9 — kompatybilność:** brak nowych pól w starszej odpowiedzi daje obecny
  katalog demo. Hold legacy i zwykłe miejsca działają bez reinterpretacji.
- **R10 — prywatność:** wybór nie gromadzi informacji o niepełnosprawności ani
  tożsamości; zapisuje wyłącznie ID miejsc, rodzaje biletów i preferencje demo.

## Kryteria akceptacji

- **AC1:** test katalogu potwierdza stabilne ID, rodzaje, poprawne pary i brak
  krzesła w transformacji zatoki; liczba zwykłych ID nie zmienia się.
- **AC2:** filtr/liczniki dla całego stadionu, trybuny, bloku i rzędu zgadzają się
  z tym samym resolverem; wyłączenie filtra nie zmienia koszyka.
- **AC3:** test 2D/3D potwierdza marker zatoki, fotel opiekuna, picking i identyczne
  ID w URL/panelu; zatoka nie trafia do instancji krzeseł.
- **AC4:** keyboard/touch oraz nazwy dostępne przechodzą dla zatoki, opiekuna i
  zwykłego fotela na 390×844 oraz 1440×900 bez overflow.
- **AC5:** API/SQL odrzuca companion bez wymaganej zatoki, niepełną lub cudzą parę,
  duplikat, inny event i przekroczony limit; poprawna para przechodzi atomowo.
- **AC6:** quote/hold/current/reload/release zachowuje `kind`, powiązanie,
  `ticketTypeId`, cenę i sumę; konflikt drugiej sesji nie tworzy częściowego holda.
- **AC7:** odpowiedź inventory steruje min/max, typami biletów i defaultem;
  nieznane/duplikowane typy lub niespójna polityka są odrzucane bez awarii UI.
- **AC8:** stare odpowiedzi inventory i holdy legacy przechodzą dotychczasowe
  testy; zwykły flow B5a nie zmienia zachowania.
- **AC9:** lint, typecheck, testy, build oraz izolowana migracja PostgreSQL są
  zielone; browser QA nie ma błędów konsoli.
- **AC10:** UI wszędzie oznacza fixture jako dane demo, bez deklaracji oficjalnej
  dostępności stadionu lub wymogów prawnych.

## Projekt rozwiązania

1. Rozszerzyć domenowy read model miejsca i generator fixture o rodzaj/relację,
   bez zmiany istniejących ID.
2. Dodać jeden wspólny predykat dostępności do filtrów, liczników, wyszukiwania,
   grup i koszyka.
3. Rozszerzyć mapę 2D oraz instancje/picking 3D: osobny batch markerów zatok,
   bez sztucznego krzesła.
4. Rozszerzyć inventory client/parser o eventową politykę i pricebook. Wycofać
   frontendową kopię dopiero po przyjęciu poprawnej odpowiedzi; zachować fallback.
5. Addytywnie rozszerzyć `sb_hold.seats` o `kind`, `pair_id`, `paired_seat_id` i
   politykę pary. Quote/create walidują relację w tej samej transakcji co fotele.
6. Dodać testy domeny, API, SQL, wyścigu dwóch sesji i browser QA.

### Główne pliki

- `src/data/stadium.ts`, `src/data/fullChart.ts`, fixture eventu
- `src/domain/filters.ts`, `basket.ts`, `seatRules.ts`, `fanSession.ts`
- `src/components/Stadium.tsx`, plan 2D, panel, koszyk i hold
- `src/integrations/seatHoldClient.ts`, `src/server/holdApi.ts`, `holdStore.ts`
- addytywna migracja i `database/tests.sql`

## Ryzyka i otwarte pytania

- Fixture musi pozostać demonstracyjny do czasu otrzymania oficjalnego planu.
- Reguła opiekuna różni się między obiektami; dlatego jest polityką eventu, nie
  globalnym założeniem domeny.
- Zmiana liczby elementów katalogu nie może złamać kompilatora pozycji ani
  indeksów instancji. Preferowane jest oznaczenie wybranych istniejących pozycji
  fixture zamiast przesuwania całej geometrii.
- Backendowy pricebook zwiększa payload inventory; pełny katalog nadal pobiera
  tylko aktywny blok, a konfiguracja eventu jest mała i współdzielona.

## Realizacja

Zatwierdzona przez właściciela 2026-11-26. Implementacja `60c7a09` dodała
osiem demonstracyjnych pozycji, atomowe pary zatoka–opiekun, wspólny filtr,
oznaczenia 2D/3D, eventową konfigurację inventory oraz addytywną migrację SQL.

Dowody: lint, typecheck, build, 225 testów źródłowych + 1 test wyemitowanego API,
izolowany PostgreSQL 17.6 i browser QA filtra oraz dodania pary. WebGL środowiska
QA przeszedł do fallbacku 2D; osobna platforma zatoki 3D jest pokryta testem
integracyjnym sceny. Po osobnej zgodzie właściciela zastosowano migrację
produkcyjną i opublikowano `dpl_3akfbkDRBAoN1jCMEc9gWWcBRyZB` na
salesbeyond.vercel.app. Browser desktop/mobile 2D potwierdził parę, wycenę,
hold, reload/recovery i release bez overflow/pageerror. AC3/AC4
pozostają częściowe: rzeczywisty picking zatoki w WebGL i mobilny odbiór
WebGL nie zostały potwierdzone. Status nie oznacza pełnego odbioru B2.
