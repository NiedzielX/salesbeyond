# C4b — lokalny checkout, 2026-11-30

Browser Chromium: 1440×900 PL i390×844 EN, fallback2D, mocki własnegoAPI
oraz jawnie oznaczona strona-fixture hostowanego checkoutu. To NIE jest dowód
rzeczywistego Stripe sandbox ani płatności. Konto zostało odłożone przez właściciela.

Sprawdzono: start z typowanego holda, utracona odpowiedź i ten sam klucz
przy ponowieniu, jawny link, powrót bezlang/club, przywrócenie EN/profilu,
querysuccess bez wpływu na statuspaid, pending/reload i potwierdzenie tylko
po odpowiedzi API. Ceny A120PLN/B141PLN zgodne z typami; po paid usunięte
wyłącznie zakupioneID, receipt widoczny, zegar zakończony. Brak błędów,
poziomegooverflow i zbędnych quote/create/release starego holda.
Root obejrzał cztery załączonePNG. Mobile używa tap, desktopclick/keyboard focus.
Nie weryfikowano fizycznego telefonu ani nowego WebGL flow w tym przyroście.

Ponowienie: build + preview4190, następnie
PLAYWRIGHT_MODULE=/opt/codex/cua_node/lib/node_modules/playwright/index.mjs
node --experimental-strip-types docs/qa-evidence/checkout-local-2026-11-30/verify.mjs
Skrypt odmawia zdalnej bazy URL; wszystkie API i hostedpayment są fixture.

Osobne dowody backendu/SQL i finalne bramki są w logu integracjiC4b;
browserowy mocked paid nie zastępuje tych testów ani odbioru Stripe.

## Rzeczywiste PostgreSQL i połączone API

python3 scripts/test-holds-postgres.py uruchamia wyłącznie oznaczony, odizolowany
kontener z przypiętym cached PostgreSQL17.6, bez hostportów i bez cloudDSN.
Po pełnym katalogu/migracjach sprawdza identyczne stare fixture przed checkoutem
oraz po nim, legacy races, nowe transakcje i uprawnienia. Na końcu uruchamia
scripts/test-checkout-api-postgres.mjs: rzeczywiste Web Request handlers,
RPC wykonywane w tym PostgreSQL i podpisany webhook; tylko transport Stripe
jest atrapą. Prawdziwy quote/hold→order→attach→get/replay→staryrelease→paid,
obcy właściciel404, zły podpis400, duplikat ma jeden skutek i dwa miejsca sold.

Finalny wynik:318+1, lint/types/build pass. Nowa kolejność zamyka wykryty deadlock;
SQLagent odtworzył red na starej funkcji i green na poprawce. Przerwana kompensacja
zostaje review, failed dopiero po potwierdzeniu expiry/unpaid i bez paid evidence.
Powyższe nie zastępuje rzeczywistego Stripe sandbox E2E. Kontenery testowe usunięte.
