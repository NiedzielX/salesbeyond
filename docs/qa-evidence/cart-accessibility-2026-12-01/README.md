# Koszyk i strefy dostępne — odbiór lokalny 2026-12-01

Kandydat na `feat/cart-accessibility-ux`, bazuje na produkcyjnym C4c.
Nie zastosowano tych migracji w chmurze i nie opublikowano nowego kodu.

## Dowody

| Obszar | Dowód i granice |
|---|---|
| Transakcje, RLS, uprawnienia, współbieżność | `postgres.log`: rzeczywisty izolowany PostgreSQL 17.11, pełny seed obu eventów. Testy cart/legacy/release/checkout, idempotencja, deadline, obca sesja i checkoutminimum. Bez Supabase. |
| API → baza | Ten sam log: rzeczywisty Web Request/Response i PostgreSQL; utracona odpowiedź, odczyt, dokładny retry, konflikt, clear. Stripe wyłącznie fixture. |
| Migracja stref | Ten sam log: odmowa przy aktywnym holdzie/sprzedaży, te same 38 078 ID i ceny/event, wersja +1, nowe pary I/III, bezpieczny ponowny przebieg. |
| Koszyk desktop/mobile | `verify-cart.mjs`, `cart-results.json`, `1440-basket.png`, `390-basket.png`: rzeczywista aplikacja w Chromium, lokalne odpowiedzi API fixture. Add od razu blokuje, typ/remove/clear, restore, konflikt, niepewność przed commit i retry po reload, atomowe usunięcie pary. |
| Checkout handoff | Ten sam skrypt i `*-checkout-basket.png`: potwierdzone zamówienie zamiast mylącej instrukcji pustego koszyka; loading nie wymyśla zamówienia. Brak płatności i zapisów checkoutu. |
| Platformy 3D i plan 2D | `verify-terraces.mjs`, `terrace-results.json`, `row-*`, `POV-*`, `plan-*`: lokalne read-only API fixture, Chromium/SwiftShader, klik/tap/Enter/Space, dwa niepokrywające się cele ≥44px, tłum on/off zachowuje ID. Brak claimu wydajności fizycznego GPU. |
| Bramki źródeł | `lint.log`, `typecheck.log`, `test.log`, `build.log`: 348 testów źródeł + 1 skompilowanego API. Ostrzeżenie rozmiaru chunków Vite pozostaje; build przechodzi. |

Root obejrzał zrzuty koszyka, platform i POV na obu viewportach. Rozmieszczenie
I/III i sąsiedni opiekun wynikają z [materiału klubu](https://bilety.lechpoznan.pl/CMS?page=bezbarier).
Współrzędne, podesty i numeracja są rekonstrukcją demo, nie oficjalnym pomiarem.

Celowy wpis `cart_backend_failure` w logu PostgreSQL dotyczy wstrzykniętej
utraty odpowiedzi. Browser `409` oraz `ERR_FAILED` w desktopowym `expectedConsole`
są oczekiwanymi fixture konfliktu i utraty transportu, nie niewyjaśnionymi błędami.
Pola boolean dotyczą scenariuszy danego viewportu; `false` przy scenariuszu
nieprzypisanym temu viewportowi nie oznacza nieudanego testu.

## Odtworzenie

Z istniejącymi zależnościami uruchom Vite na porcie 4198. Skrypty odmawiają
innego hosta niż localhost/127.0.0.1. Artefakty zapisują w `/tmp`.

```sh
PLAYWRIGHT_MODULE=/opt/codex/cua_node/lib/node_modules/playwright/index.mjs node docs/qa-evidence/cart-accessibility-2026-12-01/verify-cart.mjs
PLAYWRIGHT_MODULE=/opt/codex/cua_node/lib/node_modules/playwright/index.mjs node docs/qa-evidence/cart-accessibility-2026-12-01/verify-terraces.mjs
SALESBEYOND_PG_NATIVE_BIN=/path/to/postgresql17/bin python3 scripts/test-holds-postgres.py
npm run lint
npm run typecheck
npm test
npm run build
```

## Publikacja po osobnej zgodzie

1. Przygotować deployment z odebranego commitu; checkout nadal wyłączony.
2. W projekcie `pnexqoyhazwlobzgdmzt` zastosować kolejno
   `database/20261130162914_atomic_cart_sync.sql` i
   `database/20261130203231_accessible_terraces.sql`. Dotykają wyłącznie
   SalesBeyond (`sb_hold` i jego RPC w `public`). Nie modyfikować aplikacji wine.
3. Migracja odmawia zmiany zajętych docelowych foteli: przy odmowie przerwać,
   nie zwalniać cudzych holdów. Sprawdzić wersje, typy/pary, RLS i service-only RPC.
4. Opublikować przygotowany kod niezwłocznie po katalogu, ograniczając przejściową
   rozbieżność starego widoku z nowymi rodzajami miejsc. Sprawdzić alias produkcji.
5. Własną sesją sprawdzić add → edycja → reload → clear, ceny serwera,
   brak osobnego hold-panelu oraz 2D/3D nowych par na desktop i telefonie.
   Zwolnić własne testowe blokady. Nie włączać Stripe ani nowych sekretów.

`review_required` zachowawczo blokuje edycje do rozstrzygnięcia przez usługę;
sam lokalny zegar nie odblokowuje niepewnego zamówienia. Rzeczywisty Stripe E2E
pozostaje odłożony przez właściciela.
