# Cena wydarzenia naliczana raz — 2026-11-29

Lokalny production build, Chromium 1440×900 i390×844, deterministyczny mock API.
Regresja: cena event B78PLN była ponownie mnożona i dawała94PLN w koszyku.
Test źródłowy przed poprawką:9400 !=7800. Po poprawce pełne bramki pass,
266 testów źródłowych +1 test kompilowanego API.

Browser: `scripts/test-event-ticket-prices.mjs`, wymaga lokalnego preview4190
oraz PLAYWRIGHT_MODULE ustawionego na dostępny moduł. Oczekuje live ceny przed
dodaniem miejsca do pustego koszyka; sprawdza normalny/ulgowy/dziecko.
Desktop7800 i mobile7835 minor units; brak błędów i overflow.
Zrzuty obu koszyków obejrzane przez root. Test używa fallbacku2D; nie dowodzi WebGL.
Mock nie wykonuje rezerwacji ani płatności. Poprawka nie została opublikowana.
