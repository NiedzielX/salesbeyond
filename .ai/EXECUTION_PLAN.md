# Plan wykonawczy całego MVP

## Priorytet właściciela — 2026-11-30: koszyk i realne strefy dostępne

Bezpośrednie polecenie: dodanie do koszyka samo rezerwuje; usuń dodatkowy krok
quote/confirm/hold. Dostępne miejsca mają być przy bocznym dojściu trybun,
bez podestów wysuniętych ku murawie. [Spec](specs/implemented/2026-11-30-cart-and-accessible-terraces-ux.md).

| Zadanie | Stan / właściciel |
|---|---|
| Atomowa synchronizacja pełnego koszyka, idempotencja, deadline, checkoutminimum | Opublikowane01.12 — RPC/API/PG, migracja20261201093630 |
| Jeden edytowalny koszyk ze statusem/zegarem, add/remove/typy/grupy bez ręcznego holda | Opublikowane01.12 — realny koszyk desktop/mobile PL/EN |
| Strefy przy bocznym dojściu I/III na poziomie ciągu komunikacyjnego, para+POV+crowd | Opublikowane01.12 — I/III, POV/crowd i migracja20261201093638 |
| Integracja, niezależny review, rzeczywiste PG/API i obejrzany browser desktop/mobile | Root + niezależne review; pełne PG17.11/API i browser desktop/mobile pass |
| Migracje/deploy po lokalnym odbiorze | Zgoda „Działaj dalej”01.12; dffb194 READY, alias i realny cart/3D/2D pass; Stripe odłożony |

[Dowody publikacji koszyka i stref](../docs/qa-evidence/cart-accessibility-production-2026-12-01/README.md).

B1 dodatkowe dowody deep-link/race zachowano w5dd2931/9ad970b; nie rozszerzać
ich kosztem tego priorytetu. Nie powtarzać już odebranego hold-lock/pickingu.

## Plan całości: doświadczenie kibica i sprzedaż biletów — aktualizacja 2026-11-29

Płatności i realizacja biletów były już zapisane jako **propozycja C4** w
[planie funkcji referencyjnych](specs/2026-11-21-seatlayer-feature-parity.md),
a obsługa operacyjna jako C5. Aktualny zakres C4a/C4b opisano poniżej; pozostałe
części sprzedaży nie są jeszcze wdrożone ani zatwierdzone do implementacji.
Poniżej zapis rozszerzenia omawianego z właścicielem oraz szacunków z rozmowy;
pytanie o obecność w planie nie jest akceptacją nowej specyfikacji.

### Etap I — pełne doświadczenie kibica

| Pakiet | Pozostała praca | Orientacyjny czas aktywnej pracy |
|---|---|---:|
| B6 i obecne wydanie | Porównanie do trzech miejsc, poprawność cen, końcowe testy i publikacja po zgodzie | 5–11 h |
| Różnice funkcjonalne | Zweryfikowana macierz funkcji referencyjnych i uzupełnienie rzeczywistych braków ścieżki kibica | 15–30 h |
| Spójność UX | Nawigacja, zmiana miejsca, przejścia 2D/3D, telefon i błędy | 12–24 h |
| Stadion i perspektywy | Wierność Enei, kadry, widoczność, oznaczenia i widownia | 16–32 h |
| Odbiór | Pełne scenariusze, wydajność, poprawki i wydanie | 8–16 h |

Łącznie orientacyjnie **60–115 h**, po zaokrągleniu. Poza B6 są to rezerwy
planistyczne, nie oszacowane zadania ani potwierdzone braki. Najpierw macierz
stan obecny → brak → kryterium odbioru; nie budować ponownie gotowych funkcji.

### Etap II — komercyjna sprzedaż (proponowane C2/C4 i część C5)

Pierwszy ograniczony przyrost opisano w
[propozycji checkoutu sandbox](../docs/COMMERCIAL_CHECKOUT_PROPOSAL.md):
zamówienie z własnego aktywnego holda, autorytatywny snapshot ceny,
idempotencja i obsługa późnych zdarzeń. [C4a](specs/implemented/2026-11-29-sandbox-order-contract.md) zatwierdzone29.11
oraz zaimplementowane: czysta domena zamówienia/kontrakty, bez runtime/UI/DB/API.
Kodcab40cb, pełne bramki283+1 i niezależny review oraz root typeproof/focused/build
pass. [Rekomendacja operatora](../docs/PAYMENT_PROVIDER_RECOMMENDATION.md):
Stripe Checkout sandbox, karty/BLIK; po poleceniu kontynuacji realizowany lokalnie, konto odłożone przez właściciela.
C4b musi połączyć model z operatorem i atomową rezerwacją całej grupy.
[C4b](specs/2026-11-29-stripe-sandbox-checkout.md) ma gotowy i odebrany lokalnie
kod (30.11): UI, backend, podpisany webhook i migracja prywatnych rezerwacji.
Pełne318+1 oraz realne PG legacy/races i actualAPI→PG pass; browser desktop/mobile
z fixture przejścia Stripe pass. Status in-progress: konto Stripe właściciel odłożył
„potem”; rzeczywisty sandbox E2E i sekrety nadal odłożone. Po jawnej zgodzie
30.11 migracja została zastosowana, a kod e934eae opublikowany z checkoutem
wyłączonym. Produkcyjne hold/recovery/release desktop/mobile i WebGL/porównanie pass.
[Dowody publikacji](../docs/qa-evidence/checkout-production-2026-11-30/README.md).
[Dowody](../docs/qa-evidence/checkout-local-2026-11-30/README.md) oraz
[późniejsza aktywacja](../docs/CHECKOUT_SANDBOX_SETUP.md).


