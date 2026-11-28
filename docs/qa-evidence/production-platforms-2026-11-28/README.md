# Wydanie produkcyjne — platformy, rzędy i B5b

Follow-up: [bezpośredni wybór symboli](../platform-picking-2026-11-28/README.md)
wdrożony również28.11 jako dpl_8dzjgxVokA4oRzLStxbxFEdZzzGK. Poniższy
raport opisuje pierwsze wydanie i migrację; nowy deployment dodaje poprawkę
dotyku, bez zmiany DB. Poprzednie dowody transakcji pozostają aktualne.

- Adres: https://salesbeyond.vercel.app
- Deployment: `dpl_2TYLXvoqUYF49TU1LUKzUQPCEu5r`, READY, production.
- Źródła: `25335010f1401fc183f4fb376ba5044f26e88be4`, 110 plików,
  572814 bajtów źródeł; zawierają cztery przypięte rozszerzenia build/*.ts.
- Poprzedni deployment do rollbacku UI: `dpl_3akfbkDRBAoN1jCMEc9gWWcBRyZB`.
- Publiczny alias sprawdzony przez Vercel API. Nowe assets:
  `index-DtQkJJq3.js` / `index-CelmSWtD.css`; odpowiedzi HTTP200.

## Migracja i API

Supabase `pnexqoyhazwlobzgdmzt`, tylko prywatny sb_hold. Migracja
`accessible_platform_topology`, wpis `20261128131420`, wykonana po wyraźnej
zgodzie właściciela. Osiem pozycji II-2/1/1–4 obu wydarzeń ma
run_id=accessible-II-2-r1 i run_order=number-1. Wydarzenia version4.
ID, ceny 8500/10200 minor units oraz pary zachowane. Brak aktywnych holdów
przed migracją. RLS pozostaje włączone; security advisors wyłącznie INFO
rls_enabled_no_policy (zamierzone deny-all), bez krytycznych zgłoszeń.

HTTP status potwierdza configured=true/mode=service; inventory version4,
PLN, 19 bloków, requires_pair. Odczyt czterech pozycji II-2 potwierdził
prawidłowe rodzaje/pary i dostępność.

## Odbiór przeglądarką na publicznym linku

`rows-webgl.json`: cztery przypadki rzeczywistego WebGL2 (SwiftShader),
1440×900 i390×844. II-2, III-2, I-3, row1; marker rzędu, symbole34×34px,
brak overflow/pageerror/console.error. Obrazy obejrzane przez root.

`pair-flow.json`: oba rozmiary, rzeczywiste API i dwie osobne sesje testowe.
Opiekun2 → atomowa para1/2 → quote200 → create201 → PL/EN i drugi profil
→ reload/recovery tego samego holda → release200. Kwota170PLN, koszyk2.
Brak nowych quote/create od samej prezentacji. Brak overflow/błędów.
Końcowy odczyt DB potwierdził zero aktywnych holdów demo.

Obrazy: [desktop platformy](platform-desktop.png), [mobile platformy](platform-mobile.png),
[mobile po zwolnieniu pary](pair-flow-mobile.png).

## Granice dowodów

To układ demonstracyjny, nie oficjalny cyfrowy bliźniak Enei. Row/WebGL test
nie tworzy holdów; flow transakcyjny sprawdzał fallback2D. Bezpośredni picking
platformy WebGL pozostaje oddzielnym testem od wyświetlenia symboli.
Pierwsze próby harnessu wymagały ustawienia obsługi CA środowiska w Chromium,
oczekiwania na inventory i cleanup przez browser fetch zamiast Node transportu.
Nie zmieniano w tym celu produkcyjnej aplikacji ani ustawień hostingu.

Runtime log scan error/fatal nowego deploymentu: brak wpisów w sprawdzonym
oknie; nie jest to deklaracja długookresowego monitoringu. Niezależny reviewer
Luna potwierdził manifest i idempotencję migracji, bez zastrzeżeń.
