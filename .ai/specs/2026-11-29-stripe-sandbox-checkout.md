---
status: in-progress
created: 2026-11-29
owner: NiedzielX
related:
  - .ai/specs/implemented/2026-11-29-sandbox-order-contract.md
  - .ai/specs/2026-11-24-ticket-types-and-selection-policy.md
  - .ai/specs/2026-11-24-event-catalog-and-history.md
  - docs/SEAT_HOLD_CONTRACT.md
---

# C4b — sandbox checkout z Stripe Checkout (rekomendacja do zatwierdzenia)

## Status i decyzje

**Kod odebrany lokalnie; rzeczywisty sandbox E2E pozostaje otwarty.** Po przedstawieniu rekomendacji Stripe i tej specyfikacji właściciel polecił „dzialaj dalej”, a konto Stripe odłożył słowem „potem”. Zaimplementowano opisany lokalny zakres C4b. Utworzenie/połączenie konta i sekrety pozostają odłożone. Po odrębnej jawnej zgodzie 30.11 zastosowano migrację i opublikowano kod z checkoutem wyłączonym; szczegóły poniżej. Konto merchant, uprawnienie do sprzedaży w PLN/BLIK i dostępne metody zależą od weryfikacji konta i kraju firmy.

## Cel i zakres

Dostarczyć pierwszą widoczną ścieżkę: **własny aktywny hold v2 → order → hosted Stripe Checkout sandbox → status/recovery potwierdzany wyłącznie przez zweryfikowane zdarzenie serwerowe**. Klient widzi oczekiwanie na webhook, płatność potwierdzoną, nieudaną, wygasłą albo wymagającą ręcznego sprawdzenia. Redirect powrotny tylko otwiera status order; query/`success_url` nie dowodzi zapłaty.

Proponowana rezerwacja order ma okno około 30 minut: jawny expires_at ustawiony przy tworzeniu Session na 31 minut od utrwalonego czasu próby (minimum 30 minut + do 60 sekund buforu transportu). Kończy się w chwili zwróconego Session.expires_at; nigdy domyślne 24 h. Jest to osobna rezerwacja order; nie zmienia istniejącego 10-minutowego `events.hold_seconds` ani nie przedłuża bazowego holda. Stripe API dopuszcza Checkout Session `expires_at` od 30 minut do 24 godzin po utworzeniu. Właściwy deadline dla miejsc bierze się z odpowiedzi Session.

Użyć pełnostronicowego, hostowanego Checkout w Stripe test mode. Karty oraz BLIK/PLN są kandydatami do sandbox po akceptacji właściciela i weryfikacji kwalifikacji konta; BLIK dokumentowany jest dla klientów w PL, prezentowany w PLN, z minimum 2 PLN. Nie obiecywać metod przed sprawdzeniem konta.

**Poza zakresem:** live money, Connect/platform/multitenancy, sprzedaż wielu eventów w jednym order, refundy/chargebacki, QR/PDF/email bilety, CRM, podatki/fakturowanie, płatności poza Stripe Checkout, zmiana domeny i hostingowej konfiguracji bez osobnej zgody.

## Proponowany model i granica hold→order

Model `order`, `order reservation`, provider reference i `webhook inbox` jest propozycją do projektu migracji, nie zatwierdzonym schematem. C4a obecnie wyprowadza reservation deadline z expiry holda; C4b musi rozdzielić niezmienną datę źródłowego holda od deadline order bez zmieniania czasu holda.

