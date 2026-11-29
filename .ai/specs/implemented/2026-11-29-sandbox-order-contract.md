---
status: implemented
created: 2026-11-29
owner: NiedzielX
related:
  - .ai/specs/2026-11-21-seatlayer-feature-parity.md
  - docs/SEAT_HOLD_CONTRACT.md
  - .ai/specs/2026-11-24-ticket-types-and-selection-policy.md
---

# C4a — provider-neutralny kontrakt order/checkout w sandboxie

## Problem

Bieżący quote v2 i hold zapisują serwerowy wybór i dokładną kwotę, ale hold jest czasową blokadą, nie zamówieniem ani płatnością. Kontrakt holda wyłącza `handoff` do osobnego checkout. C4 z planu parytetu obejmuje szersze hosted ticketing; ten mały C4a ma przygotować bezpieczny kontrakt domenowy, zanim właściciel wybierze operatora.

## Cel i zakres

Zdefiniować czystą domenę i kontrakty provider-neutralne dla order utworzonego z własnego aktywnego holda, idempotency oraz zdarzeń płatniczych. Dodać tylko czysty TypeScript i testy jednostkowe; symulator istnieje wyłącznie jako fixture/test adapter i nie jest dostępny aplikacji.

C4a **nie** dodaje runtime endpointu, UI, DB/API, migracji, zależności, sekretów, prawdziwego operatora, płatności, hosted URL ani deployu. Nie zmienia hold/quote v1/v2. Wybór operatora, merchant model i jego sandbox credentials są bramką C4b; C4a nie dowodzi pełnego checkout E2E.

## Kontrakt bazowy i propozycja modelu

- Źródłem order jest istniejący `SeatHold` v2: `{id,eventId,status,expiresAt,version,currency,subtotalMinor,items}`. Pozycja zachowuje `{seatId,ticketTypeId?,priceMinor}` i istniejące metadane dostępności, jeśli występują. Cena jest integer minor units; nie przeliczać przez zmiennoprzecinkowe PLN.
- Order snapshot jest niezmienną kopią `eventId`, `holdId`, `version`, `currency`, `subtotalMinor` i uporządkowanych items. Suma pozycji musi być dokładnie równa `subtotalMinor`. Klient nie podaje ani nie nadpisuje kwot.
- **Propozycja, nie zatwierdzony model danych:** `OrderSnapshot`, `OrderState` oraz `VerifiedPaymentEvent`. To czyste typy/rekordy domeny, nie decyzja o tabeli ani API.
- Kandydat na stany: `pending_payment`, `paid`, `failed`, `cancelled`, `expired`, `review_required`. `review_required` oznacza late/ambiguous paid do ręcznego uzgodnienia; nie wykonuje refundu.
- Adapter przyszłego operatora implementuje `createCheckout(order, adapterIdempotencyKey) → {providerReference, checkoutUrl}` oraz mapuje **zweryfikowane** provider events do `VerifiedPaymentEvent`. C4a określa kształt kontraktu i conformance tests; nie implementuje zewnętrznego adaptera ani `checkoutUrl` generatora.

## Wymagania

- **R1 — akceptacja holda:** przyszła warstwa serwerowa dostarcza zweryfikowany własny hold i oczekiwany event; czysta factory nie uwierzytelnia cookie ani nie dowodzi własności. Factory przyjmuje tylko hold o `status=active`, zgodnym `eventId`, przed `expiresAt`, z unikalnymi seat IDs, prawidłowym integer `version`, walutą zgodną z oczekiwaną konfiguracją wydarzenia i poprawną sumą. `released`, `expired`, niespójny lub cudzy event odrzuca bez side effectu.
- **R2 — niezmienny snapshot:** zmiana wejściowego obiektu po utworzeniu order nie zmienia snapshotu. Zachowaj typ biletu, identyfikator fotela, wersję, walutę i grosze dokładnie; brak ponownego wyliczenia ceny z katalogu.
- **R3 — idempotency zamówienia:** klucz wyszukiwania ma postać `(trustedSessionScope, eventId, idempotencyKey)`; fingerprint snapshotu NIE jest częścią tego klucza. Osobny fingerprint obejmuje holdId, version, currency, subtotalMinor i pełne uporządkowane items. Trafienie tego samego klucza z identycznym fingerprintem daje ten sam logiczny order; trafienie z różnym fingerprintem daje konflikt. `trustedSessionScope` pochodzi z przyszłej warstwy serwerowej po uwierzytelnieniu, nigdy z JSON klienta; nie trafia do snapshotu, publicznego API ani logów. C4a modeluje decyzję lookup/porównanie w pamięci, nie trwałą współbieżną idempotencję. Klucz checkout create jest stabilny per order, więc retry adaptera nie tworzy drugiej sesji operatora.
- **R4 — deterministyczne przejścia:** wyodrębniona funkcja domenowa obsługuje: pending→paid/failed/cancelled/expired; paid jest terminalny dla duplikatów i out-of-order; cancel/expiry są idempotentne. Zdarzenie `paid` po `failed`/`cancelled`/`expired` lub po terminie daje `review_required`, nigdy zwykłe `paid`; nie inicjuje automatycznej refundacji. Późne zdarzenie nie może wskrzesić rezerwacji.
- **R5 — idempotency zdarzeń:** unikalność `(providerId, providerEventId)` jest regułą kontraktu. Powtórzony event nie powtarza przejścia ani skutku; nieznane zdarzenie/order jawnie odrzucone/odłożone przez adapter caller. Eventy po stanie terminalnym nie cofają ani nie podwajają skutku.
- **R6 — zaufanie:** powrót przeglądarki, query string, URL callbacku, `success=true` ani UI nigdy nie są dowodem płatności. Czysta domena przyjmuje wyłącznie typ `VerifiedPaymentEvent`; adapter C4b musi zweryfikować podpis na surowym body i reguły timestamp/replay operatora przed mapowaniem. Sekrety, quote tokeny, cookies i dane karty nie należą do order model/logów.
- **R7 — anty-oversell, wymaganie dla C4b:** stan `pending_payment` musi mieć ograniczony reservation deadline i atomowo zachowywać zajętość wszystkich miejsc z holda. Przejście hold→order rezerwuje całą grupę albo żadnego fotela; wspólny porządek blokad z istniejącymi create/release/expiry oraz kontrola event/version eliminują współbieżne podwójne booking. C4a typami/testami dokumentuje ten warunek, lecz nie dowodzi jego implementacji.
- **R8 — brak zależności od wyboru operatora:** nie przypisywać provider-specific podpisów, statusów, API ani merchant semantics do neutralnego modelu. Jawnie wersjonować mapowanie w C4b po decyzji operatora.