[C4c — pobranie i druk biletu demo](specs/implemented/2026-11-30-test-ticket-fulfillment.md)
zatwierdzone i zaimplementowane30.11, source0f63ae9. Świeży własny paid order →
podgląd/SVG/druk PL/EN dla obu eventów, bez nowych zależności/DB/sekretów.
330+1 i pełne bramki, browser desktop/mobile i1A4 dla10 miejsc pass.
[Dowody](../docs/qa-evidence/demo-ticket-2026-11-30/README.md).
Po zgodzie „lecimy” C4c opublikowane30.11: dpl_4xy5enoEw3Tg1KhjnPHo5QP5PXGc
READY ze źródeł d2f9292; alias potwierdzony. Produkcyjne hold/recovery/release
obu eventów desktop/mobile oraz WebGL/porównanie pass.
[Dowody produkcji](../docs/qa-evidence/demo-ticket-production-2026-11-30/README.md).
Operator i rzeczywisty Stripe E2E nadal odłożone, checkout wyłączony.
QR z walidacją wejścia i wysyłka e-mail pozostają późniejszymi przyrostami.

Docelowy flow: stadion → miejsce → koszyk (automatyczna blokada) → checkout → płatność → bilet.

| Pakiet | Zakres | Dodatkowy czas |
|---|---|---:|
| Checkout | Dane kupującego, zgody, podsumowanie | 8–16 h |
| Płatności i zamówienie | Jeden operator, webhooki, ponowienia, wygaśnięcie holda, atomowe potwierdzenie sprzedaży | 20–40 h |
| Wydanie biletu | QR, pobranie biletu, e-mail | 12–24 h |
| Obsługa sprzedaży | Podstawowe zamówienia i zwroty | 16–32 h |
| Odbiór zakupu | Sandbox E2E, uzgodnienie płatność/zamówienie/bilet, brak podwójnej sprzedaży | 16–32 h |

Etapy I + II: orientacyjnie **130–260 h pozostałej pracy**, dla jednego klubu,
operatora i waluty. Przedział wstępny, nie termin ani gwarancja parity.
Nie obejmuje fotorealistycznego bliźniaka, edytora stadionów, rozbudowanego
panelu wielu organizatorów ani kontroli wejścia. Pełne parity całej platformy
obejmuje osobno także inne proponowane C0–C9 i wymaga osobnej wyceny.

Zależności: wybór operatora i modelu sprzedawcy, dostęp do sandboxu,
uzgodnienie cyklu zamówienia/zwrotu i wymagań biletu. Weryfikacja konta
sprzedawcy i oczekiwanie na dostawcę poza czasem aktywnej pracy. Przed
implementacją nowego zakresu: konkretna specyfikacja, niezależny review
oraz zatwierdzenie właściciela. Uruchomienie realnych płatności, nowe sekrety,
migracje i publikacja zgodnie z istniejącymi zgodami i AGENTS §6.

## Bieżąca kolejka MVP — 2026-11-29

Źródło zatwierdzonego zakresu: `.ai/specs/2026-11-17-functional-stadium-mvp.md`; aktualna ścieżka i kryteria: `docs/FAN_EXPERIENCE_ROADMAP.md` V1–V5.

1. **Pełny scenariusz kibica A2 — odebrany transakcyjnie**: pojedyncza sesja selection → koszyk → quote → hold → reload/recovery → release przeszła. Czysty przebieg dwóch izolowanych sesji potwierdził quote obu stron, create A, czytelny konflikt 409 w B, recovery i cleanup. Naturalne expiry 10:00 → 0:00 pokazało terminal UI, `current=null` i fotel `available`.
2. **Wygląd Enei i kadry**: proceduralne V1/V2 przyjęte24.11; model, dach,
   Beyond, niższe rzędy i widownia wdrożone.29.11 root potwierdził rzeczywiste
   POV puste/pełne/puste w II-2 oraz górnym C1 na desktopie i mobile, z
   widocznymi sylwetkami przed obserwatorem. Nie deklarować oficjalnego
   bliźniaka ani hardware-GPU performance z testu SwiftShader.
3. **Nawigacja B3 — odebrana**: commit `1d97188` działa na production. Desktop WebGL2 i mobile 390×844 potwierdzają sąsiadów, recenter, kontrolki 44 px, brak overflow/błędów; fallback bez WebGL również przeszedł. Specyfikacja jest w `implemented/`.
4. **Mały ekran i dostępność A3**: podstawowe touch/keyboard/fokus/overflow oraz komunikaty holda mają automatyczne i browser dowody. Pozostają fizyczny telefon i fizyczny czytnik ekranu jako jawne ograniczenia, nie blokada prototypu.
5. **Odebrane demo klubowe**: po A2 przygotować krótki, powtarzalny scenariusz demonstracyjny i końcową macierz V1–V5 na stałym linku.
6. **B2 — opublikowane, picking WebGL odebrany28.11**: migracja i deploy wykonane
   po zgodzie właściciela; desktop/mobile 2D pair/quote/hold/recovery/release
   pass. Bezpośredni pin wybiera własną zatokę; touch/click/Enter/Space i PL/EN
   obu platform desktop/mobile przeszły na publicznej produkcji28.11.