1. Klient wysyła tylko własny `holdId` oraz idempotency key. Zaufany serwer pobiera `current/get` holda z sesji, kopiuje niezmienny snapshot `eventId/version/currency/subtotalMinor/items[{seatId,ticketTypeId,priceMinor}]`; nigdy nie przyjmuje cen z browsera.
2. Serwer utrwala idempotentny order `creating_checkout` i tworzy hosted Checkout Session z kluczem stabilnym dla tego ordera i kwotą z snapshotu. Nie ujawnia URL, dopóki transfer rezerwacji się nie powiedzie.
3. Jedna transakcja przenosi **całą grupę** miejsc z aktywnego 10-min holda do tego ordera i zapisuje provider reference oraz deadline równy `Session.expires_at`. Sprawdza ownership, expiry, event/version, snapshot i wszystkie seat locks pod blokadami. Konflikt choćby jednego fotela odrzuca całą operację. Nie zwraca checkout URL dla nieudanego transferu.
4. Reprezentacja właściciela rezerwacji miejsc i status `converted`/równoważnik dla źródłowego holda wymagają projektu w C4b. Aktualizować wszystkie query/`current/get/release` tak, by stary hold nie mógł zwolnić miejsc należących już do ordera, a inventory nadal traktowało order reservation jako zajęte. Zachować starą kwotę, items i 10-min expiry holda bez mutowania snapshotu.
5. Jeśli tworzenie Session zwróci niepewny timeout, retry tego samego ordera używa tej samej Stripe idempotency identity i odzyskuje tę samą Session; nie tworzy drugiej. Jeśli transfer nie dojdzie do skutku, spróbować wygasić Session tylko gdy Stripe nadal raportuje ją jako `open`; jeśli została już ukończona, pobrać stan i skierować do `review_required`, bez udawania sukcesu lub ponownej rezerwacji.

## Wymagania i kryteria akceptacji

- **R1 — autoryzacja i snapshot:** endpoint bierze event/order z serwera i hold wyłącznie z bieżącej sesji. Cudzy, już wygasły/zwolniony hold, inny event, niezgodna wersja albo seat list są odrzucane przed tworzeniem Session/order. Jeśli hold wygaśnie dopiero podczas wywołania Stripe, obowiązuje kompensacja z kroku5: brak zwróconego URL, wygaszenie otwartej Session lub jawne review/odzyskanie niepewnego wyniku; nie deklarować, że żaden zewnętrzny obiekt nie powstał. Snapshot zachowuje grosze, walutę, typ, IDs, opcjonalne metadane zatoki/opiekuna i sumę bez float/reprice.
- **R2 — atomowość i oversell:** równoległe init dwóch orderów na tym samym holdzie/miejscach daje najwyżej jeden `pending_payment`; równoległe ordery częściowo nakładających się grup nie mogą zarezerwować wspólnego fotela. Transfer i expiry/pay/release używają wspólnego porządku blokad. Inventory/current odzwierciedlają order reservation do dokładnego deadline Session (proponowane okno 30–31 minut), mimo że oryginalny hold wygasłby po 10 minut.
- **R3 — dokładna sesja Stripe:** Session jest `test mode`, hosted one-time payment, amount/currency równe snapshotowi. Jawne expires_at ustalane i zapisywane przed pierwszą próbą według powyższej polityki 31 minut; nie polegać na domyślnych 24 h. Lokalny deadline równy zweryfikowanemu Session.expires_at; nieoczekiwany termin poza ustalonym limitem blokuje ujawnienie URL i wymaga kompensacji. Nie budować line items z browser input. Dopasowanie Checkout Session do ordera korzysta z trwałego provider reference/server mapping. Właściciel najpierw zatwierdza konto/metody; nie zakładać, że BLIK jest włączony.
- **R4 — idempotencja:** identyczny order-start request zwraca ten sam order/Session; inny hold/snapshot pod tym samym kluczem daje konflikt. Tworzenie Stripe Session używa stabilnej idempotency identity per order i identycznego utrwalonego payloadu przy retry, łącznie z expires_at; nie przeliczać go ponownie przy timeout. Automatyczny create/retry jest ograniczony do pierwszych30sekund od utrwalonego firstAttemptAt i wymaga co najmniej30min30s do expires_at według zaufanego zegara serwera. Po przekroczeniu budżetu nie ponawiać starego payloadu ani nie używać nowego klucza: zachować checkout_unknown/review_required, nie ujawniać URL i uruchomić uzgodnienie/kompensację. UI nie umożliwia nowego checkoutu tego holda przed rozstrzygnięciem. Znana Session jest pobierana/wygaszana przez serwer; nieznany wynik wymaga uzgodnienia przez operatora w sandbox Dashboard, bez domysłów o sukcesie. Każda potencjalna Session ma już ograniczony zapisany expires_at, więc nie pozostaje aktywna bez końca. Webhook inbox ma unikalny klucz Stripe event ID; duplikaty/retry i równoległe dostarczenie nie powtarzają transition ani confirm/release miejsc.
- **R5 — webhook i status:** endpoint weryfikuje Stripe signature na surowym body przed akceptacją, wiąże Session z własnym orderem i pobiera/porównuje autorytatywny `payment_status`, `amount_total` i `currency` (oficjalny fulfillment guide wymaga idempotency i sprawdzenia `payment_status`). Tylko zgodna, zweryfikowana płatność przechodzi do `paid`. Powrót klienta nigdy nie potwierdza płatności. UI/reload odczytuje status przez order należący do tej sesji; nie zwraca sekretnych danych providera.
- **R6 — deadline, anulowanie i wyścigi:** jawne anulowanie/wygaszenie zamyka najpierw checkout po stronie Stripe tylko jeśli Session jest `open`; następnie w transakcji rozstrzyga lokalny order i zwalnia wyłącznie miejsca przypisane temu orderowi. Jeśli Session jest completed/paid lub event płatności ściga się z expire/cancel, stan uzgadnia się pod blokadą ordera. `paid` rozstrzygnięte według zaufanego zegara serwera przed deadline może potwierdzić snapshot; czas deklarowany przez event nie cofa już zwolnionej rezerwacji; event po zwolnieniu/deadline, kwota/waluta mismatch albo nierozstrzygnięty wyścig daje `review_required`, nigdy ciche ponowne zajęcie fotela ani auto-refund. Stripe expire endpoint przyjmuje wyłącznie `open`; sprawdzać rzeczywisty stan zamiast zakładać sukces expire.
- **R7 — sandbox E2E/recovery:** test w przeglądarce pokazuje hold→order→redirect do hostowanego Checkout testowego→test payment→webhook→status `paid`; osobno reload, cancel, expire, błąd tworzenia Session i powtórny webhook. Oczekiwanie/powrót przed webhookem pokazuje `pending`, nie sukces. Użyć testowych metod Stripe, bez live mode; po teście brak aktywnych order/hold.
- **R8 — izolacja/security:** nowe tabele wyłącznie w prywatnym `sb_hold`, RLS włączone/deny-all; nie eksponować schematu przez PostgREST. Jeżeli istniejący transport RPC wymaga publicznego entrypointu, dodać tylko wąskie `public.sb_checkout_*`/`public.sb_order_*` wrappers z EXECUTE wyłącznie service_role (REVOKE od PUBLIC/anon/authenticated) zgodnie z istniejącym wzorcem. Nie zmieniać żadnych obiektów/danych aplikacji wine ani innych publicznych tabel. API key i webhook signing secret serwerowe, odrębne od source; brak sekretów/session cookie/pełnego payloadu payment w logach. Deploy, ustawienie sekretów, migracja produkcyjna i aktywacja konta wymagają osobnej jawnej zgody.

