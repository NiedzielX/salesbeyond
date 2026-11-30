# C4c — dokument demonstracyjny po płatności testowej

Panel przy własnym zamówieniu `paid` udostępnia podgląd dokumentu, pobranie SVG
i druk przeglądarkowy (w tym zapis PDF, jeśli przeglądarka go obsługuje).
Każdy dokument zawiera oznaczenie DEMO i nie uprawnia do wejścia na stadion.
Nie zawiera QR, walidacji wejścia ani funkcji wysyłki e-mail.

## Źródło i granice zaufania

Widoczny przycisk wynika ze stanu checkoutu, ale nie jest dowodem uprawnienia.
Każde otwarcie, pobranie i druk wykonuje nowe `get` istniejącego API checkoutu,
z cookie sesji HttpOnly, `cache: no-store` i kontrolą właściciela na serwerze.
Tylko odpowiedź dla tego samego order/eventu i ze statusem `paid` daje dokument.
Powrót `success`, lokalny storage i dane wywołującego nie potwierdzają płatności.
Pure helper `createDemoTicket` sprawdza/formatuje payload, nie autoryzuje sesji.

Kwota i typy pochodzą ze snapshotu zamówienia w groszach; nie przelicza się cen
katalogu. Opis wydarzenia bierze się z właściwego z dwóch istniejących eventów
fikcyjnych; nie dodaje się niepotwierdzonej konkretnej daty ani adresu stadionu.
Dokument nie zawiera order/hold/provider IDs, cookie, danych klienta ani payloadu
płatności. SVG ma tylko tekst/wektory, bez skryptów i zewnętrznych zasobów.

Nowa operacja usuwa poprzedni dokument do czasu ponownego sprawdzenia. Błąd,
nie-paid lub utrata dostępu pozostawia komunikat i ponowienie. Zamknięcie,
zmiana wydarzenia/zamówienia lub odmontowanie anuluje oczekujący odczyt.
Druk działa na świeżo wyrenderowanym dokumencie, nie na całej stronie stadionu.

## Weryfikacja i aktywacja

Checkout na produkcji pozostaje wyłączony. Nie ma przełącznika pozwalającego
klientowi utworzyć paid order. Testy UI używają wyłącznie przechwyceń API w lokalnej
przeglądarce; nie są dowodem rzeczywistej płatności Stripe.
Aktywacja operatora i prawdziwy sandbox E2E pozostają osobnym odbiorem C4b:
[CHECKOUT_SANDBOX_SETUP.md](CHECKOUT_SANDBOX_SETUP.md).

Realne bilety, QR z weryfikacją, klucze/podpisy, skanowanie i e-mail wymagają
kolejnego projektu i zatwierdzonego zakresu.