7. **B5b — wdrożone 2026-11-28**: provider PL/EN, nagłówek, filtry i share
   oraz koszyk/grupy, karta fotela, panel holda, event chooser i wybór rzędów
   działają lokalnie; route/link zachowuje lang/club. Countdown bez resetu lub
   nowych requestów ma dowód harnessu. Etykiety sceny/mapy i modale również
   przetłumaczone; adapter panoramy 2D ukrywa trwałe znaczniki koszyka, a sektor
   je odtwarza. Komunikaty domenowe/sesji/routingu i tooltipy 3D są już
   przetłumaczone; profil zmienia kolory instancji 3D bez zmiany transformacji.
   Pełny App z mockiem API zachowuje hold/koszyk/countdown i renderer po
   locale/profilu. Live paleta native 2D i hint panoramy legacy działają przez
   jawne, przypięte rozszerzenie API bez przebudowy planu/kamery; rzeczywiste
   silniki mają trwałe regresje browser. 263+1 testów i pełne bramki pass.
   PL/EN quote/create/release przeszedł w bundle preview z kontrolowanym API.
   Macierz AC1–AC7 odebrana, spec w implemented; 264+1 testów i pełne bramki
   pass. Produkcyjny flow pary/hold/recovery/release i locale/profil przeszedł
   na desktop/mobile po publikacji. Dowody w production-platforms-2026-11-28.
8. **Platformy i UX rzędów — wdrożone 2026-11-28**: jawny pierwszy rząd, powrót
   nad kartą/Escape, pełny obrys rzędu i platformy przy dojściach. WebGL
   desktop/mobile, 2D, touch/keyboard oraz PostgreSQL pass. Publikacja wymaga
   migracji runId tylko ośmiu rekordów II-2 obu eventów. Migracja zastosowana
   po zgodzie; version4, ID/ceny/pary zachowane.
   Follow-up 2026-11-28: naprawiono pomijanie singletonów w20 rzędach i
   zasłanianie obrysu krzesłami. Pełne pokrycie 38 078 pozycji, 265+1 testów,
   cztery przypadki WebGL desktop/mobile pass także na publicznym linku.
   Deployment dpl_2TYLXvoqUYF49TU1LUKzUQPCEu5r READY; API/assets/runtime pass.
   Follow-up f61fab0: natywne przyciski symboli wybierają dokładne ID bez
   raycast pod pinem; brak pinów w POV. Production READY
   dpl_8dzjgxVokA4oRzLStxbxFEdZzzGK, oba symbole i keyboard/touch odebrane.
9. **B1 — dalszy odbiór29.11**: produkcyjne A/B ceny, dokładne Back/Forward
   i odtworzenie obu prywatnych koszyków przeszły1440×900/390×844.
   Nie ma brakującej migracji eventu B. Aktywny hold A blokuje wybórB,
   Back/Forward i bezpośredni URLB; po release wybórB działa. Osobny quote/hold
   eventB również pass, cleanup obu własnych sesji potwierdzony. Pozostałe
   przypadki B1 (m.in. wyścigi inventory i błędne linki) nie są tym zamknięte.
10. **B6 — opublikowane i odebrane29.11**:
    porównanie do3 miejsc, jawne kadry/ceny/świeżość, exact powrót; brak
    mutacji koszyka/holda. Kod775edc6, dowody5beb0bb, root QA obu mobile
    i niezależny review pass. Spec w implemented/2026-11-29-seat-comparison.md.
    Zintegrowane273+1 testów, pełne bramki pass. Poprawka cenyB4be9807
    również odebrana. Po zgodzie „to dzialaj dalej” productionREADY
    dpl_5rz6rSQTxAoXHKBhnHUK9apwsHnE ze źródeł553077b; publiczny alias,
    desktopWebGL/mobilefallback i koszykB78PLN pass. Brak migracji/sekretów.

**Dostarczone**: 38 078 ID / 19 bloków; model/2D/3D; koszyk/grupy/filtry; Supabase/Vercel i atomowe holdy; current recovery; aktualizowany wybrany blok 2D/3D/panel; B3; 190+1 testów, prawdziwe PG/HTTP i publiczny browser QA. Nie planować ponownej budowy już połączonego backendu.

**Pozostała blokada odbioru**: wizualna macierz V1/V2 i manualny screen reader V4. Dostęp do przeglądarki/WebGL jest aktywny; nie wracać do historycznej blokady narzędzia.

Poniżej zachowana historia wykonania; stare statusy nie są bieżącym backlogiem.


Aktualizacja: 2026-11-18. To kolejka wykonania **już zatwierdzonego zakresu**, nie nowa specyfikacja ani samodzielna akceptacja agenta. Źródła wymagań:

- `.ai/specs/2026-11-17-functional-stadium-mvp.md` — bazowe MVP.
- `.ai/specs/2026-11-18-local-stadium-renderer.md` — zatwierdzona próba nowego renderera.
- Brief i blueprint załączone przez właściciela: panorama → trybuna/sektor → rząd/fotel → płynny lot → perspektywa kibica → karta.