## Kryteria odbioru

- **AC1:** dwa nakładające się order-start requests oraz group conflict w izolowanym PostgreSQL: najwyżej jeden właściciel fotela i pełne all-or-nothing; bazowe hold_seconds=600 bez zmiany.
- **AC2:** Session timeout/retry w określonym30-sekundowym budżecie i tym samym kluczem odzyskuje jedną Session; po budżecie jawny checkout_unknown/review, brak kolejnego create, brak URL i dowód kompensacji/ograniczonego expires_at; konflikt snapshotu pod starym kluczem odrzucony; URL nigdy nie ujawniony przed udanym transferem całej grupy.
- **AC3:** zły podpis, obcy order/provider reference, błędna kwota/waluta, duplikat i out-of-order webhook nie potwierdzają niewłaściwego zamówienia; właściwe paid ma jeden skutek.
- **AC4:** expiry/cancel/latepaid i webhook przed finalizacją tworzenia mają deterministyczne rozstrzygnięcie, bez porzuconych aktywnych Session/rezerwacji i bez wskrzeszania sprzedanego fotela.
- **AC5:** rzeczywisty Stripe sandbox E2E na1440×900/390×844: hosted payment, pending do zweryfikowanego potwierdzenia, reload/recovery, cancel/error i PL/EN; bez live keys/charges. Root ogląda zrzuty i weryfikuje cleanup.
- **AC6:** pełne lint/typecheck/test/build oraz niezależny review domeny/API/SQL i webhooka; wszystkie nowe tabele z RLS, brak dostępu anon/auth do RPC, brak sekretów w kliencie/logach i brak zmian wine. Mock nie zastępuje dowodu sandbox E2E.

