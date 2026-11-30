# C4c — lokalny odbiór dokumentu demo, 2026-11-30

Źródła: `0f63ae9` (domena65fd45b, UI3bedbc7, kontroler/hook i poprawki root).
Spec zatwierdzony przez właściciela: „zatwierdzam dalej”.
Bez zmian infrastruktury, sekretów, migracji i konta Stripe; nie opublikowano C4c.

## Wyniki

- Stan wyjściowy0115990: lint/typecheck/build oraz318+1 testów pass.
- Końcowe `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`: pass.
  330 testów źródła +1 kompilowanego API; istniejące ostrzeżenie rozmiaru bundla.
- Chromium: desktop1440PL/eventA, mobile390×844EN/eventB oraz grupa10/eventA
  na1441×900. Przeglądarka używa rzeczywistego UI i klienta, ale odpowiedzi API
  są przechwycone WYŁĄCZNIE lokalnie. To nie płatność Stripe ani cloudDB.
- Bez poziomego overflow/pageerrors/nieoczekiwanych console errors.
  Celowe404 checkoutu to test odmowy dostępu, nie awaria produktu.
- Pending + success/status=paid w query nie daje przycisku biletu.
  Świeży odczyt order przy każdym open/download/print potwierdzony licznikiem.
  Brak dostępu usuwa poprzedni dokument; retry odtwarza go po udanym odczycie.
- Escape wraca do przycisku; początkowy Shift+Tab i zawijanie Tab przechodzą.
  Tło jest inert, przy zamknięciu przywracane są focus/scroll.
- SVG PL/EN ma ostrzeżenie demo, właściwy event, snapshot ceny/typu i opis
  zatoki/opiekuna; brak order/hold/provider IDs i aktywnych zasobów.
- Wydruk ukrywa aplikację tylko przy otwartym portalu. Zwykły Ctrl+P bez portalu
  zachowuje aplikację. Pdfinfo: wszystkie trzy pliki mają jedną stronę A4;
  pdftotext: ostrzeżenie i pozycja10 obecne. Root obejrzał obrazy UI/print/SVG
  w obu językach i raster PDF maksymalnej grupy.

## Reprodukcja i review

Uruchom lokalny `npm run dev -- --port 4191`, potem:

```sh
PLAYWRIGHT_MODULE=/opt/codex/cua_node/lib/node_modules/playwright/index.mjs node docs/qa-evidence/demo-ticket-2026-11-30/verify.mjs
```

Skrypt wymaga Chromium, Playwright, pdfinfo/pdftotext, odrzuca zdalny hostname.
Wynik trafia do /tmp/salesbeyond-c4c-browser; fixture nigdy nie zmienia produkcji.
Niezależny code review Luna wskazał początkowy focus: test odtworzył RED,
root poprawił unlistedFocus, retest GREEN i review bez blokad. Wydruk10 pozycji
pierwotnie miał2 strony ze stopką osobno; mniejsze print spacing daje1 stronę.

## Granice

Dokument nie ma QR i nie daje prawa wstępu. Nie ma produkcyjnego przełącznika
mock-paid. Bez aktywnego operatora nie będzie realnej sesji paid do wydania
tego dokumentu. C4b rzeczywisty hosted Stripe sandbox E2E nadal nieodebrany;
konto właściciel odłożył na później. Niniejsze fixture nie zamykają AC5 C4b.