## Aktualny cel po doprecyzowaniu właściciela
Właściciel zlecił pełne doświadczenie kibica i budowę Enei kodem według blueprintu. Aktualny plan produktu: `docs/FAN_EXPERIENCE_ROADMAP.md`. Domyślny katalog ma 38 078 foteli w 19 blokach, ciągłą misę i różne poziomy. Domyślne 2D korzysta z natywnego renderera biblioteki; 3D z własnej geometrii R3F. Plik GLB/BLEND ani zakup skanu nie są blokadą. Poniższe tabele obejmują również historię wcześniejszych, węższych przyrostów. Nie deklarować oficjalnego cyfrowego bliźniaka ani pełnego przeniesienia produktu.

## Cel i granice poprzedniego przyrostu
Demo dla klubów piłkarskich, pierwszy scenariusz inspirowany Enea Stadionem. Własny wygląd, lokalne dane648 miejsc i poglądowe ceny/statusy. Bez fotorealizmu, filmówAI, VIP, backendu, logowania, live inventory, rezerwacji i płatności. Zachować wcześniejszy renderer do uczciwego porównania. Scalanie nie należy do tego planu. Właściciel osobno zlecił wdrożenie na Vercel „sales”; ten krok jest autoryzowany, lecz wymaga dostępu do właściwego zespołu i potwierdzenia projektu w API.

## Sposób wykonania
- Integrator jest jedynym autorem w tym worktree; ograniczony research/review wykonuje tańszy agent read-only. Nie uruchamiać osobnej sesji do każdej drobnej zmiany.
- Po każdym zadaniu: krótki review diffu, potrzebne testy, aktualizacja planu, następne gotowe zadanie. Commit nie jest powodem do zakończenia pracy.
- Po zmianie kodu wykonać bramki projektu; nie powtarzać całego browser QA po samym komentarzu lub dokumentacji. Wymagające GPU kryteria pozostają jawnie otwarte.
- Nie obchodzić ograniczeń przeglądarki ani nie podmieniać odbioru WebGL renderemCPU. Nie mnożyć nowych funkcji, aby zapełnić plan.

Statusy: **done** = dowód w repo/logu; **ready** = możliwe teraz; **doing** = aktualne; **blocked** = konkretna zależność; **conditional** = tylko po ocenie rzeczywistych braków, w zatwierdzonym zakresie.

## Etap1 — podstawa danych i ścieżka kibica
| ID | Zadanie | Stan i dowód | Zależność |
|---|---|---|---|
| D1 | Stabilne648 ID,3 sektory,12×18 | done — stadium/selection tests | — |
| D2 | Ceny, statusy i kanonizacja wyboru | done — test wszystkich foteli | D1 |
| D3 | Jednoznaczny adapter nativeID ↔ domainID | done — venueChart.test.ts | D1 |
| D4 | Metryczne boisko105×68 i lokalne pozycje | done — rzeczywisty kompilator sceny | D3 |
| U1 | Sektor/rząd/fotel/karta/powrót w panelu | done —36 prób desktop/mobile | D2 |
| U2 | Zajęte miejsca, ceny rzędów i zachowany powrót | done — browser QA i testy | U1 |
| U3 | Klawiatura, fokus modala, Escape, brak overflow | done w panelu/fallbacku — QA | U1 |

## Etap2 — własny stadion i historia blueprintu
| ID | Zadanie | Stan i dowód | Zależność |
|---|---|---|---|
| G1 | Własna bryła: cztery trybuny, boisko, dach i teren | done kod/CPU; GPU odbiór niżej | D4 |
| G2 | Cztery niebieskie trybuny i biały dach | done w przygotowanych danych/CPU, testkolorów | G1 |
| G3 | Kadr obejmujący cały stadion | done dane bounds/fitPoints; GPU odbiór niżej | G1 |
| G4 | Widoczność punktów boiska z foteli | done konserwatywny test2500 promieni; nie dowód cullinguGPU | G1 |
| G5 | Przejścia i czytelne bloki pozostałych trybun | kod + kontrola CPU: podział ławek, schody z posadzką, poprzeczne przejście; odbiór wyglądu nadal Q1/Q8 | G1 |
| C1 | Osobne wejście do sektora i zbliżenie rzędu | done adapter/testy; GPU odbiór niżej | D3 |
| C2 | Reset/nowy wybór unieważnia stary lot i obraz | done — localVenue.test.ts | C1 |
| C3 | Odróżnienie dotarcia od anulowania, retry | done kod/testy; GPU odbiór niżej | C2 |
| C4 | Miniatura z właściwej kamery na karcie | done kod; blocked odbiór naGPU | C3 |

