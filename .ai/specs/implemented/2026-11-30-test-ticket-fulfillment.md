---
status: implemented
created: 2026-11-30
owner: NiedzielX
related:
  - .ai/specs/2026-11-29-stripe-sandbox-checkout.md
  - docs/CHECKOUT_API_CONTRACT.md
---

# C4c — pobranie i druk biletu demonstracyjnego

## Problem
C4b ma status własnego zamówienia, ale brak dalszej ścieżki kibica po `paid`.
Kod jest opublikowany z checkoutem wyłączonym. Konto Stripe i rzeczywisty sandbox
E2E pozostają odłożone przez właściciela; testy z atrapami tego nie zastępują.

## Cel i zakres
Własne zamówienie potwierdzone przez serwer jako `paid` pozwala obejrzeć,
pobrać jako SVG i wydrukować bilet demonstracyjny w PL/EN, z marką Beyond.
Obsługujemy oba istniejące eventy demo osobno, bez mieszania zamówień.
Każdy dokument ma czytelny napis „DEMO — NIE JEST BILETEM WSTĘPU” lub lokalizowany
odpowiednik „DEMO — NOT VALID FOR ADMISSION”.

Poza zakresem: QR i walidacja wejścia (osobny późniejszy przyrost), e-mail,
scanner, panel obsługi, live money, prawdziwe bilety wstępu, refundy,
nowa infrastruktura, zależności, migracje, sekrety i uruchomienie Stripe.
PDF uzyskiwany przez funkcję drukowania przeglądarki; brak biblioteki PDF.

## Wymagania
- R1: świeży, udany odczyt własnego order przez sesyjne API `get/current`, ze
  statusem `paid`, jest warunkiem widoku i eksportu. Serwer sprawdza właściciela;
  `paid` w bazie pochodzi ze zweryfikowanej ścieżki C4b. Route/query wybiera tylko
  order do pobrania, nigdy nie ustala uprawnienia, ceny ani statusu.
- R2: payload dokumentu korzysta wyłącznie z serwerowego snapshotu zamówienia
  oraz katalogu eventów po zgodnym eventId. Nie przyjmować caller-supplied items.
  Nie dodawać trybu mock-paid w runtime, parametru URL ani przełącznika storage.
- R3: brak cookie/hasha sesji, provider IDs, payment payload i danych klienta
  w dokumencie, logach ani adresie pobrania. Brak publicznego adresu biletu.
- R4: widok, SVG i wydruk zawierają ostrzeżenie demo, miejsca, typy biletów,
  etykietę i sezonowy dateLabel właściwego eventu oraz kwotę snapshotu w groszach.
  Nie wymyślać konkretnej daty ani pola venue, którego nie ma w katalogu.
- R5: PL/EN zgodnie z językiem aplikacji; pobranie SVG i style druku bez nowych
  zależności, z poprawnym escapingiem tekstu i bez skryptów/zewnętrznych zasobów.
- R6: pending/unknown/review/failed/cancelled/expired i błędy odczytu nie wydają
  biletu. Zmiana order/eventu czyści poprzedni dokument; download ponownie
  potwierdza aktualny własny paid order. Widoczny powrót do zamówienia i wyboru.

## Kryteria akceptacji
- AC1: API odrzuca cudzą sesję; brak sesji/order oraz wszystkie nie-paid stany
  nie dają biletu. Własny, świeżo odczytany paid order daje dokument.
- AC2: zmiana query, success URL, local storage lub client status nie odblokowuje
  dokumentu. Brak produkcyjnej ścieżki mock-paid; izolowane fixture tylko w testach.
- AC3: oba eventy zachowują właściwe miejsca/typy/cenę; dokument nie ujawnia
  zakazanych identyfikatorów. Tekst z symbolami HTML/XML jest bezpiecznie escapowany.
- AC4: desktop1440 i mobile390, PL/EN, brak overflow/błędów; obejrzane SVG i
  wydruk (print media) z lokalizowanym ostrzeżeniem. Powrót do zamówienia działa.
