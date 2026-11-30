---
started: 2026-11-30
agent: Codex
ended: 2026-11-30
outcome: success
spec: .ai/specs/2026-11-30-cart-and-accessible-terraces-ux.md
---

## Zadanie

Atomowe zastępowanie rezerwacji zapisem koszyka, odzyskiwanie wyniku i kontrola minimum przed checkoutem.

## Przebieg

Zachowano bramkę sesji i limitera rezerwacji oraz porządek blokad zdarzenie → sesja → hold → miejsca. Aktualne zamówienie sprawdzane jest pod tą samą blokadą sesji przed zmianą koszyka.

Klucz idempotencji wiąże znormalizowane żądanie z jego wynikiem. Ponowienie
udanej mutacji zwraca migawkę, jeśli nadal jest aktualna. Zamknięcie wydarzenia
lub zmiana katalogu nie blokuje zwolnienia własnego holda. Stan checkoutu
oczekujący na wyjaśnienie blokuje mutację do upływu terminu dostawcy lub
zwolnienia miejsc należących do zamówienia.

Niezależny przegląd wskazał, że odrzucone żądanie podczas checkoutu także
musi związać klucz z treścią. Zapisano tę odmowę w rejestrze mutacji bez
zastępowania wcześniejszego wyniku tego klucza. Identyczne ponowienie po
rozstrzygnięciu checkoutu zwraca zapisaną odmowę lub konflikt, zależnie od
aktualnego holda.

## Weryfikacja

- `npm run lint`, `npm run typecheck`, `npm run build` — OK. Build zgłosił
  dotychczasowe ostrzeżenie o wielkości chunków Vite.
- `npm test` — 335 testów i 1 test emitowanego API.
- `SALESBEYOND_PG_NATIVE_BIN=/tmp/salesbeyond-pg-native17/root/usr/lib/postgresql/17/bin python3 scripts/test-holds-postgres.py`
  — OK, lokalny PostgreSQL 17.11 przez prywatny socket. Zweryfikowano istniejące
  holdy i checkout, reguły/ACL koszyka, obie blokady współbieżności oraz utratę
  odpowiedzi po zatwierdzeniu SQL i odzyskanie migawki przez rzeczywisty Web API.
  Test Stripe używał lokalnej atrapy transportu.
- Powtórzenie pełnego pakietu po przeglądzie — OK. Sześć wyścigów koszyka
  z release, checkout begin i legacy create potwierdziło oczekiwanie na
  blokadę advisory i stan rezerwacji po obu możliwych kolejnościach.
  Sprawdzono też identyczne i zmienione ponowienia odrzuconych żądań po
  anulowaniu checkoutu i po upływie okna wyjaśnienia.

## Wynik

API, migracja i testy są gotowe do integracji. Prace backendowe wykonano
bez zmian w środowisku chmurowym. Weryfikacja po połączeniu z UI i zmianą
geometrii pozostaje w przebiegu integracyjnym.

## Lekcje

Obowiązujące zasady zapisano w lekcjach o koszyku i kolejności blokad checkoutu.