## Etap3 — niezawodna integracja i uruchomienie
| ID | Zadanie | Stan i dowód | Zależność |
|---|---|---|---|
| L1 | Jawne wybory zamiast spóźnionych obserwacji kamery | done — venueEvents/testy | C2 |
| L2 | Zdarzenia starej instancji nie zmieniają nowej | done — asynchroniczny test disposal | L1 |
| L3 | Spóźniony import, StrictMode/remount i jeden właściciel zasobów | done kod + kontrakt10/10 — venueSession i podłączony LocalVenue; prawdziwy React/GPU nadal Q5 | L2 |
| L4 | Jeden disposal/observer/listener i cleanup także po awarii montowania | done kontrakt — błędy load/mount/watch/observe, contextloss i wyjątek cleanup; wnętrze mount rzucającego przed zwrotem handle poza kontraktem | L3 |
| L5 | Wznowiony mount odtwarza najnowszy wybór dokładnie raz | done kontrakt — aktualny wybór z kolejki, revision retry i roofremount; prawdziwy runtime nadal Q5 | L3 |
| L6 | Komunikat ładowania/gotowości zgodny z faktycznym stanem | done audyt — nie dodawać osobnego subsystemu bez dowodu problemu; onReady nie oznacza pierwszej wyrenderowanej klatki | L3 |
| L7 | Lokalne chunks i własne assety; brak konta/eventu/klucza | done kod/build; pełna siećGPU niżej | G1 |
| L8 | Reprodukowalne uruchomienie, testy, build i bezpieczny wariant porównawczy | done — README/package-lock; finalnie powtórzyć po zmianach | L4 |

## Etap4 — odbiór faktycznej sceny
Te zadania są **blocked**, nie pozostały backlog. Dotychczas WebGL2 niedostępny, ostatnio dodatkowo CUA getTab zwracał timeout przed odczytem strony. HTTP aplikacji działa. Nie zmieniać zabezpieczeń ani odpalać alternatywnego kanału do obchodzenia blokady.

Aktualizacja z `.ai/runs/2026-11-18-live-acceptance.md`: normalne okno pozwoliło sprawdzić kartę101/06/01,65zł, lecz nadal pokazywało BRAK3D. Potem okno zniknęło, a ponowne otwarcie narzędziem zostało **automatycznie odrzucone z powodu wyczerpanego limitu użycia**. Do czasu przywrócenia dostępu nie wykonywać tej akcji przez subagenta, inny interfejs, rawCDP ani pośrednie wykonanie. Dwa równoległe audyty gpt-6-luna źródeł i paczki wykonano bez przeglądarki, bez nowej potwierdzonej usterki.

| ID | Zadanie | Dowód wymagany | Zależność |
|---|---|---|---|
| Q1 | Panorama/sektor/fotel — duży ekran i telefon | obejrzane zrzuty prawdziwegoWebGL | dostępnyGPU/browser |
| Q2 | Kliknięcie sektora i fotela synchronizuje panel |18 próbek + niedostępnyfotel | Q1 |
| Q3 | Płynny przelot2–3s, dach/prześwit i rozglądanie z oczu | rzeczywisty pomiar i obserwacja | Q1 |
| Q4 | Reset w locie,10 zmian, przerwanie i retry | przejście bez błędów i złego obrazu | Q2/Q3 |
| Q5 | Reduced motion, resize, context loss i remount | prawdziwe zachowanie/runtime | L3/Q1 |
| Q6 | Cold start, wszystkie requesty i lokalne lazy assets | brak zewnętrznych originów wymaganych do demo | Q1 |
| Q7 | Miniatura przedstawia wybrany fotel | zdjęcie z tej samej kamery po rzeczywistym dotarciu | C4/Q3 |
| Q8 | Czytelny highlight natywnych sektorów przy naszej bryle | obejrzana scena; nie dodawać filtrów sektorów | G2/Q2 |

## Etap5 — domknięcie i decyzja o wariancie
| ID | Zadanie | Stan | Zależność |
|---|---|---|---|
| F1 | Lint/typecheck/test/build i odtwarzalna instalacja po zmianach | done — npm ci/lint/typecheck/test43/43/build exit0 po integracji | L4/L5 |
| F2 | Niezależny review i poprawki potwierdzonych usterek | done — osobna świeża sesja gpt-6-luna,10/10 focusedtests, bez potwierdzonej usterki | L3/G5 |
| F3 | Porównanie scen i rozmiarów ładowania | część rozmiarów done; zachowanie blocked | Q1–Q8 |
| F4 | Zastąpienie domyślnej sceny tylko po odbiorze | blocked | F3 |
| F5 | Spójny README/QA/spec/log i status wszystkichAC | blocked końcowe zamknięcie po Q/F3/F4; raport bieżącego etapu uaktualniony | F1–F4 |
| F6 | Materiał do przeglądu właściciela i jawne ograniczenia | done lokalny materiał — ZIP608338B, source85e6977, CRC i10 plikówHTTP sprawdzone; bez publikacji i zmiany domyślnego renderera | F1/F2 + raport etapu |

## Bieżąca kolejka produktu — po korekcie właściciela

Przegląd briefu z właścicielem i świeży audyt produktu ujawniły luki mimo zamkniętej listy technicznej. Wcześniejsze stwierdzenie braku gotowych prac nie obejmowało jakości doświadczenia. Poniższy przyrost nadal realizuje zatwierdzone R2/R3/R5/R6; nie dodaje systemu sprzedaży.

