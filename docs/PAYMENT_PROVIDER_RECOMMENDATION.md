# Operator płatności — rekomendacja dla SalesBeyond

Stan: 2026-11-29. Właściciel nie ma operatora i zlecił rekomendację.
To propozycja, nie wybór operatora, zgoda handlowa, instalacja ani uruchomienie.

## Rekomendacja

**Stripe Checkout w sandboxie** jako pierwszy adapter płatności do własnych
zamówień/rezerwacji SalesBeyond. Wniosek techniczny: gotowa strona płatności
ogranicza pracę przy formularzu i ułatwia szybki test całej ścieżki. Pozostawiamy
własny model wydarzeń/miejsc/holdów; nie przenosimy inventory do katalogu sklepu.

[Stripe Checkout](https://docs.stripe.com/payments/checkout) ma gotowy wariant
hostowany i obsługę PL/EN. [BLIK](https://docs.stripe.com/payments/blik) obsługuje
PLN i konta firmowe w Polsce oraz Checkout. Dostępność metody na konkretnym
koncie podlega aktywacji/uprawnieniom; nie jest gwarantowana samą integracją.
[Sandbox](https://docs.stripe.com/testing) pozwala testować bez przenoszenia pieniędzy.
Nie oceniono indywidualnych ofert prowizji, ticketing underwriting ani warunków
klubu; rekomendacja dotyczy szybkości integracji MVP, nie najniższego kosztu.

| Operator | Zweryfikowane możliwości | Wniosek dla MVP |
|---|---|---|
| Stripe | Hostowany Checkout, BLIK PLN, sandbox, webhooki | Pierwszy rekomendowany adapter do sprawdzenia w rzeczywistym sandboxie |
| PayU | Sandbox, redirect BLIK, statusy/zwroty przez notifications | Alternatywa dla klubu korzystającego z PayU lub po uzgodnieniu lepszych warunków |
| Przelewy24 | REST/sandbox, rejestracja i dodatkowe verify transakcji; BLIK | Alternatywa przy istniejącej umowie klubu; inny cykl potwierdzenia niż Stripe |

Źródła alternatyw: [PayU sandbox](https://developers.payu.com/europe/docs/testing/sandbox/),
[PayU BLIK](https://developers.payu.com/europe/docs/payment-solutions/blik/),
[PayU lifecycle](https://developers.payu.com/europe/docs/payment-flows/lifecycle/),
[Przelewy24 REST](https://developers.przelewy24.pl/).

## Ważne dopasowanie do miejsc numerowanych

[expires_at Checkout Session](https://docs.stripe.com/api/checkout/sessions/create)
może wynosić od30min do24h od utworzenia. Nie podłączać go wprost do obecnego
10-minutowego holda. C4b musi jawnie uzgodnić odrębną, transakcyjnie wspartą
rezerwację na płatność i jej deadline. Najprostsza opcja sandbox: około 30 minut na order (propozycja 31 minut z buforem transportu),
przy zachowaniu10min na zwykły wybór miejsca; to propozycja wymagająca akceptacji.

Alternatywa dla krótszej rezerwacji: [jawne expire sesji](https://docs.stripe.com/api/checkout/sessions/expire)
i uzgodnienie z konkurującą płatnością. API może wygasić wyłącznie sesjęopen;
nie wolno założyć, że każda próba anulowania zatrzyma już zakończoną płatność.
Późny paid trafia do review/refund workflow, nigdy do ponownej sprzedaży fotela.
C4a używa oryginalnego expiry holda jako czystego modelu; nie przedłuża rezerwacji.

Potwierdzenie zakupu musi pochodzić ze zweryfikowanego zdarzenia serwerowego
oraz zgodności order/kwoty/waluty. Powrót na success_url nie wystarcza.
[Stripe fulfillment](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page).
Na pierwszy sandbox rekomendowane karty i BLIK; pozostałe metody po osobnym
sprawdzeniu ich czasu potwierdzenia i zgodności z polityką rezerwacji.

## Kolejność po C4a

1. Wybór operatora oraz modelu sprzedawcy: jeden klub/sprzedawca w pierwszym sandboxie.
2. Konkretna specyfikacja C4b: atomowe hold→order, API/UI checkoutu, inbox webhooków,
   kwota/waluta/reference, wygaszanie i recovery, sandbox E2E i cleanup.
3. Zatwierdzenie specyfikacji oraz osobno potrzebnej migracji/sekretów; konto testowe
   zakłada właściciel. Nie przekazuje kluczy przez czat.
4. Integracja rzeczywistego sandboxu, potem osobny etap biletów QR/email.
5. Produkcyjne płatności dopiero po osobnej zgodzie i aktywacji sprzedawcy.

## Granice researchu

Oficjalne dokumentacje odczytane29.11. Read-only Vercel CLI categories discovery
nie zadziałało w tej instancji (brak zalogowanego CLI; aktualna wersja żąda loginu),
więc porównanie oparto o powyższe źródła operatorów, nie dostępność Marketplace.
Nie logowano, nie instalowano integracji ani SDK, nie zmieniano ustawień.