## Kryteria akceptacji

- **AC1:** testy hold→snapshot akceptują aktywny, przyszły hold; odrzucają statusy terminalne, past expiry, event mismatch, duplikaty ID, ujemne/niecałkowite/unsafe kwoty, błędny format waluty lub niezgodność z konfiguracją, błędny version i sum mismatch.
- **AC2:** test potwierdza dokładną równość groszy, waluty, event/version, item order, ticket type i opcjonalnych metadanych; mutowanie źródłowego obiektu nie zmienia snapshotu.
- **AC3:** dwa identyczne requesty z tą samą idempotency identity zwracają ten sam logiczny rezultat; ten sam klucz wyszukiwania ze zmienionym hold/version/item/kwotą daje konflikt. Zmiana event/session scope/key oznacza odrębny zakres lookup, nie konflikt fingerprintu; dostępność miejsca nadal musi wymusić przyszła transakcja C4b. Checkout adapter test fixture otrzymuje identyczny, stabilny klucz przy retry order.
- **AC4:** tablica przejść obejmuje pending, każdą terminalną ścieżkę, duplicate, cancel, expiry, late paid, failed→paid zawsze review_required (także przed deadline), paid→failed/refund notice i zdarzenia out-of-order. Wynik nigdy nie cofa terminalnego stanu ani nie nazywa late paid zwykłym sukcesem.
- **AC5:** powtórzony `(providerId, providerEventId)` jest no-op; różne IDs dla tego samego statusu nie podwajają transition effect; unverified event nie spełnia kontraktu typu domenowego. Unit tests nie są dowodem weryfikacji podpisu.
- **AC6:** fake adapter istnieje wyłącznie pod testami i spełnia interfejs kontraktu; nie ma importu z aplikacji, endpointu, UI ani domyślnego `checkoutUrl`. Test obejmuje późniejszy adapter test harness bez zależności na jego markę.
- **AC7:** docelowe `npm test`, lint, typecheck i build przechodzą po implementacji; independent review sprawdza sumy, idempotency i kolejność/out-of-order. Bez zmian bazy/endpointu/deployu.

## Projekt rozwiązania i pliki docelowe

- `src/domain/orderContract.ts` — typy readonly, factory walidująca snapshot, czysty fingerprint/idempotency comparison i reducer zdarzeń; bez importów z Supabase, HTTP, UI lub SDK operatora.
- `src/domain/orderContract.test.ts` — testy AC1–AC5; deterministic clock wstrzyknięty do funkcji expiry, bez sleep.
- `src/domain/checkoutProviderContract.ts` — provider-neutralny interfejs order→checkout i normalized verified event; komentarz kontraktowy: adapter odpowiada za signature verification przed utworzeniem `VerifiedPaymentEvent`.
- `src/domain/checkoutProviderContract.test.ts` — in-memory fake tylko w pliku testowym, retry stability i adapter conformance; nie eksportować fake z modułu produkcyjnego.
- Zaktualizować jedynie komentarz/link do kontraktu i indeks zakresu C4, jeśli znajduje się właściwe miejsce; brak runtime consumers w C4a.

## Zależności, ryzyka i dalsze bramki