| ID | Widoczny rezultat | Stan | Następny dowód |
|---|---|---|---|
| P1 | Wyróżniony rząd w domyślnej scenie, hover fotela z numerem i ceną | kod/testy/review; obraz i raycast nieodebrane | Q1/Q2 na WebGL |
| P2 | Podziały trybun, schody i przejście poprzeczne lokalnej bryły, segmenty skośnego dachu obu scen | kod/testy, obejrzany model CPU | Q1/Q3; CPU nie zastępuje aplikacji |
| P3 | Miniatura z kamery fotela również w domyślnej scenie; zgodność z ID i stanem lotu | kod/testy/review; GPU nieodebrane | Q4/Q7, także wybór tuż przed końcem starego lotu |
| P4 | Aktualny build dostępny na Vercel „sales” | 942fed8 (pełny katalog/2D/koszyk) wdrożone READY na salesbeyond.vercel.app po e03783f | odczytać READY i zasoby każdej nowej rewizji |
| P5 | Cały scenariusz panorama → sektor → rząd → fotel → widok → karta → zmiana miejsca na telefonie i desktopie | częściowo odebrany w produkcyjnym Chromium WebGL2 1440×900 i emulacji touch 390×844; pełna macierz nadal otwarta | Q1–Q8, bez zastępowania ich buildem |
| P6 | Decyzja o docelowym rendererze i naprawa zauważonych różnic | po P5 | F3/F4, porównane obrazy/lot i wielkości ładowania |
| P7 | Gotowe demo MVP pod linkiem, z odebranym flow i ograniczeniami opisanymi przy wydaniu | po P4/P5/P6 | F5, raport rzeczywistego działania |

Nie traktować P1–P3 jako odebranych tylko dlatego, że kod istnieje. Nie kończyć po zielonym teście, jeżeli kolejne zadanie jest gotowe; nie omijać realnego braku autoryzacji ani blokady przeglądarki. Log bieżącego przyrostu: `.ai/runs/2026-11-18-product-progress-and-vercel.md`.

## Poprzedni materiał do review
Paczka `salesbeyond-mvp-review-85e6977.zip` zawiera poprzedni kod i pozostaje historycznym materiałem. Nie zawiera przyrostu P1–P3. Nie nazywać jej aktualnym wdrożeniem. Pierwszy aktualny przyrost e03783f wdrożony na salesbeyond.vercel.app (production, READY); wcześniejsze ZIP pozostają historyczne.


## Aktualny przyrost A — autorska Enea i natywne 2D

| Zadanie | Stan / dowód |
|---|---|
| A1: połączona misa, różne poziomy, gęsty katalog, membranowy dach i kratownice | Kod; obejrzane rendery CPU w docs/qa-evidence/authored-enea, nie odbiór WebGL |
| A2: wszystkie fotele w 2D/3D i dokładny chart | Test rzeczywistego expandChart: 38 078 ID/pozycji i sekcji, błąd maks. ok. 3e-14 m |
| A3: natywny renderer 2D, synchronizacja wyboru i fallback | Kod + testy kontraktu zdarzeń/cyklu życia; odbiór w aplikacji otwarty |
| A4: kadr bloku od strony boiska i wspólne punkty oczu | Testy projekcji dla wszystkich bloków i proporcji .6/.95/1.6/2.4 |
| A5: bieżący deploy Vercel | 06cd758, production READY, salesbeyond.vercel.app; zasoby HTTP 200, szczegóły w logu |
| A6: pełny browser QA desktop/telefon | Odblokowany 2026-11-23 przez jawną zgodę właściciela; smoke WebGL2 desktop + emulowane touch mobile wykonany. Otwarte: pełna macierz trybun/rzędów, dwie sesje, AT i fizyczne urządzenie |
| A7: kolejne funkcje fan experience | Filtry cen/dostępności, liczniki i propozycja grupy przed dodaniem: kod/testy; wielokrotny wybór odtwarzany w 2D/3D. Dalej reguły wydarzenia i kontrakt hold/handoff |


## Przyrost S — wyszukiwanie kibica i oznaczanie koszyka
S1 cena/dostępność + liczniki bez wyłączania podglądu: kod/testy. S2 zakres blok/trybuna/cały stadion: kod/testy. S3 jawna propozycja 2–6 miejsc przed dodaniem: kod/testy alejek, łuków, budżetu i limitu. S4 wiele ID koszyka + aktywny podgląd w natywnym 2D/R3F/SVG: kod/testy progressive restore bez echa. S5 deploy: 2600d4f production READY, salesbeyond.vercel.app; zasoby HTTP 200. S6 browser QA: dotychczasowa blokada dostępu nadal nierozwiązana; nie ponawiano kanału. Log: .ai/runs/2026-11-18-fan-seat-search.md.


## Przyrost P — wznowienie wyboru
P1 zapis samych ID/preferencji i oddzielne klucze pełnego/legacy: kod/testy. P2 odtworzenie kanonicznych cen/statusów i obsługa awarii zapisu: kod/testy. P3 kontrola koszyka przed podsumowaniem: kod/testy zmiany ceny/zajętości, bez fake holda. P4 link do fotela i aktualizacja adresu przy nawigacji: kod/testy. P5 kopiowanie/ręczna alternatywa i komunikaty: kod, odbiór UI otwarty. P6 deploy a8010c1 production READY, salesbeyond.vercel.app, zasoby HTTP 200. Log .ai/runs/2026-11-19-fan-session.md. Dalej pozostałe reguły wydarzenia i rzeczywisty backend hold/handoff; nie zastępować go procesową Map w statycznym hostingu.


