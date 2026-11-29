---
status: implemented
created: 2026-11-29
owner: NiedzielX
related:
  - .ai/specs/implemented/2026-11-23-seat-navigation-and-pitch-recenter.md
  - .ai/specs/implemented/2026-11-26-club-presentation-and-localization.md
  - docs/FAN_EXPERIENCE_ROADMAP.md
---

# B6 — porównanie miejsc przed wyborem

## Problem

Kibic może przechodzić między sąsiadami, wracać do rzędu i oglądać każde
miejsce. Nie może zachować widoku z jednej części stadionu i porównać go obok
widoku z innej części. Musi pamiętać poprzedni kadr oraz cenę. Nowa funkcja
ma pomóc podjąć decyzję, bez rozbudowy checkoutu i bez dalszego polishu modelu.

## Cel i zakres

Lista najwyżej trzech miejsc do porównania w bieżącym wydarzeniu. Kibic
dodaje aktualnie oglądane miejsce do porównania, ogląda drugie i otwiera
zestaw kart obok siebie: widok, sektor/rząd/numer, rodzaj miejsca oraz jawne
źródło ceny i dostępności. Może wrócić do perspektywy wybranej karty.
Porównanie i koszyk są niezależne.

### Poza zakresem

- automatyczne dodawanie do koszyka/holda, nowe quote lub rezerwacja;
- płatności, zniżki, zakup biletu, zewnętrzny checkout;
- panorama fotograficzna, generowanie nowych modeli lub nagrań;
- nowe endpointy, migracja, zależności, wysyłka do innych osób;
- trwałe obrazy w storage, synchronizacja między urządzeniami, share link;
- publikacja i zmiany infrastruktury bez osobnego polecenia.

## Wymagania

- **R1 — własne ID i limit:** każda karta jest identyfikowana przez
  eventId+seatId. Dodanie tego samego miejsca nie tworzy duplikatu; limit3
  daje czytelny komunikat bez usuwania wcześniejszych kart. Można usunąć
  pojedynczą kartę lub wyczyścić całość.
- **R2 — kadr:** użyć istniejącego, poprawnie przypisanego do seatId podglądu
  po zakończeniu lotu. Capture request/result przenosi eventId, seatId,
  navigationGeneration i klucz prezentacji (profil/dach/widownia). Przyjęcie
  obrazu wymaga zgodności całego kontekstu. Nie tworzyć drugiego Canvas/WebGL contextu i nie
  uruchamiać przelotu tylko dla miniatury. Opóźniony callback innego miejsca
  nie może nadpisać obrazu karty. Na mapie2D/fallback karta może zostać dodana
  z jawnym placeholderem „brak podglądu3D”; nie udawać zdjęcia.
- **R2a — stan sceny:** kadr opisuje tryb widowni i dachu w chwili zapisu.
  Po zmianie tych opcji nie przepisywać go jako aktualnego. Ponowne dodanie
  istniejącej karty nie odświeża jej automatycznie. Osobna jawna akcja
  „Odśwież widok” może przyjąć nowy prawidłowy capture, bez duplikatu.
- **R3 — dane i ceny:** nie utrwalać cen ani dostępności jako autorytatywnych.
  Karta pokazuje cenę bazową miejsca z jawną etykietą „przed wyborem rodzaju
  biletu”; nie sugerować, że jest to cena końcowa lub najniższa. Typy biletów,
  rabaty i ostateczna cena pozostają w istniejącym koszyku/quote.
  Metadane czytać przy dodaniu i każdym renderze ze wspólnego inventory,
  uznając odczyt danego bloku za świeży najwyżej przez30s od akceptacji
  (dwa istniejące interwały pollingu15s). Błąd jego odświeżenia albo starszy
  odczyt oznacza niepotwierdzone; czas odczytu pozostaje jawny. Nieaktualny
  lub brakujący odczyt oznaczać jako dane katalogowe demo/niepotwierdzone,
  zamiast pokazywać zapewnienie wolnego miejsca. Nie uruchamiać nowego
  pollingu ani fetch po dodaniu/otwarciu porównania. Zapisać jawny czas/źródło
  ostatniego odczytu; brak daty świeżego snapshotu oznacza niepotwierdzone.
  Każda karta używa czasu zaakceptowanego odczytu jej własnego bloku;
  globalne updatedAt obecnie oglądanego bloku nie jest dowodem świeżości
  innej karty. Dodać frontendowe per-section timestamp przy akceptacji
  odpowiedzi, event-scoped; bez dodatkowego żądania lub zmiany API serwera.
  Quote nadal wycenia wyłącznie
  koszyk i serwer pozostaje autorytatywny.
