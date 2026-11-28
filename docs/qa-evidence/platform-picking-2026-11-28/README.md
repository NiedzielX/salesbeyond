# Bezpośredni wybór zatoki przez symbol ♿

Follow-up odbioru produkcyjnego platform. Stary symbol był dekoracyjnym span
z pointerEvents:none. Klik środka symbolu działał przypadkowo przez raycast
za nim na desktopie; próba mobilna nie wybrała miejsca. Obecny symbol jest
przyciskiem34×34px, wybierającym dokładne kanoniczne ID swojej zatoki przez
istniejącą akcję preview. Ceny/dostępność pochodzą z aktualnego inventory.
Piny znikają w POV i nie dodają nic do koszyka automatycznie.

## Weryfikacja lokalna

- scripts/test-platform-marker-picking.mjs: II-2/1440×900 i III-2/390×844.
  Oba symbole (miejsca1 i3), click/tap, Enter iSpace, PL/EN, dokładne ID,
  brak pinów w POV, brak overflow/błędów: pass. local-verification.json.
- Obrazy obejrzane: [mobile](mobile.png), [desktop](desktop.png).
- lint/typecheck/build, 265 źródeł +1 compiled API pass. Niezależny review
  Luny: brak material regressions.
- Test przed zmianą padał na braku prawdziwego przycisku. Dodatkowy harness
  po zmianie początkowo tapnął w stare współrzędne podczas powrotu kamery;
  debug pokazał cel poza ekranem. Locator.tap poprawia oczekiwanie na
  stabilny i trafialny cel; nie wyciszono błędu ani nie wymuszono DOM click.

## Wydanie

Źródła f61fab0bc60b0dff203408473fd7dc7de58c75f7, 110 plików/573475 bajtów.
Vercel deployment dpl_8dzjgxVokA4oRzLStxbxFEdZzzGK READY, publiczny alias
salesbeyond.vercel.app potwierdzony przez API. Publikacja jako poprawka
odbioru zatwierdzonego wydania; bez kolejnej migracji. Runtime error/fatal
scan nie zwrócił wpisów.

Dokładnie ten sam test wykonano na publicznym aliasie z rzeczywistym API,
bez mocka: oba symbole, click/touch, Enter/Space, PL/EN i POV desktop/mobile
pass, brak pageerror/console.error i overflow. production-verification.json,
[publiczny mobile](production-mobile.png), [publiczny desktop](production-desktop.png).
Root obejrzał obrazy. Test nie tworzy nowych holdów; transakcyjny pair flow
obu rozmiarów był odebrany we wcześniejszym przyroście tego samego wydania.

[Specyfikacja](../../../.ai/specs/implemented/2026-11-26-accessible-platform-layout.md),
[log](../../../.ai/runs/2026-11-28-platform-marker-picking.md),
[lekcja](../../../.ai/lessons/2026-11-28-accessible-marker-picking.md).
