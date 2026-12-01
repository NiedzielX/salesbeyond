---
started: 2026-11-30
ended: 2026-12-01
agent: root
spec: .ai/specs/2026-11-30-cart-and-accessible-terraces-ux.md
outcome: partial
---

## Zadanie
Bezpośrednia korekta właściciela: automatyczny hold w koszyku i prawdziwie
osadzone strefy dostępne. Przerwano rozszerzanie pobocznego odbioru B1.

## Przebieg
Źródłoec534ab (runtime d2f9292),330+1/fullgates zielone w C4c. B1 nowe dowody
zachowane na osobnych branchach5dd2931 i9ad970b, bez runtimezmian. Oficjalne
źródło Lecha mówi o strefach I/III, obecny model ma II/III wysunięte do przodu.
Zapisano nowy zatwierdzony bezpośrednim poleceniem zakres i osobne worktree.

## Weryfikacja
Baseline rzeczywistego PostgreSQL: pełne historyczne migrations/legacy/RLS/races,
checkoutpay/cancel/compensation i WebAPI→PG przeszły na natywnym PostgreSQL17.11
(PGDG Debian13, prywatny unixsocket, bez TCP/chmury). Log
/tmp/20261130-native-pg-baseline.log. Nie jest to dowód nowych cart/geometry SQL.
Root dodał jawny transportnative w cdeb9e6; Docker domyślny zachowany z pullnever.

Nieudana próba starego DockerVFS wyczerpała dysk przed startemSQL. Bezpośrednie
usunięcie konkretnego katalogu zostało odrzucone przez auto-review z powodu
niedostatecznych dowodów braku referencji. Nie wykonano tej operacji ani obejścia.
Bezpieczna alternatywa: zweryfikowano0kontenerów i dokładny publiczny cachedimage,
usunięto wyłącznie nieużywany własny testimage przez DockerAPI, odzyskując1.8GB.
Następnie użyto prywatnie wypakowanych oficjalnych PGDG17.11 pakietów, bez instalacji
systemowej. Sprzątnięto też własną nieaktywną kopię zależności process-worktree
(zastąpiono symlinkiem, kod nietknięty) i tymczasową binarkę CLI.
CLI3.0.0 zweryfikowano SHA256 z wydaniaGitHub, generuje nazwy migracji, używa
SUPABASE_HOME w /tmp bez ruszania HOME. Cart20261130162914 i terraces20261130203231.

Integracja: 60255a7 backend, 8c8b01c frontend, a6fd053/164c874 geometria,
bf8dcc6 klucze odrzuconych żądań i mieszane wyścigi; 82be7bc komunikat
checkoutu, dodatkowy browser test i rzeczywista migracja stref w runnerze.

Końcowe `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`:
PASS, 348 źródłowych +1 skompilowanego API. Build27.31s; ostrzeżenie rozmiaru
chunków Vite pozostaje. Bez zmian zależności. Logi zachowane w katalogu dowodów.

`SALESBEYOND_PG_NATIVE_BIN=/tmp/salesbeyond-pg-native17/root/usr/lib/postgresql/17/bin
python scripts/test-holds-postgres.py`: PASS. Pełny katalog obu eventów,
legacy/RLS/grants, checkout/providerfixtures i API→PG, cart snapshoty i idempotencja,
sześć kierunków cart↔release/checkoutbegin/legacycreate oraz suma nakładających
się miejsc. Cart poniżejminimum dozwolony, checkout odmawia przed order/provider.
Celowy cart_backend_failure jest fixture utraty odpowiedzi, nie błędem usługi.
Nowy test migracji stref odmówił zmian aktywnych/sold, zachował ID/ceny/liczbę,
podniósł wersje raz, potwierdził nowe typy/pary i idempotentny rerun z aktywną parą.
Pierwsza próba dodatkowego testu miała błędny krótki request_hash w fixture;
naprawiono fixture, ponowiono cały runner i uzyskano PASS. Bez cloudDDL.

Root browser `verify-cart.mjs`: PASS desktop1440 PL/mobile390 EN. Jeden add od razu
potwierdza koszyk i zegar. Desktop: drugi add, zmiana typu/ceny, reload, remove,
409 zachowujący koszyk, utrata transportu przed commit/old current, reload z fence,
identyczny retry i clear. Mobile: noweIII3 bay+companion, usunięcie bay usuwa parę
jednym POST. Brak osobnego panelu hold, overflow i nieoczekiwanych błędów.
To rzeczywisty React/Chromium z APIfixture, nie produkcyjny endpoint.

Review finalnego UI znalazł mylący pusty koszyk po przeniesieniu holda do order.
Root zapisał reprodukcję (timeout oczekiwanego właściwego tekstu), poprawił PL/EN.
Follow-up review wykrył, że sam checkoutLocked obejmuje loading; dodano znanyorder
jako drugi warunek. Browser opóźnia status, potwierdza brak wymyślonego order,
a po przywróceniu pending_payment właściwy komunikat. Oba viewporty PASS,
root obejrzał wszystkie cztery koszykowe PNG. Niezależny finalny review bez blokera.

GeometryQA Luna: pierwsze runy potwierdziły klik/tap/Enter/Space i44px na I/III,
root obejrzał pięć platform/POV PNG z tłumem i bez. Wykryto błędny selektor
fallback, a wyłączenie tylko WebGL2 pozostawia native map WebGL1; fixture
wymaga wyłączenia obu kontekstów. Jeden przebieg przerwał HMR podczas rootowego
follow-upu UI; runtime zamrożono przed końcowym przebiegiem. To ograniczenia
QAfixture, nie dowód usterki runtime. Końcowy komplet PASS: trzy scenariusze desktop/mobile/native2D noWebGL,
failures[], blockedApiCalls[], errors[]; brak poziomego overflow.
Root obejrzał plan z załadowanymi symbolami ♿/opiekuna oraz wcześniejsze
platformy/POV obu trybun. Wyniki i sześć PNG zachowane obok skryptu.
Nowy plan2D nie jest SVGfallbackiem; działa renderer natywny.
Porzucone błędne próby selektora nie są przedstawiane jako wyniki pass.

[Dowody](../../docs/qa-evidence/cart-accessibility-2026-12-01/README.md).
Recenzje obejmowały kontrakt SQL/minimum/lockorder, sessionStorage failclosed,
integrację hooków i przekazanie do checkoutu. Root sprawdził diff i uruchomił
bramki niezależnie od deklaracji autorów.

## Wynik
Lokalny kandydat odebrany; outcome partial dotyczy oczekiwania na osobną zgodę
na cloudDDL i publikację. Nowy kod nie jest jeszcze na salesbeyond.vercel.app.
Dokładny rollout i obie migracje opisane w katalogu dowodów. Płatności/sekrety
bez zmian, Stripe nadal odłożony. Nie scalono PR ani nie zmieniono aplikacji wine.

## Lekcje
Korekta właściciela zapisana od razu i zindeksowana:
[2026-11-30-cart-is-the-reservation-ui.md](../lessons/2026-11-30-cart-is-the-reservation-ui.md).
Koszyk jest interfejsem rezerwacji; platformy wynikają z udokumentowanych stref
i dojścia, nie z przedłużenia pierwszego rzędu ku murawie.

Dodatkowa zweryfikowana lekcja QA:
[rozpoznawaj rzeczywisty renderer planu](../lessons/2026-12-01-detect-the-observed-map-fallback.md).
Samodzielny native2D probe po wyłączeniu webgl/webgl2: canvas widoczny,
map-loading0, seatIII-3-23-35, overflowfalse i errors[]. Root obejrzał plan.