## Większy etap Q — polityka + interakcje
Q-S1: wspólny evaluator dodatków/grup, fizyczne single, stany wydarzenia i liczniki — kod/testy. Q-S2: BVH trafień, stabilne transformacje i delty kolorów — kod/testy/diagnostyka CPU, bez browser proof. Q-S3: backend hold/handoff — konkretny przejrzany kontrakt docs/SEAT_HOLD_CONTRACT.md, brak połączonego Supabase; nowy zasób/sekrety wymagają operacji infrastrukturalnej. Q-S4: końcowe bramki i większy deploy w toku; Q-S5: browser QA nadal dotychczasowa blokada, bez prób obejścia. Log .ai/runs/2026-11-19-sustained-fan-mvp.md. Nie kończono po samych patchach/testach; oba przyrosty integrowane razem.


## Przyrost H — wspólne blokady
H1 migracja transakcyjna i service-role-only: lokalny PostgreSQL 17.6 passed. H2 seed 38 078 i odmowa destrukcyjnego powtórzenia: passed. H3 własność/idempotencja/konkurencja/expiry/single/limiter: passed na prawdziwych połączeniach. H4 API i transport klienta: 112 JS tests + lint/typecheck/build, prywatne zmienne i explicit enable, jeszcze bez widocznych holdów. H5 gated API deploy/HTTP: doing. H6 właściwy Supabase Free/sekrety/migracja/live proof: blokada quota + osobna sesja Supabase; zgoda właściciela już udzielona. H7 widoczne holdy/inventory/odtworzenie: po H6, bez udawania live. Browser QA nadal blokada wcześniejszej automatycznej kontroli.


## Weryfikowalny przyrost H/U — 2026-11-20
H5 wyłączona funkcja: początkowe500 importu .ts naprawione przez rewriteRelativeImportExtensions, test emittedJS i HTTP200. H6 połączenie istniejącego Supabase/sb_hold zatwierdzone przez właściciela i wykonane, seed38 078, cloudSQLfixture i prawdziwy HTTP2sessionrace/release passed. H7 panelquote/confirm/countdown/restore+serwercurrent dla lostresponse: kod/testy, wdrożeniedoing. U1 zwykłyadres panorama i pierwszylayout bez lotu: kod/regresje. U2 dachpełny wpanoramie, przekrójnearhalf wsektorze/fotelu: kod/CPUhalfplane, WebGLodbiórotwarty. U3 braknarzuconego6 iactualclickedrow: kod/regresje. Następnie readmodel wspólnej dostępności dla planu przygotowywany równolegle Luną; planUI pozostaje statycznym demo do realnej integracji. Nie deklarować aktualizacji kolorów zanim zostanie podłączona.

Inventoryreadmodel przygotowany i rootzweryfikowany (8testów, all143+1). Następna integracja: kontrolowany fetch/poll sekcji z sekwencjami, aktualizacja panelu/mapy/R3F bez przepisywania macierzy i test dwóch przeglądarek. Przed nią nie zmieniać etykiet demo na live. Deployd5fd6bc READY, rzeczywisteHTTPcurrent/recovery/racepassed. FinalnyodbiórU1-U3 WebGL wciąż zablokowany wcześniejszą automatyczną odmową; nie ponawiano dostępu.

Per-sectionruntimezintegrowany: hook15s/focus/manual/lifecycle, wspólne resolverydomeny/UI i adapterykolorów2D/R3F/SVG, tylkoactiveblock. 147+1testów +lint/typecheck/build passed; niezależnyreview i deploydoing. Odbiór przeglądarki, również odpowiedźwłaściciela na pytanie czy3objawyustąpiły, nadalpending. Nie zamykać całegoMVP beztegodowodu.

Finalnyprzyrost91272b3: productionREADY, wspólnybindingactiveblokudostarczony, HTTPkatalog19/38078 iII-3/1998 potwierdzony. 147+1testów, freshreviewbezmustfix. OdbiórGPU/desktop/phone ibezpośredniaobserwacjaużytkownikapozostająotwarte; specnadalin-progress. Raport docs/qa-evidence/hold-engine/verification-2026-11-20.md.


## Korekta kamery i reklamy — 2026-11-21

