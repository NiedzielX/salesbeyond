---
started: 2026-11-26
ended:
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

## Weryfikacja

- Testy route/fanSession: 19 pass.
- Pierwsza integracja: lint/typecheck/build pass, 236 testów + 1 API pass.
- Browser 1440×900 i 390×844: PL→EN→PL→EN zachowuje II-2-1-2 i koszyk pary;
  URL zachowuje lang/club, html.lang zgodny, brak pageerror i overflow.
  Obejrzano zrzuty /tmp/b5b-ui-1440.png oraz /tmp/b5b-ui-390.png.

## Wynik

Integracja trwa; pozostałe komponenty B5b wymagają migracji tekstów.