- AC5: testy domeny/API/UI i lint/typecheck/test/build pass; dowody fixture jawnie
  oznaczone. Rzeczywisty Stripe E2E nadal wymagany osobno do zamknięcia C4b.

## Projekt rozwiązania
1. Domena payloadu w src/domain/ticketFulfillment.ts; separacja od autoryzacji.
2. Własny świeży odczyt przez istniejący checkoutClient/get/current i controller;
   serwerowa kontrola właściciela pozostaje w istniejącym API.
3. Komponent biletu przy CheckoutPanel, eksport SVG i print styles, i18n PL/EN.
4. Testy izolowane statusów/obcej sesji/XML/eventów i browser evidence.
5. Bez podpisu i klucza, bo dokument nie daje wstępu. Zmiana tej własności wymaga
   osobnej specyfikacji. Publikacja pozostaje osobnym krokiem po odbiorze.

## Ryzyka i otwarte pytania
Demo można skopiować; nie jest dokumentem wstępu. Bez aktywnego Stripe funkcja
pozostaje niedostępna dla realnych sesji paid; testy używają izolowanych fixture.
QR, podpisy i skanowanie wymagają osobnego modelu bezpieczeństwa i decyzji zakresu.

## Niezależny przegląd
Luna c4c_spec_review, świeży kontekst, 30.11: uwzględniono dwa eventy, brak venue,
świeży autoryzowany odczyt zamiast zaufania do klienta, jawny SVG/print oraz
odroczenie QR zamiast implementacji pozbawionej walidacji. Root sprawdził draft.

## Realizacja
Właściciel zatwierdził 30.11 słowami „zatwierdzam dalej” w odpowiedzi na pytanie C4c.
Implementacja i lokalny odbiór zakończone: domena65fd45b (agentd0ec07e),
UI3bedbc7 (agente35c86d/a88efb7), root0f63ae9. Bez nowej publikacji/sekretów/Stripe.

| AC | Dowód |
|---|---|
| AC1 | Kontroler7 testów: non-paid/foreign/missing/wrongorder/wrongevent/failure; istniejący checkoutRuntime kontroluje sesję API; browser denied freshread czyści dokument |
| AC2 | Brak runtime mock switch; browser query success/statuspaid nie pokazuje biletu pending; świeży get każdej operacji |
| AC3 | Domena5 testów: eventy, dostępne miejsca, snapshot/grosze i escaping XML/prywatność; SVG i PDF obejrzane |
| AC4 | Desktop1440PL/mobile390EN, powrót Escape/Tab, SVG i print/pdf, grupa10 mieści się1A4; root obejrzał zrzuty |
| AC5 | lint/typecheck/build oraz330+1 pass, niezależny code review i recheck; fixture jawnie lokalne. C4b E2E nadal odłożony |

Root poprawił znaleziony w review Shift+Tab z nagłówka (RED→GREEN), ograniczył
CSS druku do portalu i sprawdził zwykły Ctrl+P. Bez zmiany uzgodnionego zakresu.
Dowody: docs/qa-evidence/demo-ticket-2026-11-30/README.md.
Log: .ai/runs/2026-11-30-c4c-ticket-integration.md.

## Publikacja — 2026-11-30

Właściciel zaakceptował publikację konkretnego commitu odpowiedzią „lecimy”.
Deployment dpl_4xy5enoEw3Tg1KhjnPHo5QP5PXGc READY ze źródełd2f9292;
alias salesbeyond.vercel.app potwierdzony. Checkout wyłączony, bez DB/sekretów.
Prawdziwe produkcyjne quote/hold/recovery/release desktop/mobile obu eventów
oraz WebGL/porównanie pass. Runtime error/fatal0 wpisów/15min, drains0.
C4c paid-ticket UI nie było wywoływane na produkcji bez płatności; jego lokalne
fixture pozostają odrębnym dowodem. Konto i rzeczywisty Stripe E2E nadal odłożone.
Dowody: docs/qa-evidence/demo-ticket-production-2026-11-30/README.md.
Log: .ai/runs/2026-11-30-c4c-production.md.
