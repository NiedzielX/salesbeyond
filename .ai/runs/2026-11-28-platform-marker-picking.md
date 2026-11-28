---
started: 2026-11-28
ended: 2026-11-28
agent: root
spec: .ai/specs/implemented/2026-11-26-accessible-platform-layout.md
outcome: success
---

## Zadanie

Kontynuacja zatwierdzonego wydania i AC3 platform: po publikacji przeprowadzić
rzeczywisty picking oznaczonej zatoki w WebGL. Reprodukcja publiczna: klik środka
ikony II-2 na desktopie wybiera1/1; klik III-2 na390px pozostawia seat=null.
Wynik /tmp/production-icon-picking.json. Icon ma pointerEvents:none i offset
±12px; raycast trafia w mały obszar innej geometrii. Dotyk widocznej ikony
powinien bezpośrednio wybierać jej własne kanoniczne miejsce.

## Przebieg

Minimalny bugfix interakcji istniejącej platformy: natywny button z nazwą
PL/EN i kanonicznym ID, ten sam onSeat i inventory overlay. Bez nowej
geometrii, pozycji, bazy lub zależności. Ukryć symbole podczas POV, gdzie
wybór miejsc jest wyłączony. Publikacja jako poprawka odbioru tego wydania.

## Weryfikacja

- Browser red przed zmianą: brak button.platform-symbol; pierwszy odczyt
  produkcyjny pokazał brak wyboru III-2 na390px. /tmp/platform-picker-before.log.
- Lint/typecheck/build pass, 265+1 testów; /tmp/platform-picker-{lint,types,tests,build}.log.
- Browser po zmianie pass: II-2/1440 i III-2/390, oba symbole1/3, click/tap,
  Enter/Space, PL/EN, dokładne ID, piny ukryte w POV, zero errors/overflow.
  /tmp/platform-picker-after.json. Root obejrzał oba PNG.
- Pierwszy harness po poprawce używał surowego tap(x,y) natychmiast po Back;
  debug wykazał drugi pin jeszcze poza ekranem w trakcie przelotu. Poprawiono
  test na locator.tap, który czeka na stabilny, trafialny cel. Bez kolejnej
  zmiany produktu dla tego problemu testu.
- Niezależny review Luny diffu: brak material regressions. React checklist:
  brak nowych efektów/listenerów globalnych, zachowane dane inventory i akcja
  wyboru, natywny button zamiast własnej obsługi klawiszy.

## Wynik

Wdrożone na production READY dpl_8dzjgxVokA4oRzLStxbxFEdZzzGK ze źródeł
f61fab0. Publiczny alias potwierdzony. Powtórzony test dokładnego pickingu
obu symboli, tap/click/Enter/Space i PL/EN na1440×900 i390×844: pass,
brak błędów/overflow; produkcyjne obrazy obejrzane przez root. Runtime
error/fatal: brak wpisów. Dowody docs/qa-evidence/platform-picking-2026-11-28.
Bez kolejnej migracji. Poprzedni release i jego realny pair/recovery/release
pozostają oddzielnymi dowodami backendu. Zaktualizowano roadmapę, usuwając
stare, nieaktualne blokady narzędzia i rzekomy brak odbioru hold UI.

## Lekcje

Raport agenta mylił szerokość całego decka3.2 z szerokością zatoki0.9.
Root sprawdził kod i realny hit-test zamiast przyjmować brak błędu.