- Wymaga B1 event identity i B5a quote v2, ale nie zmienia ich. Wymaga istniejących `SeatHold`/`SeatQuote` typów, idempotency create i sesji holda.
- Ryzyko martwego kodu ogranicza jawna granica: wyłącznie domena+testy teraz; C4b musi dostarczyć wybrany sandbox adapter implementujący interfejs i przetestować go tym samym conformance suite. Jeśli właściciel nie wybierze operatora, C4a pozostaje udokumentowanym kontraktem, nie rozbudowywanym modułem runtime.
- C4a **nie dowodzi** transaction/DB anti-oversell, realnej idempotencji webhook inbox, signature verification, osiągalności operatora, merchant settlement, anulowania u providera, refundu, produkcyjnych sekretów ani user-visible checkout. Te wymagają C4b/C4c i wybranych umów/modelu.
- C4b zaczyna się dopiero po oddzielnej decyzji: operator/merchant of record, obsługiwane waluty i metody, expiry/cancel policy, podpisy/retry webhooków, source of funds/refunds i sandbox account. Realne płatności i production deployment wymagają dalszej jawnej zgody.

## Realizacja

Kontrakt domenowy i testowy adapter opisano w `src/domain/orderContract.ts`
i `src/domain/checkoutProviderContract.ts`. Deadline używa terminu oryginalnego
holda i zegara serwera. Spóźnione lub niezgodne kwotą albo walutą zdarzenie
`paid` kieruje zamówienie do `review_required`. Ponowna płatność w tym stanie
nie zmienia wyniku i nie potwierdza miejsc.

Reducer zwraca deklarowaną zmianę rezerwacji oraz klucz zaakceptowanego eventu.
C4b musi spiąć zapis eventu, stanu i efektu w jednej transakcji. Adapter C4b jest
odpowiedzialny za weryfikację podpisu, reguł timestamp/replay i przypisania
provider reference do sesji checkout przed oznaczeniem eventu jako zweryfikowany.

Szczegóły i bramki zapisano w [logu C4a](../runs/2026-11-29-c4a-implementation.md).

## Niezależny review i poprawki

Świeży agent comparison_spec_review potwierdził zgodność granicy C4a z typami
SeatHold v2 i wskazał trzy niejasności. Root rozdzielił lookup key od fingerprintu,
określił pochodzenie session scope z przyszłej zaufanej warstwy serwerowej oraz
ustalił failed→paid jako review_required. Doprecyzowano też granicę auth:
czysta factory nie dowodzi własności sesji ani atomowości bazy.
Status pozostaje draft; nie rozpoczęto implementacji.

Końcowy niezależny recheck poprawionych R1/R3/R4/AC3/AC4: brak pozostałych
blockerów. C4a nadal draft; wybór operatora i sandbox E2E należą do C4b.

## Zatwierdzenie właściciela

Właściciel29.11 odpowiedział „zatwierdzam” na konkretne pytanie o C4a.
Zatwierdzono opisany kontrakt/domenę i testy, bez UI/DB/API/realnych płatności.
Historyczne zapisy draft powyżej opisują etap review, nie aktualny status.

## Odbiór integratora

Implementacjaedf6ced zintegrowana jakocab40cb. Root przejrzał kod i testy.
Niezależny review: poprawiono dane kwoty/waluty w normalized paid i kontrolę
zgodności przed potwierdzeniem. Brand jest świadomą nominalną granicą adaptera:
wyłącznie przyszły trusted adapter może użyć asercji po sprawdzeniu podpisu,
replay/timestamp i powiązania provider reference z próbą checkoutu. Nie jest
mechanizmem runtime auth. Poprawność expectedCurrency pochodzi ze zwalidowanej
konfiguracji serwera; factory sprawdza format i zgodność, nie cały rejestr ISO.

| AC | Dowód |
|---|---|
| AC1–AC2 | Immutable whitelist snapshot, poprawne ID/status/deadline/version/currency i exact sum, MAX_SAFE_INTEGER, source mutation, optional metadata |
| AC3 | Osobny tuplelookup i canonical ordered fingerprint, retry/conflict i scope separation; stały klucz adaptera |
| AC4–AC5 | Tablica przejść, late/mismatched paid→review bezconfirm, dedup/no repeated effect, foreign order rejected; osobny kompilowany negative fixture |
| AC6 | Fake tylko w checkoutProviderContract.test.ts; brak runtime consumers/endpointów |
| AC7 | Lint/types/full tests283+1 i build pass; root focused10/10, typeproof i standard npm run build pass |

Root negative proof: node scripts/test-order-contract-types.mjs. Normalny tsconfig
wyklucza test.ts, więc sprawdzenie jest oddzielnie kompilowane.
Nie uruchamiano przeglądarki: brak zmiany UI i importów runtime. EntryJS po
normalizacji nazw chunków identyczny z wdrożonymB6. Tailwind dołączył nieużywaną
klasę transition ze skanowania komentarzy/testów, co zmieniło hashCSS i odwołania
wJS; nie deklarujemy identycznego binarnego buildu.
Bez migracji, sekretów, operatora i publikacji. C4a nie jest działającym checkoutem;
C4b pozostaje osobnym zakresem. Rekomendacja operatora w docs/PAYMENT_PROVIDER_RECOMMENDATION.md.
