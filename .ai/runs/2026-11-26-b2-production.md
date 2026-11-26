---
started: 2026-11-26
ended: 2026-11-26
agent: root
spec: .ai/specs/2026-11-26-accessible-seating-and-event-config.md
outcome: partial
---

# B2 — publikacja produkcyjna

Właściciel zatwierdził migrację i deploy B2 oraz specyfikację B5b.
Preflight: oba eventy version 2, B2 nieobecne, sześć tabel sb_hold ma RLS.
Cel: Supabase pnexqoyhazwlobzgdmzt / sb_hold oraz Vercel salesbeyond,
team_RTHb1yoVogqAYgKjhfoVtBj3. Rollback aplikacji: poprzednia produkcja
dpl_5XwC5qZpyLB5qQDoDFT2dhSjVngz. Addytywną migrację zachować przy rollbacku UI.

## Weryfikacja

- Migracja `accessible_seating_and_event_config`: success. Oba eventy version 3,
  16 rekordów dostępnych łącznie. RLS pozostaje aktywne we wszystkich tabelach
  sb_hold; anon nie ma execute inventory, service_role ma.
- Produkcyjny RPC: odrzucenie opiekuna bez zatoki, quote pary, create i release
  pass w transakcji rollback. Pierwszy probe źle odczytał token z odpowiedzi;
  poprawiono ścieżkę `{quote,quoteToken}` i ponowiono. Nie zmieniano produktu.
- Vercel production READY: `dpl_3akfbkDRBAoN1jCMEc9gWWcBRyZB`, source
  `e14d1d773de6f1f612672a0d7ddb9b822be63329`, alias salesbeyond.vercel.app.
- HTTP inventory II-2: version 3, polityka requires_pair, cztery poprawne
  rekordy dostępne i cena 8500 minor units. HTML zwraca nowy JS/CSS.
- Security advisors: wyłącznie INFO rls_enabled_no_policy (zamierzone deny-all).
- Runtime Vercel error/fatal dla wdrożenia: brak wpisów w oknie 15 minut.
- Lokalny pełny zestaw po formatterze B5b: lint/typecheck/build pass,
  229 testów źródłowych + 1 wyemitowanego API pass.
- Browser 1440×900 i 390×844: pair/quote 170 PLN/hold/reload/release pass,
  cztery dostępne nazwy w II-2, zero pageerror, scrollWidth=clientWidth.
  Obejrzano /tmp/b2-production-1440.png i /tmp/b2-production-390.png.
- Pierwszy przebieg z WebGL przekroczył czas po kliknięciu sektora; ponowny
  przebieg świadomie testował fallback 2D. Picking platformy WebGL nadal otwarty.
  Publikacja zakończona; outcome partial oznacza wyłącznie tę lukę odbioru.
