---
status: implemented
created: 2026-11-30
owner: NiedzielX
related:
  - .ai/specs/2026-11-26-accessible-seating-and-event-config.md
  - .ai/specs/2026-11-29-stripe-sandbox-checkout.md
---

# Koszyk blokuje miejsca automatycznie; strefy dostępne przy trybunach

## Problem
Właściciel30.11 jawnie zlecił usunięcie dodatkowego kroku rezerwacji: dodanie
do koszyka ma samo blokować miejsca. Skrytykował również wysunięte ku murawie
podesty i polecił oprzeć rozmieszczenie dostępnych miejsc o prawdziwe stadiony.
To bezpośrednia akceptacja zachowania opisanego poniżej, nie zgoda na sekrety,
płatności, zastosowanie migracji w chmurze lub publikację przed odbiorem.

## Cel i zakres
Jeden edytowalny koszyk: add/remove/typ/grupa automatycznie synchronizuje
czasową blokadę na serwerze. Kompaktowy zegar i stan w koszyku; brak osobnego
panelu quote→confirm→hold. Zmiany atomowe; konflikt nie gubi poprzedniej blokady.
Osiem demonstracyjnych pozycji dostępnych tworzy cztery pary na bocznych
podestach trybun I/III z dojściem z ciągu komunikacyjnego, obok zwykłej widowni.
Poza zakresem: konto Stripe, live payment, QR, organizer/admin i oficjalny skan.

## Wymagania
- R1: dodanie miejsca/grupy wykonuje w tle server cart sync; UI odróżnia pending
  od potwierdzenia. Bez dodatkowego przycisku rezerwacji/odświeżania całej grupy.
- R2: dodawanie/usuwanie/typ biletu pozostaje możliwe przy własnym holdzie;
  pending i checkout transfer blokują konkurencyjne mutacje. Clear zwalnia koszyk.
- R3: cały docelowy koszyk przechodzi jedną transakcję serwera. Kontrola sesji,
  event/version, dostępności, typów/cen, par, max i polityki orphan pozostaje.
  Minimum zakupu nie blokuje dodania pierwszego miejsca; checkout nadal je egzekwuje.
- R4: serwer porównuje expectedHoldId z bieżącym holdem i stosuje idempotencję
  per session/event/key. Conflict/timeout nie udaje potwierdzenia, nie zwalnia
  dotychczasowych miejsc i nie uruchamia ślepego release→create. Retry używa tego
  samego klucza; niepewny wynik odzyskuje się po odczycie serwera.
- R5: termin pierwszej blokady nie jest resetowany przy każdej edycji. Restore
  bierze własną aktywną migawkę serwera. Wygaśnięcie ma jawny stan, bez pętli
  samoczynnego ponownego blokowania. Event switch nadal chroni aktywny koszyk.
- R6: nowe strefy są w bryle trybun przy bocznym dojściu, powyżej poziomu murawy,
  z podestem połączonym z komunikacją. Zatoka i fotel opiekuna są obok siebie.
  Środek murawy i barierka nie zasłaniają POV; tłum nie stoi na zatoce/dojściu.
- R7: 2D/3D/panel/POV/backend mają spójne ID/rodzaj i oznaczenie ♿; stare zwykłe
  miejsca nie znikają. Jeśli zmiana wymaga przeniesienia typów na inne istniejące
  ID, osobna migracja aktualizuje oba eventy, wersje i relacje par. Migracja
  odmawia przy aktywnych hold/order dotkniętych miejsc, bez zwalniania cudzych danych.
- R8: PL/EN, desktop1440/mobile390, hit target>=44px i brak nakładania klików,
  czytelny powrót do rzędu/koszyka, bez nadmiarowych bloków technicznego UI.

## Kryteria akceptacji
- AC1: realne API/PG: pierwszy add, kolejny add, remove, zmiana typu, clear,
  conflict2sessions, duplikat/retry, timeout/recovery i staryexpectedHoldID.
  Osobno PG/API: cart poniżejminimum przechodzi, checkout begin odmawia przed
  utworzeniem order/transferem i wywołaniem providera (nie tylko disabled CTA).
- AC2: mutacje atomowe: event FOR SHARE → istniejący session advisory lock →
  kontrola order/transfer (bez odwrócenia order-locków) → hold → jedna posortowana
  suma starych/docelowych miejsc i wymaganych sąsiadów. Testy kontencji tej samej
  sesji z checkout begin, release i legacy create, bez deadlock/lost update;
  wspólny lock order ze starymi holdami/checkoutem;
  błędne dane/cudza sesja/inny event nie zmieniają miejsc. RLS i service-only RPC.
- AC3: browser dodanie od razu daje potwierdzony koszyk/clock; edycja bez ręcznej
  rezerwacji; konflikt i offline widoczne, restore/expiry/event guard zachowane.
- AC4: obejrzane overview/platform/POV2D/3D desktop/mobile, pary I/III przy
  bocznym dojściu, brak samotnego podestu na pasie wokół murawy; crowds on/off.
- AC5: wszystkie katalogi/pozycje/kamera/backend spójne; migracja lokalna testowana,
  brak cudzych modyfikacji we współdzielonym Supabase. Deploy/migracja cloud osobno.
- AC6: lint/typecheck/test/build, niezależny review oraz uczciwe rozdzielenie
  rzeczywistego PG/API od lokalnych browser fixture.