- **R4 — izolacja:** przeglądanie, usuwanie i dodanie karty nie zmienia
  koszyka, typów biletów, hold ID/expiry/countdown ani dostępności. „Zobacz
  w3D” używa istniejącej nawigacji do właściwego seatId; zakup odbywa się
  zwykłą ścieżką wyboru. Zmiana wydarzenia czyści porównanie, locale/profil
  zachowuje karty i tłumaczy metadane/etykiety. Obrazy są oznaczone jako
  zapis poprzedniej prezentacji, jeżeli profil się zmienił.
- **R5 — UI i dostępność:** widoczny licznik, dodaj/usuń/otwórz/wyczyść,
  nazwy PL/EN i keyboard. Desktop prezentuje2–3 karty obok siebie; mobile
  pionowo, bez poziomego overflow. Fokus po otwarciu i zamknięciu wraca
  do właściwej akcji, Escape zamyka porównanie.
- **R6 — pamięć:** stan tylko w pamięci komponentu wydarzenia, bez obrazów
  w localStorage/URL. Maksimum3 miniatury o wymiarach do640×360 i limicie
  250KiB zakodowanych bajtów JPEG/PNG na obraz, bez narzutu data-URL/base64.
  Łączny rozmiar zachowanych obrazów wynosi maks750KiB; nie jest to limit RAM/GPU.
  Jeśli obecny capture jest większy, wykonać najwyżej jedno zmniejszenie do
  640×360 na jawne dodanie/odświeżenie, bez równoległych capture/resize
  i ponawiania kodowania w pętli. Za duży/niedostępny obraz daje placeholder;
  usunięcie/zmiana eventu/unmount zwalnia referencje i ewentualne object URL.
  Bez zachowania po reloadzie w pierwszym przyroście.

## Kryteria akceptacji

- **AC1:** dodaj dwa odległe miejsca i zatokę, brak duplikatów, limit3,
  usuń/wyczyść, dokładne ID/cena źródłowa i właściwy kadr/placeholder.
- **AC2:** zmiana miejsca podczas lotu i spóźniony callback nie przypisują
  obrazu do niewłaściwej karty. Wariant puste/z kibicami jest jawny.
- **AC3:** aktywny hold zachowuje UUID/expiry i malejący countdown podczas
  operacji porównania; zero dodatkowych quote/create/release. Powrót do
  karty otwiera dokładne miejsce istniejącą nawigacją, nie starą pozycję
  kamery, i pozostawia koszyk bez zmiany.
- **AC4:** locale/profil zmienia tylko prezentację metadanych; zmiana eventu
  usuwa stare karty i obrazy. Obce/uszkodzone ID są odrzucane.
- **AC5:** Chromium1440×900 i390×844, WebGL2 i fallback, PL/EN, keyboard/touch,
  fokus/Escape, brak overflow/błędów. Obrazy ogląda root.
- **AC6:** nie powstaje dodatkowy Canvas ani przebudowa wspólnego katalogu/
  geometrii; pamięć obrazów ograniczona zgodnie zR6; lint/typecheck/test/build
  pass. Główny JS gzip może wzrosnąć najwyżej5KiB względem9ff82c7
  (zapisać wynik bazowego buildu w logu); panel lazy i brak nowych zależności.
  Nie deklarować wydajności fizycznego GPU
  na podstawie SwiftShader.

## Projekt rozwiązania

1. Mały czysty reducer porównania, typ metadanych obrazu, limit i walidacja ID.
2. Wpięcie w istniejący końcowy podgląd i wyświetlenie akcji na karcie miejsca.
   Walidacja aktualnego seatId/generacji przy przyjmowaniu obrazów.
