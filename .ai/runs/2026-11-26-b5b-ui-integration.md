---
started: 2026-11-26
ended: 2026-11-26
agent: root
spec: .ai/specs/2026-11-26-club-presentation-and-localization.md
outcome: partial
---

# B5b — integracja UI

## Zadanie

Podłączyć lokalizację i prezentację bez remountu eventu i utraty holda.
Root: routing/linki i shell UI. Luna: typowany katalog/provider oraz filtry/share
w osobnym worktree. Ograniczony podział zmniejsza narzut kontekstu.

## Przebieg

- Test-first routing: nowy test padał przy utracie lang/club; po zmianie pass.
- Deep link zachowuje tylko allowlistę; event history i przekierowanie własnego
  holda zachowują jawne parametry prezentacji. Stare linki pozostają zgodne.
- Review React według react-best-practices: provider nie może kluczować/remontować
  doświadczenia przy zmianie locale; katalog/formattery pozostają czyste.
- Zintegrowano `b82baec` (provider/filtry/share), `ab16490` (shell/routing)
  i `d0d5d3c` (koszyk/grupy). GroupFinder przechowuje klucz komunikatu zamiast
  gotowego tekstu; kwoty używają event.currency. Obce etykiety typów biletów
  zachowują backendową treść.
- Tokeny profilu sterują podstawowymi przyciskami i focusem; mapy/scena jeszcze
  wymagają podłączenia profilu.

## Weryfikacja

- Testy route/fanSession: 19 pass.
- Pierwsza integracja: lint/typecheck/build pass, 236 testów + 1 API pass.
- Po koszyku/grupach: lint/typecheck/build pass, 237 testów + 1 API pass.
- Browser 1440×900 i 390×844: PL→EN→PL→EN zachowuje II-2-1-2 i koszyk pary;
  URL zachowuje lang/club, html.lang zgodny, brak pageerror i overflow.
  Obejrzano zrzuty /tmp/b5b-ui-1440.png oraz /tmp/b5b-ui-390.png.
- Końcowy browser obu rozmiarów: zmiana eventu i Back zachowują lang/club;
  gotowa propozycja grupy zmienia komunikat PL/EN bez ponownego wyszukiwania.
  Obejrzano także mobilny nagłówek /tmp/b5b-header-390.png.
- Test history wymagał oczekiwania na zakończenie odtwarzania eventu; klik
  sektora po Back musiał sprawdzać docelowy DOM zamiast czekać na nieistniejącą
  nawigację dokumentu (`noWaitAfter` w harnessie). Kod produktu bez obejścia.

## Wynik

Przyrost gotowy lokalnie. B5b pozostaje partial: panel miejsca, event/crowd,
hold UI, scena/mapa, pełne tokeny i odbiór przełączenia z aktywnym holdem
wymagają kontynuacji. Nie opublikowano częściowego B5b.
