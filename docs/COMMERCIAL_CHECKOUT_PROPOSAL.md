# Draft do review — C4: zamówienie i checkout w sandboxie

**Status:** propozycja, niezatwierdzona; bez implementacji, migracji, wyboru operatora ani deployu  
**Powiązania:** `.ai/specs/2026-11-21-seatlayer-feature-parity.md` (C2/C4, M14); `docs/SEAT_HOLD_CONTRACT.md`; `.ai/specs/2026-11-24-ticket-types-and-selection-policy.md` (quote v2, snapshot cen)

## Problem i cel

Obecny flow kończy się czasowym demo holdem. Hold nie jest zakupem: nie ma zamówienia, potwierdzonej płatności, biletu ani handoffu; `POST /api/holds/:id/handoff` jest wyraźnie poza bieżącym kontraktem. Przygotować pierwszy, ograniczony produktowo krok: utworzenie zamówienia z ważnego holda i przejście checkoutu w trybie sandbox, z autorytatywną rezerwacją i powtarzalną obsługą webhooków.

W pierwszym kroku nie przyjmować prawdziwych płatności, nie wystawiać biletów i nie deklarować sprzedaży. Nie wybierać operatora z góry. Właściciel musi wybrać operator/merchant model i zatwierdzić warunki handlowe przed provider adapterem lub sandbox E2E.

## Zakres pierwszego przyrostu do zatwierdzenia

- Zdefiniować provider-neutralny model `order` i wersjonowany kontrakt: create checkout z własnego aktywnego holda, odczyt statusu, handoff URL zwracany wyłącznie przez serwer oraz jawny wynik po powrocie.
- Zachować dokładny serwerowy snapshot eventu, foteli, typów, kwot w groszach, waluty i wersji z quote/hold; klient nie przesyła autorytatywnej ceny.
- Dodać bounded `pending_payment` reservation/order state z jasnym terminem i atomowym przejściem miejsc. Nie używać expiry pierwotnego holda do niejawnego zwolnienia miejsc już objętych aktywnym zamówieniem.
- Zdefiniować interfejs operatora i stan sandboxu. Faktyczny adapter i browser sandbox test wykonać dopiero po decyzji właściciela o operatorze.
- Poza zakresem: produkcyjne obciążenia, refundy/chargebacki, bilety QR/PDF/email, rachunki/podatki, konta kupujących, konto organizatora, zmiana domeny oraz retry/operacje staff.

## Wymagania i kryteria akceptacji

- **R1 — zaufane utworzenie:** serwer przyjmuje tylko własny, aktywny, niewygasły hold; weryfikuje event, quote snapshot/version/currency i stan każdego fotela. Brak lub utrata sesji, hold cudzej sesji, hold po expiry i niespójny snapshot są odrzucane bez zamówienia.
- **R2 — ochrona przed oversell:** transakcja blokuje event i miejsca w stałym, wspólnym porządku z hold/create/release. Przejście `active_hold → pending_order` albo cała grupa, albo żaden fotel. Unikalne powiązanie seat/event z aktywnym holdem/zamówieniem uniemożliwia drugiemu zamówieniu objęcie tych samych miejsc. Ograniczony termin sandbox payment; po expiry przejście atomowo uwalnia tylko wciąż przypisane miejsca. Zdefiniować zachowanie późnego `paid` po expiry (co najmniej `manual_review/refund_required`; nigdy ponowne sprzedanie zajętego miejsca ani ciche potwierdzenie).
- **R3 — idempotencja zamówienia:** klucz idempotencji powiązany z sesją, eventem i hash’em kompletnego requestu. Dokładny replay zwraca to samo order/checkout; zmieniony hold/snapshot pod tym samym kluczem daje konflikt. Retry sieciowe nie tworzą drugiego order ani drugiego checkout intent.
- **R4 — bezpieczny stan płatności:** przeglądarka/powrót z operatora nie potwierdza płatności. Tylko zweryfikowane zdarzenie serwer-serwer może zmienić stan. Dostępny dla klienta status pochodzi z własnego order, z jawnymi `pending`, `paid`, `failed`, `expired`/`review` stanami; nie ujawnia cudzych danych.
- **R5 — webhook:** adapter weryfikuje podpis nad surowym body oraz wymagane timestamp/origin według decyzji operatora; sekret wyłącznie po stronie serwera. Unikalny klucz `(provider, provider_event_id)` i transakcyjny zapis inbox + przejście order gwarantują: duplikat nie powtarza skutku i dostaje bezpieczne 2xx; błędny podpis odrzucony; out-of-order/nieobsługiwane zdarzenie nie cofa stanu terminalnego; retry po awarii daje jeden skutek. Nie logować sekretu, payloadu płatniczego ani danych karty.
- **R6 — zgodność sumy:** każda pozycja i suma order są dokładnie równe niezmiennemu snapshotowi holda/quote, w integer minor units jednej waluty. Różnica wersji/ceny wymaga nowego wyboru/quote przed utworzeniem order.
- **R7 — dowody sandbox:** na izolowanej bazie testy równoległego tworzenia dwóch zamówień na wspólny fotel/grupę (dokładnie jedno powodzenie), timeout/retry, idempotentny webhook, zły podpis, duplikat, zdarzenie poza kolejnością, expiry i późne `paid`. Po decyzji o operatorze sandbox E2E: hold → order → operator sandbox → webhook `paid` → odzyskany status; brak prawdziwego obciążenia, brak aktywnych holdów/testowych order po cleanup.
- **R8 — granica wydania:** osobna specyfikacja i jawna zgoda właściciela przed produkcyjnymi płatnościami, kontem/sekretami operatora, merchant configuration lub deployem.