- Beyond na szarych pionowych panelach przy bramkach i bokach murawy, poprzednie napisy na ziemi usunięte; dwa obejrzane rendery CPU.
- Dolne rzędy: bounded pan w sektorze, jawne kadrowanie rzędu i instrukcje suwaka/gestów. Test kontrolera R3F/Drei/StrictMode obejmuje 114 kadrów rzędów i prawdziwe zdarzenia kontrolera na CPU.
- Status wydarzenia nie wraca do demo-open przy nawigacji/odczycie błędu; test montowanego hooka.
- Kod `36f9388` wdrożony production READY na salesbeyond.vercel.app; 163+1 testów, lint/typecheck/build, niezależny review i HTTP assets/API passed. Dowód: `docs/qa-evidence/lower-rows-2026-11-21/deployment-proof.json`.
- V1–V5/C5 pozostają otwarte w zakresie rzeczywistego browser/WebGL/phone acceptance. Nie ponawiano zablokowanego kanału.
- Follow-up 2026-11-22: `2f904ec` naprawia startowy endpoint rzędu 1 przez jawną akcję recenter i obniża ręczny sektorowy limit oka z 4.591 m do 2.585 m. Controller/114 kadrów/niezależny review/163+1/lint/typecheck/build passed. Production `dpl_3eJc86HiySgQJoX8ZpQmi73badLE` READY; HTTP assets/API/runtime logs passed. Realny screen nadal wymaga obserwacji właściciela lub legalnie odblokowanego browser QA.
- A1 2026-11-22: usunięto drugą warstwę zdarzeń wokół foteli i wyłączono ich rejestrację w POV. R3F probe zachowuje wybór/hover/instanceId przy 28→14 wywołaniach raycast, POV 14→0; 163+1/lint/typecheck/build i niezależny review pass. `8cc693c` / production `dpl_6h9coTqhCrWXWdYSLaDmgUQSYSpe` READY, HTTP assets/API/runtime proof pass. Browser/WebGL acceptance pozostaje otwarty.
- A1/R-Q1 uploady kolorów: C2 hover wysyła 24 B zamiast 93 048 B dla obu siatek; pending ranges kilku commitów zachowane, sąsiedzi koaleskowani, macierze nietknięte. Rzeczywisty moduł `WebGLAttributes` z fake GL, 8/8 targeted, 166+1/lint/typecheck/build i niezależny review pass. `4451a55`, production `dpl_8k3euiWbE7diSD2BApVZPfe6ayyK` READY, HTTP/API/runtime pass.
- Kamera 2026-11-22 follow-up po screenie: ręczny target sektora 1.58→0.75 m, oko 2.585→1.755 m; rząd 1 po panie `NDC y -0.185→0.034`. Wszystkie 19 bloków zachowują oko >1.7 m; automatyczny fokus/POV/panorama bez zmiany. `b96f203`, 164+1/lint/typecheck/build, review bez must-fix; production `dpl_3HK5cpiMxFrCxLo2bxD9JdBbQAsA` READY, HTTP/API/runtime pass.
- Plan wszystkich publicznie opisanych funkcji referencyjnych: `.ai/specs/2026-11-21-seatlayer-feature-parity.md`, autor Luna, niezależny review Sol i root zakończone bez pozostałych must-fix. Status draft: A1–A3 to istniejący zatwierdzony fan MVP, B1–B5/C0–C9 to propozycje nowych zakresów. Dalej domknięcie A1/A2/A3 według istniejących V1–V5/C5; blokada browser nadal dotyczy rzeczywistego odbioru.
- A2 hardening 2026-11-22: dostęp do `localStorage` jest odseparowany od dostępności usługi holdów. Przy `SecurityError` hook nadal uruchamia `current(eventId)` i odzyskuje aktywny hold z sesji serwera; odrzucony `status()` nadal kończy się `unavailable`. Testy zamontowanego hooka i domeny, pełne bramki/deploy w bieżącym logu `.ai/runs/2026-11-22-storage-independent-holds.md`.
- A3 accessibility 2026-11-22: akcje „Zobacz” przy wielu pozycjach wyceny/holda rozróżniają w nazwie dostępnej sektor, rząd i miejsce. Ręczny screen-reader/browser acceptance nadal otwarty.
- A3 keyboard 2026-11-22: rząd miejsc ma jeden wejściowy tab-stop i nawigację Left/Right/Home/End po wszystkich fotelach, bez przechwytywania Enter/Space ani zwykłego Tab. Helper granic i source review zielone; rzeczywisty browser focus nadal V4/V5. Log `.ai/runs/2026-11-22-seat-grid-keyboard.md`.
- A3 touch 2026-11-23: mobilna scena/plan domyślnie używa `pan-y`, a jawny 44 px przełącznik włącza `touch-action:none` dla pełnego sterowania i pozwala wrócić do przewijania. Zmiana widoku/powierzchni resetuje bezpieczny tryb strony. Browser 390 px nadal wymagany dla rzeczywistego pointer/scroll acceptance.
- A3 hold status 2026-11-23: aktywny sekundowy zegar pozostaje wyciszony dla AT, a `released`/`expired` są ogłaszane pojedynczo przez istniejący polite status region. Mapper/test i niezależny source review w bieżącym logu `.ai/runs/2026-11-23-hold-terminal-announcements.md`.
- A2 browser acceptance 2026-11-23: produkcyjny fallback 2D przeszedł seat→basket→quote→hold→reload/recovery→release. Znaleziony błąd etykiety źródła podczas refreshu naprawiany przez predykat obecności zaakceptowanego snapshotu, niezależny od `loading/error`; log `.ai/runs/2026-11-23-browser-acceptance-resumed.md`.
- A3 browser fallback 2026-11-23: Cloud Chrome bez WebGL potwierdził działający 2D, ale także wyjątek R3F w konsoli przed fallbackiem. Wspólny WebGL2 preflight dla domyślnego i historycznego renderera zapobiega montowaniu niedostępnego Canvas; context-loss po starcie pozostaje osobną ochroną.
- A1 performance 2026-11-22: pierścień zieleni 130 meshów → 3 statyczne batche instancji przy zgodnych transformacjach; kontroler widowni 38 078 kopii `Matrix4` → sparse backup tylko ukrytych sylwetek. Niezależny pomiar prototypu: retained heap 10.07→1.84 MB, init 64.81→51.87 ms; macierze/ranges/bounds zgodne. CPU/code proof, realne GPU/FPS nadal C5. Log `.ai/runs/2026-11-22-instanced-landscape.md`.
