---
date: 2026-11-27
area: native-renderer
status: active
source: B5b public API audit and browser lifecycle verification
---

## Kontekst i przyczyna

Profile wymagają zmiany prezentacji bez utraty holda, kamery i zaznaczeń.
W przypiętym rendererze 0.109.1 publiczny interfejs ma get/setCameraPose,
forceDraw oraz refreshBlockPaint, ale nie ma setTheme. setChart przebudowuje
warstwy i resetuje stan; odtworzenie samej pozy kamery nie naprawia lifecycle.
refreshBlockPaint dotyczy wyłącznie powłok bloków i opisów, nie całego motywu.

## Reguła

Przyjmuj paletę native na etapie tworzenia chartu. Nie używaj setChart podczas
zmiany prezentacji jako pozornego odpowiednika setTheme. Rozszerz jawne API
prezentacji, zanim zadeklarujesz pełną live zmianę palety native. We własnej
scenie aktualizuj kolory instancji i materiały, zachowując macierze/geometrię.
Nie traktuj pustego lookAroundHint jako wyłączenia hintu: biblioteka zwraca
wtedy angielski default. Stan komunikatu przechowuj jako klucz i parametry,
żeby aktualizować tekst bez ponawiania operacji.

Waliduj członkostwo fotela w linku przez indeks, a nie przez seatsForEvent.
Instrumentacja wykryła, że popstate profilu generował w tym celu tablicę
38 078 rekordów. isSeatInEvent usuwa tę alokację, zachowując reguły event/legacy.

## Jak sprawdzić

Interfejs ISeatmapRenderer w dist/renderer-GIwwPupP.d.ts i implementacja setChart
w przypiętym pakiecie; test palety w src/integrations/seatPicking.test.ts;
root browser fixture locale/profilu w logu
`.ai/runs/2026-11-27-b5b-messages-and-profiles.md`. Bezpośrednie wywołanie
lookAroundHintText('') potwierdziło angielski default. Testy deskryptorów są
w src/domain/uiMessage.test.ts. Trwały probe liczników i referencji jest w
scripts/build-presentation-probe.mjs i scripts/test-presentation-lifecycle.mjs.
Nie uznawaj mocka API za test transakcji cloud.
