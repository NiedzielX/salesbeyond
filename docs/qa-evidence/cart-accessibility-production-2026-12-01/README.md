# Koszyk i strefy dostępne — produkcja 2026-12-01

URL: https://salesbeyond.vercel.app · source `dffb1942c21b556a3dcf1b88dc386fe1707e1617`.
Deployment `dpl_94MHZEosu1Tu8Mg1ATXRxp15AKd5`, READY, build36.782s.
Alias potwierdzony osobnym odczytem. Pakiet144 committed publicznych plików,
745243B; `source-manifest.json`, bez plików env/sekretów.

Właściciel odpowiedział „Działaj dalej” na konkretne pytanie o publikację tego
commitu i obie migracje. Nie zmieniano kont, sekretów ani konfiguracji Stripe.

## Baza i bezpieczeństwo

W Supabase `pnexqoyhazwlobzgdmzt` zastosowano:

| Źródło zatwierdzone | Wersja historii usługi |
|---|---|
| `20261130162914_atomic_cart_sync.sql` | `20261201093630` salesbeyond_atomic_cart_sync |
| `20261130203231_accessible_terraces.sql` | `20261201093638` salesbeyond_accessible_terraces |

Oba eventy wersja5,38078 miejsc/event i4zatoki/event. Nowe pary I-3/III-3,
rząd23,miejsca35–38 zweryfikowane odczytem. Nowa tabela cart_mutations ma RLS;
anon/authenticated bez dostępu do tabeli i EXECUTE RPC, service_role może
wykonać sb_sync_cart. Checkoutbegin zawiera minimum guard. Advisors security
po migracji: tylko INFO RLSenabled/no policies, celowe deny-all. Nie zmieniono
innych tabel współdzielonego projektu. Szczegóły w `deployment-proof.json`.

## Rzeczywisty koszyk — bez atrap API

`verify-cart.mjs`, `cart-results.json` i trzy `*-basket.png`:

- Desktop1440 PL/enea-demo: pierwszy add sam tworzy hold; drugi add i taryfa
  tworzą nowe snapshoty bez przedłużania deadline; reload, remove i clear pass.
- Mobile390×844 EN/enea-demo-alt: nowa zatoka III-3-23-35 i opiekun36,
  reload/ceny. Polityka optional pozwala po usunięciu zatoki pozostawić opiekuna;
  UI wyjaśnia minimum2. Następnie clear. To celowa konfiguracja eventB.
- Mobile390×844 EN/enea-demo: ta sama para, polityka requires_pair;
  usunięcie zatoki usuwa parę jednym żądaniem i zwalnia hold.
- Brak osobnego panelu technicznej rezerwacji, overflow i błędów przeglądarki.
  Wszystkie własne sesje posprzątane, brak aktywnego ownhold po testach.

Wstępny skrypt błędnie wymagał kind=seat w inventory, gdzie zwykły fotel może
nie mieć pola kind; poprawiono sam test. Osobna próba mylnie wymagała usunięcia
opiekuna dla eventB optional; po odczycie polityki poprawiono oczekiwanie i
zbadano oba warianty. To błędy założeń QA; kod produkcyjny bez zmian.
Cloud Chromium wymaga ignoreHTTPSErrors dla lokalnego truststore proxy;
curl sprawdził HTTPS dokładnego publicznego hosta bez pomijania TLS (200).
Nie pomijano uwierzytelnienia Vercel ani aplikacji.

## Widoki

Niezależny odbiór `verify-terraces.mjs` i `terrace-results.json`: PASS.
Desktop I-3 i mobile III-3 rząd23: oba bay35/37 klik/tap; Enter/Space exactID.
Docelowe cele44px, nie pokrywają się. Tłum on/off zachowuje miejsce; platformy
osadzone przy dojściach, POV bez zasłonięcia środka boiska. Native2D przy
wyłączonym WebGL pokazuje nowe symbole, bez map-loading. Wszystkie trzy
scenariusze: errors[], failures[], blockedApiCalls[], overflowfalse.
API GET są rzeczywiste; guard przerwałby mutację, żadnej nie zarejestrowano.
Root obejrzał sześć PNG niezależnie od autora testu.

Początkowy pomiar podczas lotu kamery dawał subpikselowe43.99994px lub
pośrednie nakładanie; końcowy pomiar po zakończeniu przejścia ma44px i4pxgap.
Ustabilizowano moment pomiaru harnessu, bez zmian kodu/limitu kamery.

Vercel runtime error/fatal:0 wpisów dla tego deploymentu w oknie15min po
teście. To odczyt dostępnych logów, nie deklaracja stałego monitoringu.
Pozostałe źródłowe i lokalne PG/browser dowody: [odbiór lokalny](../cart-accessibility-2026-12-01/README.md).

## Granice

Checkout nadal unavailable; rzeczywisty Stripe E2E i konto operatora są odłożone.
Brak nowych sekretów lub płatności. Model i pozycje stref są demonstracyjne,
nie oficjalnym planem pomiarowym Enei. `review_required` zachowawczo blokuje
edytowanie do rozstrzygnięcia przez usługę.

Skrypt koszyka wykonuje rzeczywiste czasowe rezerwacje i sprząta wyłącznie
własną sesję. Nie ma fixture API; WebGL wyłączono tylko w cartQA, oddzielny
odbiór widoków używa SwiftShader, bez claimu fizycznej wydajności GPU.
