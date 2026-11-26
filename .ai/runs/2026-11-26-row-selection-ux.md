---
started: 2026-11-26
ended: 2026-11-26
agent: root
spec: .ai/specs/2026-11-17-functional-stadium-mvp.md
outcome: partial
---

# Poprawki wyboru rzędu

Właściciel zlecił audyt i poprawki pierwszego rzędu, powrotu z fotela,
oznaczeń dostępności i niepełnego highlightu. Luna wykonuje ograniczony
read-only audyt. Root poprawia istniejącą nawigację pod zatwierdzonym MVP.

Reprodukcja z kodu: wejście do sektora ustawia row=1,rowFocused=false.
Kliknięcie niezmienionej wartości suwaka nie wysyła change. Przycisk powrotu
znajduje się na dole długiej karty. Back pozostawia rekord seat w reducerze.

Nowe rozmieszczenie zatok wymaga osobnego projektu geometrii i inventory;
nie zmieniamy ID/położeń ani bazy w ramach prostego bugfixu nawigacji.

## Wynik i weryfikacja

- Dodano RowActions: jawny pierwszy rząd, stepper i powrót nad kartą;
  Escape wraca do zachowanego rzędu poza modalem. Back czyści fotel, a row
  opuszcza preview. Dwa nowe testy najpierw wykazały błędy, potem przeszły.
- Informację o przekroju przeniesiono z dolnego pasa poza pierwszy rząd.
- Agentowy `5ccb12e` zintegrowano jako `cfc9632`: memoizowany obrys wszystkich
  pozycji w rzędzie z przerwami przy alejkach, wyłączony raycast; zatoka ma
  osobne podkreślenie bez utraty dostępności/koszyka.
- Root sprawdził diff agenta i pełne bramki: lint/typecheck/build oraz 241
  testów źródeł + 1 skompilowanego API pass. Znany duży chunk 3D pozostaje.
- Browser 1440×900 i 390×844 fallback 2D: pierwszy rząd, row stepper, fotel,
  powrót do rzędu 2 i Escape pass; brak overflow/pageerror. Obejrzano
  /tmp/row-ux-1440.png oraz /tmp/row-ux-390.png.
- Nie odebrano jeszcze wizualnego obrysu/kadru w rzeczywistym WebGL. Testy
  geometrii nie zastępują odbioru. Zmiany pozostają lokalne, bez deployu.
- Draft accessible-platform-layout przeszedł niezależny review Luny (bez
  must-fix); gotowy do decyzji właściciela, nie zaimplementowany.