## Docelowe pliki i weryfikacja

- C4a: rozszerzyć `src/domain/orderContract.ts` o odrębny `holdExpiresAt` i deadline order/transition. `src/domain/checkoutProviderContract.ts`: implementować Stripe adapter i signature verifier tylko po zatwierdzeniu; nie zgadywać SDK/API szczegółów przed implementacją.
- `src/server/orderApi.ts`, `src/server/orderStore.ts`, `src/server/stripeCheckout.ts`; `api/checkout.ts` (create/status/cancel wyłącznie własnej sesji) i osobne `api/stripe-webhook.ts` (zewnętrzna trasa signature-only: surowy body + `Stripe-Signature`, bez frontendOrigin/browser-origin/CSRF gate holdApi); `src/integrations/checkoutClient.ts`, `src/App.tsx`/`src/components/LiveHoldPanel.tsx` dla rozpoczęcia i odzyskania statusu.
- Nowa migracja addytywna w private `sb_hold` (dokładny model/statusy/owner FK do niezależnego review); modyfikacje `src/server/holdApi.ts`, `src/server/holdStore.ts`, `api/seat-api.ts` tylko tam, gdzie potrzebne do atomowego transferu i ochrony release. Nie edytować/zmieniać innych aplikacji.
- Dodać order-domain/API tests oraz izolowany PostgreSQL test harness dla wyścigów dwóch hold/orderów, fail-atomic group, timeout/idempotency, hold expiry vs order expiry i pay-vs-expire/cancel. Browser acceptance 1440×900 i 390×844 obejmuje payment-result/reload/webhook retry; nie używać realnych płatności.

## Zależności i bramki

- Najpierw owner approval wyboru Stripe Checkout, merchant/seller model, konto kwalifikowane do PLN i wymagane payment methods. Docs Stripe wskazują hosted Full page jako rekomendowane UI; BLIK wymaga klienta PL/PLN i aktywnej kwalifikacji konta.
- Przed C4b runtime: niezależny review tego draftu, osobna zgoda na migrację `sb_hold`, połączenie sandbox account/sekrety, konkretne dependencies oraz deploy. Używać wyłącznie zatwierdzonego projektu `sb_hold`; bez nowych tabel w public lub zmian obiektów wine; wąskie service-only RPC wrappers opisano w R8.
- C4b nie dowodzi live merchant eligibility, settlement, zgodności prawnej, produkcyjnych webhooks, refundów ani dostarczenia biletów. Realne obciążenia i production checkout to dalsze zakresy i osobne zgody.

## Źródła oficjalne

