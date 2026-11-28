---
started: 2026-11-28
ended: 2026-11-28
agent: root
spec: .ai/specs/implemented/2026-11-26-accessible-platform-layout.md
outcome: success
---

## Zadanie

Właściciel jawnie zatwierdził publikację aktualnego pakietu i migrację ośmiu
rekordów. Cel: salesbeyond / team_RTHb1yoVogqAYgKjhfoVtBj3, Supabase
pnexqoyhazwlobzgdmzt, wyłącznie sb_hold. Poprzednia produkcja:
dpl_3akfbkDRBAoN1jCMEc9gWWcBRyZB. Kod na starcie 367119b, czyste drzewo.

## Przebieg

- Preflight potwierdził oba eventy i osiem pozycji II-2/1/1–4, stare run_id r786,
  zachowane rodzaje/pary i ceny 8500/10200. Projekt i poprzedni alias zgodne.
- Packaging wymaga dołączenia nowych build/*.ts używanych przez vite.config.ts;
  dotychczasowy allowlist pominąłby runtime presentation plugin. Drobna korekta
  narzędzia wydania przed przygotowaniem źródeł; nie zmiana funkcji aplikacji.

## Weryfikacja

- Migracja success; wpis20261128131420, eightSeats8, oba eventy version4,
  ceny8500/10200, RLS=true. Advisor wyłącznie INFO deny-all/no-policy.
- Packaging110 plików dokładnie zgodnych z2533501; manifest bez prywatnych
  plików. Niezależny review Luny bez uwag. Początkowy request schematu bez
  plików odrzucony400; następny request z kompletnym źródłem poprawny.
- Vercel dpl_2TYLXvoqUYF49TU1LUKzUQPCEu5r READY. Alias publiczny wskazuje
  ten deployment; HTTP assets/API200, inventoryv4 i requires_pair.
- Publiczny browser WebGL desktop/mobile4/4 pass; rzeczywisty flow pary,
  quote/create/reload/release i locale/profil oba rozmiary pass.
  Zero aktywnych holdów demo po cleanup. Root obejrzał produkcyjne obrazy.
- Runtime log scan error/fatal: brak wpisów. Trwały dowód
  docs/qa-evidence/production-platforms-2026-11-28/README.md i JSON/PNG.
- Harness najpierw odrzucony przez lokalny Chromium CA; użyto istniejącego
  testowego ignoreHTTPSErrors. Flow czeka na inventory przed akcją.
  Transport Node request cleanup nie używał sieci przeglądarki; zastąpiono go
  browser fetch w tej samej sesji, potem pełny przebieg pass. Brak zmian
  produktu dla tych ograniczeń harnessu. Nagłówków/cookies nie utrwalamy.

## Wynik

Zatwierdzony pakiet działa na produkcji wraz z migracją. Dodatkowy test ikony
WebGL potwierdził desktop II-2/1/1, ale na mobile III-2 symbol nie wybrał
zatoki. To osobny follow-up istniejącej obsługi touch, nie błąd hold API.

## Lekcje

Packaging musi zawierać jawne pliki build-time importowane przez konfigurację,
nie tylko src/api/public. Testy browser powinny sprzątać testowy hold przez
ten sam transport/sesję, którym utworzyły operację.
