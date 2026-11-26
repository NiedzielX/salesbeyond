---
date: 2026-11-26
area: native-map
status: active
source: browser QA lokalizacji B5b z niepustym koszykiem
---

## Kontekst i przyczyna

Po dodaniu fotela/zatoki do koszyka i powrocie do panoramy planu 2D pozostawały
duże symbole miejsc nad mapą całego stadionu. Bez koszyka znikały po animacji,
co początkowo sugerowało wyłącznie zbyt wczesny zrzut.

Adapter wywoływał `overview()`, a następnie `restore()` i `select(chosenIds)`.
W silniku wybór tworzy trwałe znaczniki foteli. `setSelectionFocus(null)`
usuwa fokus, ale nie te znaczniki. Kolejny progressive reveal też odtwarzał je.

## Reguła

W panoramie bez podglądu czyść zaznaczenie renderera bez ponownego `select()`.
Koszyk i ID zachowuje aplikacja. Po wejściu do sektora odtwórz podświetlenia;
ten sam warunek stosuj w callbacku progressive reveal. Sprawdzaj panoramę
zarówno z pustym, jak i niepustym koszykiem; sam upływ czasu nie dowodzi naprawy.

## Dowód

Test `overview clears persistent seat markers while retaining basket highlights
for the next sector` w `src/integrations/nativeMap.test.ts` przed poprawką padał
(pozostawał native ID), po poprawce przechodzi, również po późnym reveal oraz
ponownym wejściu do sektora. Obejrzany zrzut desktopu po tej samej ścieżce z
niepustym koszykiem jest czysty: `/tmp/b5b-browser-fallback-1440.png`.