- [Stripe Checkout](https://docs.stripe.com/payments/checkout) — hosted/full-page Checkout Sessions.
- [Stripe BLIK](https://docs.stripe.com/payments/blik) — PL, PLN, konto i kwota minimalna zależą od warunków dokumentacji.
- [Create Checkout Session](https://docs.stripe.com/api/checkout/sessions/create) — Session expiry 30 min–24 h po utworzeniu.
- [Expire Checkout Session](https://docs.stripe.com/api/checkout/sessions/expire) — można wygasić wyłącznie `open` Session.
- [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page) — webhook jest wymagany, sukces redirectu nie wystarcza; obsłużyć ponowienia idempotentnie i sprawdzić status Session.

## Realizacja

Historycznie był to draft; późniejsze polecenie właściciela i odbiór lokalnego kodu opisano poniżej. Agent nie zatwierdza sam zakresu ani publikacji.

## Niezależny review

comparison_spec_review wskazał sprzeczność R1 z wyścigiem expiry podczas zewnętrznego
create oraz brak jawnego expires_at. Root rozdzielił odrzucenie przed create od
kompensacji po nieudanym transferze i określił jawny, utrwalony deadline próby,
stabilny także przy retry. Proponowane 31 minut uwzględnia minimum Stripe 30 minut i do 60 sekund
transportu; dokładny zwrócony termin jest autorytatywny i wymaga zgody właściciela.
Root doprecyzował też private tables/service-only RPC wrappers i dodał AC1–AC6.
Status draft, bez runtime/DB/Stripe operations.

Końcowy recheck wskazał ograniczenie retry po upływie buforu60s. Dodano jawny
budżet30s z kontrolą pozostałego minimalnego terminu i terminalną ścieżkę
checkout_unknown/review, bez nowego klucza i bez obietnicy automatycznego
odzyskania nieznanej Session po dowolnym czasie. Obsługa ręcznego uzgodnienia
jest granicą tego sandbox MVP; nie wymaga nowego panelu staff w aplikacji.

## Polecenie realizacji

Po przedstawieniu gotowego C4a, rekomendacji Stripe i konkretnej specyfikacjiC4b
właściciel polecił „dzialaj dalej”. Realizujemy ten opisany kolejny etap ze Stripe
w sandboxie. Nie jest to zgoda na realne obciążenia, nowe konta/sekrety, publikację
lub zastosowanie nieprzejrzanej migracji na współdzielonej produkcji.

## Odbiór lokalny — 2026-11-30

Backendae25ce0 + poprawkac2db1e3; UI6a465e7; SQLfcbcad2 + poprawka65aae53.
Root połączył trzy osobne worktree i wykonał pełne bramki: lint/typecheck/build
oraz318 testów źródła +1 kompilowanego API. C4a type proof pozostaje dostępny.

| AC | Wynik i granice |
|---|---|
| AC1 | Realne PG17.6: all-or-nothing, wspólne blokady, pierwotny hold10min, osobny order; legacy fixture przed/po bez regresji |
| AC2 | API/runtime retry i kompensacja, stablepayload/key, brak URL przedattach; actualAPI→PG potwierdza jedną Session z transportfixture |
| AC3 | Raw signature, testmode, kwota/waluta/providerref, inbox dedup/deferred, foreign owner; realAPI+PG z podpisanym fixture |
| AC4 | Realne PG races pay/cancel/deadline/reclaim/staryrelease; old-begin red deadlock odtworzony, nowy green; crash-kompensacja review |
| AC5 | Desktop1440PL/mobile390EN z atrapami API/hostedpage pass, root obejrzał4PNG. PRAWDZIWY STRIPE E2E NIE ODEBRANY: konto odłożone przez właściciela |
| AC6 | Pełne bramki pass, niezależny SQL review, realne PG grants/RLS anon/auth denied; brak zmian cloudDB/sekretów/deployu |

Kompensacja: przed zewnętrznym expire zapisuje się review_required z dedykowanym
checkout_compensation_pending. To blokuje konkurencyjny attach i pozostaje prawdziwe
po utracie odpowiedzi/crash. Dopiero potwierdzony expired+unpaid i brak paid inbox
dopuszcza failed; niepewna sesja nie jest przedstawiana jako rozstrzygnięta porażka.

Dowody: docs/qa-evidence/checkout-local-2026-11-30. Instrukcja późniejszej aktywacji:
docs/CHECKOUT_SANDBOX_SETUP.md. Spec pozostaje in-progress z powodu AC5 i aktywacji
sandboxu; nie przenosić do implemented na podstawie mocked hostedpayment.


## Publikacja z wyłączonym checkoutem — 2026-11-30

Właściciel jawnie zatwierdził migrację i publikację C4b. Zastosowano migrację
jako version20261130144433; prywatne tabele mają RLS, siedem RPC nie pozwala
anon/authenticated na EXECUTE. Katalogi obu eventów i czas holda bez zmian.
Production READY dpl_D3Eg2KomMPofbFJTeDaSwid4raMj, źródła e934eae, alias potwierdzony.
Bez konta Stripe/nowych sekretów: status configured=false, webhook503.
Prawdziwe produkcyjne quote/hold/reload/release desktop/mobile obu eventów oraz
WebGL/porównanie przeszły; root obejrzał cztery PNG, 0 aktywnych holdów po cleanup.
Nie jest to AC5 hosted Stripe sandbox E2E; spec nadal in-progress.
Dowody: docs/qa-evidence/checkout-production-2026-11-30/README.md.