3. Lazy panel/dialog porównania, bez dodatkowego renderowania scen.
4. Użyć istniejących formatterów, katalogów, inventory i nawigacji.
5. Regresje domeny/lifecycle i browser pełnej ścieżki z aktywnym holdem.
   Kod po zatwierdzeniu; bez zmian publicznych na etapie draftu.

## Ryzyka i otwarte pytania

- Zrzut sceny może pokazywać starszą paletę lub widownię: karta musi to
  nazywać, a nie wymuszać kosztowny render wszystkich miniatur.
- Availability innych bloków nie jest stale odświeżana; ważna jawna etykieta
  źródła i zachowanie istniejącego quote przed blokadą.
- Limit obrazu może wymagać zmniejszenia istniejącego zrzutu; przed zmianą
  sprawdzić aktualny format i korzystać z istniejącego capture, nie z nowej
  pętli renderującej. To limit danych, nie gwarancja całkowitego RAM aplikacji.
- Publikacja jest osobnym krokiem.

## Realizacja

Niezależny świeży review Luny wskazał potrzebę jawnego kontekstu capture,
reguły świeżości metadanych, osobnej akcji odświeżenia i dokładnego limitu
obrazów. Doprecyzowano wymagania i kryteria, zachowując wersję bez backendu.
Właściciel zatwierdził29.11 odpowiedzią „Zatwierdzam B6 — wdrażaj porównanie”.
Po drugim odczycie review doprecyzowano per-section timestamp zamiast
globalnego czasu obecnego inventory; wszystkie wcześniejsze blokady usunięte.

Implementacja `61f8761` na `feat/seat-comparison`. Przyjęty odczyt bloku
jest zapamiętywany po stronie klienta dla porównania. Istniejący overlay
aktywnego bloku nadal zasila wybór i scenę. Panel importuje się przy otwarciu,
a nowe obrazy wykorzystują istniejący renderer i jednorazowe kodowanie 2D.
Dowody i wynik bramek są w `.ai/runs/2026-11-29-b6-implementation.md`.
Root zintegrował implementację jako775edc6 i dowody jako5beb0bb,
zachowując poprawkę cen4be9807. Niezależny agent review bez potwierdzonych
blockerów. Status `implemented` oznacza odebrane lokalnie, nie opublikowane.

### Odbiór kryteriów przez root

| AC | Dowód |
|---|---|
| AC1 | Desktop: dwa odległe fotele i zatoka, trzy różne kadry, duplikat/limit; mobile: usuń/wyczyść |
| AC2 | Testy kontekstu R3F/native i spóźnionych wyników; browser puste/pełne, jawne odświeżenie profilu/dachu |
| AC3 | Desktop mock hold: stałeUUID/expiry/koszyk/typ, countdown276→57, brak quote/create/release, właściwy powrót |
| AC4 | PL/EN i profil zachowują obrazy ze stosowną etykietą; event czyści; obceID odrzucane testami |
| AC5 | Chromium1440×900/390×844, WebGL2/fallback, touch/keyboard/focus/Escape; root obejrzał obrazy i sam powtórzył oba mobile |
| AC6 | Zintegrowane lint/typecheck/build273+1 pass; główny JS120510B gzip, wzrost2870B<5KiB; lazy dialog, jedna scena, miniatury w limitach |

Dowody: docs/qa-evidence/seat-comparison-2026-11-29 oraz
seat-comparison-integration-2026-11-29. Ograniczenia: mockAPI i SwiftShader,
bez deklaracji fizycznegoGPU/telefonu i bez produkcyjnego odbioruB6.


### Publikacja

Po konkretnym pytaniu o publikację właściciel polecił „to dzialaj dalej”.
Źródła553077b opublikowane jako dpl_5rz6rSQTxAoXHKBhnHUK9apwsHnE READY,
publiczny alias potwierdzony. Browser z rzeczywistymAPI: desktopWebGL/PL
oraz mobilefallback/EN pass, obrazy obejrzane. Poprawka cenyB78PLN potwierdzona.
Dowody: docs/qa-evidence/seat-comparison-production-2026-11-29.
Nie tworzono holdów, nie zmieniano bazy ani sekretów.
