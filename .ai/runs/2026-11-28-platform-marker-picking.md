---
started: 2026-11-28
ended:
agent: root
spec: .ai/specs/implemented/2026-11-26-accessible-platform-layout.md
outcome: partial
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

Lokalnie odebrane; publikacja poprawki tego wydania w toku. Bez migracji.

## Lekcje

Raport agenta mylił szerokość całego decka3.2 z szerokością zatoki0.9.
Root sprawdził kod i realny hit-test zamiast przyjmować brak błędu.