## Zależności i decyzje właściciela

1. Potwierdzić, że zakres ma pozostać demonstracyjnym sandboxem bez realnych płatności.
2. Wybrać operatora/merchant of record dopiero po porównaniu dostępności w kraju, PLN/rozliczeń, metod płatności, odpowiedzialności za KYC, zwroty i webhooks. Bez tej decyzji nie da się zatwierdzić adaptera, podpisów, checkout URL ani rzeczywistej sandbox E2E.
3. Określić termin blokady płatności, zachowanie anulowania/powrotu oraz późnej autoryzacji po expiry. Nie zakładać automatycznego zwrotu.
4. Potwierdzić model sprzedawcy/klubu i kto później obsługuje zwroty, support oraz spory. To warunek przed jakąkolwiek produkcyjną sprzedażą.
5. Zależności techniczne: istniejące event-scoped B1, quote/hold v2 i inventory; C0 tenant/authorization tylko jeśli scope rozszerzy się poza pojedyncze demo. Nie dodawać GA, allocation ani cross-event order w tym kroku.

## Co można przygotować po zatwierdzeniu zakresu, przed wyborem operatora

- Czyste domenowe stany order i przejścia wraz z testami, bez prawdziwych API.
- Provider-neutralne request/response i idempotency contracts, adapter interface oraz threat/race model.
- Izolowane testy transakcji oversell, timeoutów, late events i webhook inbox na lokalnym PostgreSQL; migrację dopiero po osobnej specyfikacji/zgodzie na implementację.
- UI teksty dla „przygotowanie checkoutu”, oczekiwania i błędu sandbox, ale bez udawanego „zapłacono”.
- Checklistę danych potrzebnych do wyboru operatora. Nie tworzyć fałszywego hosted-checkout URL ani testowego „payment success” jako dowodu integracji.

## Poza zakresem tej propozycji

To draft do review. Nie zatwierdza sam siebie; nie zmienia bazy, kont, sekretów ani infrastruktury. Po decyzji właściciela przygotować właściwą specyfikację implementacyjną i niezależny review.

## Pochodzenie i status

Przygotowano29.11 przez agenta fan_next_features, odczytano przez root.
To materiał wejściowy do konkretnej specyfikacji, nie gotowy projekt finansowy
ani zatwierdzenie implementacji. Wymaga niezależnego review właściwej specyfikacji.

## Bieżący przyrost — 2026-11-29

C4a został osobno zatwierdzony i odebrany: czyste kontrakty order/checkout,
bez runtime/UI/DB. [Implementacja i AC](../.ai/specs/implemented/2026-11-29-sandbox-order-contract.md).
Powyższy szeroki checkout nadal propozycją. Następna integracja wymaga wyboru
operatora i specyfikacji C4b. [Rekomendacja](PAYMENT_PROVIDER_RECOMMENDATION.md):
Stripe Checkout sandbox, z jawnym dopasowaniem deadline rezerwacji do sesji.
