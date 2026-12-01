---
date: 2026-12-01
area: browser-qa
status: active
source: lokalny Chromium native2D bez webgl/webgl2, odbiór koszyka i stref
---

## Kontekst
Test zakładał, że wyłączenie WebGL2 automatycznie pokaże SVG FallbackMap.
Czekał na nieistniejący SVG, chociaż natywny plan 2D działał poprawnie.

## Przyczyna
StadiumMap przechodzi do FallbackMap po błędzie importu/inicjalizacji.
Wyłączenie kontekstów WebGL nie jest równoznaczne z takim błędem. W aktualnej
wersji natywny plan pozostaje dostępny także po wyłączeniu webgl/webgl2.

## Reguła
Sprawdzaj widoczny renderer i cel scenariusza zamiast wnioskować o DOM
z samej flagi WebGL. Dla planu 2D bez WebGL potwierdź gotowy native canvas,
wybrane ID i oznaczenia; osobno wymuszaj błąd inicjalizacji, jeśli faktycznie
przedmiotem testu jest awaryjny SVG. Nie poszerzaj testu o taką awarię bez potrzeby.

## Jak sprawdzić
Zobacz verify-terraces.mjs oraz plan-2D-III3.png w
`docs/qa-evidence/cart-accessibility-2026-12-01/`. Żądania API są lokalnymi
read-only fixture. Sprawdź brak map-loading, overflow i błędów; obejrzyj zrzut.
