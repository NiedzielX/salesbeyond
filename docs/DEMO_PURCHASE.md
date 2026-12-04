# Zakup demo i późniejsze płatności klubowe

Decyzja właściciela02.12.2026: operator na końcu. Obecny MVP pokazuje pełną demonstrację zakupu bez kontaStripe.

1. Kibic dodaje miejsca do jednego koszyka; działający serwer blokuje je w tle.
2. „Potwierdź zakup demo” utrwala lokalny snapshot cen i typów z aktywnego koszyka. Powstaje dokument `mode: simulation`, nigdy finansowy order paid.
3. Potwierdzenie udostępnia podgląd, pobranieSVG i druk/zapisPDF. Zawsze jawnie DEMO i bez prawa wstępu.
4. Testowa blokada jest zwalniana; miejsca nie stają się sprzedane. Jeśli zwolnienie nie zostanie potwierdzone, dokument pozostaje, a użytkownik może ponowić dokładną operację.
5. Biblioteka „Moje bilety demo” zachowuje do20 ostatnich potwierdzeń danego wydarzenia po reload. Stary pojedynczy dokument jest odczytywany bez utraty. Odmowa zapisu daje komunikat i pobranie w bieżącym wydarzeniu do zmiany wydarzenia/reload.

Biblioteka opublikowana03.12 w27742fd razem z panelem klubu; realny zakup i odtworzenie starszego dokumentu przeszły na desktop/mobile. [Dowody produkcji](qa-evidence/club-workspace-production-2026-12-03/README.md).

## Granice modułów

`simulatedPurchase` waliduje i utrwala demo. Wspólny formatter dokumentu obsługuje wygląd biletu, ale istniejąca ścieżka finansowa zachowuje osobną weryfikację opłaconego zamówienia. Interfejs symulacji nie wywołuje `checkout.start`, operatora ani webhooka i nie zapisuje sold/paid w bazie.

Nie dodajemy teraz uniwersalnego frameworka operatorów. Przy integracji konkretnego klubu zachowamy granicę pomiędzy koszykiem/rezerwacją, dostawcą płatności i wydaniem zweryfikowanego biletu. Dobór operatora, model sprzedawcy, zwroty, dane kupującego oraz potwierdzanie płatności wymagają wtedy konkretnego kontraktu danego klubu.

Dotychczasowe C4b/Stripe pozostaje nieaktywne. C4d finansowej historii jest przygotowane w kodzie i ma osobną niezaaplikowaną migrację; jego UI jest dostępne wyłącznie w trybie sandbox. Przed aktywacją prawdziwego checkoutu trzeba oddzielnie odebrać migrację historii, konfigurację operatora i cały sandboxE2E. Nowa symulacja nie zależy od tej migracji ani historiiAPI.

[Specyfikacja](../.ai/specs/implemented/2026-12-02-simulated-purchase.md) · [Dowody](qa-evidence/simulated-purchase-2026-12-02/README.md).

[Biblioteka — specyfikacja](../.ai/specs/implemented/2026-12-03-demo-ticket-library.md) · [Dowody](qa-evidence/demo-ticket-library-2026-12-03/README.md).