## Projekt rozwiązania
Nowy wąski cart-sync RPC/API/client/controller; koszyk jest jedynym UI blokady.
Atomowa wymiana snapshotu holda przy zachowaniu deadline, fencing expectedHoldId,
trwałe idempotency. Checkout tylko po serwerowym potwierdzeniu spełnionej polityki.
Przeniesione typy i geometria stref dostępnych w osobnym module/migracji.
Root integruje trzy oddzielne worktree: server, UI, platformy; Luna do QA/review,
Sol do transakcji i integracji. Bez nowych zależności i kont.

## Źródła i ryzyka
Lech: https://bilety.lechpoznan.pl/CMS?page=bezbarier — strefy trybun I/III,
para wózek+opiekun. To nie źródło zmierzonych współrzędnych naszego modelu.
UEFA: https://editorial.uefa.com/resources/0291-1bc63c80c17d-3b06fdde0dbe-1000/uefa_accessibility_guidelines.pdf
— wybór podwyższonych miejsc, sąsiedni opiekun i ciągi komunikacyjne.
Model pozostaje rekonstrukcją demo. Nie kopiować danych osobowych/programu ulg.
Ryzyka: równoległy legacyhold/checkout, utrata odpowiedzi, rozjazd po migracji;
wszystkie wymagają testów przed publikacją. Nie wyłączać zasad bezpieczeństwa.

## Realizacja
Bezpośrednie polecenie właściciela30.11: koszyk sam rezerwuje i realne rozmieszczenie
miejsc dostępnych. Spec zapisuje to polecenie; niezależny review kontraktu przed
integracją. Kod lokalnie zintegrowany w `82be7bc` (wcześniejsze przyrosty:
60255a7 backend, 8c8b01c frontend, a6fd053/164c874 geometria,
bf8dcc6 poprawki idempotencji i testy mieszanej kontencji).
Po odpowiedzi właściciela „Działaj dalej”01.12 wykonano cloudDDL i publikację
dffb194. Migracje w historii usługi20261201093630/20261201093638,
deploymentdpl_94MHZEosu1Tu8Mg1ATXRxp15AKd5 READY, aliaspotwierdzony.
Realny browser koszyk trzech wariantów i niezależne3D/2D pass,
wszystkie własne holdy posprzątane. Checkout nadal wyłączony.

| AC | Dowód lokalny |
|---|---|
| AC1 | Realny PostgreSQL17.11, cart SQL i WebAPI→PG: snapshoty, add/edit/clear, conflict, exact retry, minimum przed order/provider; `postgres.log`. |
| AC2 | Sześć kierunków kontencji cart↔release/checkoutbegin/legacycreate + nakładające się zbiory; prawa/RLS i cudza sesja, wszystko pass. |
| AC3 | Chromium1440/390 PL/EN: jeden add, typ/remove/clear, reload, konflikt i utracona odpowiedź; unit test expiry bez POST i checkoutfence. |
| AC4 | Obejrzane platformy I/III i POV z tłumem/puste, 44px i exactID pointer/touch/keyboard; natywny plan2D działa przy wyłączonych kontekstach WebGL. Wszystkie trzy scenariusze pass. |
| AC5 | Rzeczywista migracja lokalna: ID/ceny/liczba zachowane, guard aktywnych/sold, pary i wersje, bezpieczny rerun. Chmura nietknięta. |
| AC6 | 348+1 testów, lint/typecheck/build pass; niezależne review backendu, kontrolera i końcowej integracji. |

[Dowody i instrukcja publikacji](../../../docs/qa-evidence/cart-accessibility-2026-12-01/README.md).
Źródłowe testy integracji jasno oddzielono od browser fixture. Nie ogłasza się
rzeczywistej płatności ani oficjalnych współrzędnych stref Enei.
`review_required` konserwatywnie blokuje UI do rozstrzygnięcia przez usługę;
upływ samego zegara nie odblokowuje niepewnego zamówienia.

## Niezależny przegląd
Luna cart_ux_spec_review30.11: wymaga jawnej migracji checkoutminimum i dowodu
PG/API, oraz dokładnej kolejności locków i kontencji tej samej sesji. Root
uwzględnił oba warunki w AC1/AC2; backendbrief już obejmował te ograniczenia.


Review implementacji: backendowy świeży przegląd wskazał brak powiązania klucza
odrzuconego przez checkout i brak mieszanych wyścigów; bf8dcc6 naprawia oba,
root potwierdził na realnej bazie. Review kontrolera wykrył brak fail-closed przy
niedostępnym sessionStorage; poprawka i testy w 8c8b01c. Końcowy Luna review
App/Basket/hook/client nie znalazł blokera; mały follow-up komunikatu checkoutu
wymaga znanego order, nie samego loading-lock. Root odtworzył stary błędny stan
(timeout oczekiwanego komunikatu), poprawił i sprawdził oba viewporty. Bramki React:
stabilne hooki i event-scoping, czyszczenie timerów, ceny serwera, etykiety i
44px, brak nowej zależności lub refaktoryzacji stosu.

[Dowody produkcji](../../../docs/qa-evidence/cart-accessibility-production-2026-12-01/README.md)
· [Log publikacji](../../runs/2026-12-01-cart-accessibility-production.md).
