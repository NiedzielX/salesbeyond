# B6 — porównanie miejsc

Lokalny build z deterministyczną atrapą API. Test używa Chromium i programowego
WebGL2 SwiftShader z ograniczoną częstotliwością klatek w środowisku testowym.
W trybie 2D test wyłącza WebGL. Atrapę usługi i identyfikator aktywnej blokady
definiuje skrypt. Nie wysyła żądań do wdrożenia.

```sh
npm run build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4188
PLAYWRIGHT_MODULE=/opt/codex/cua_node/lib/node_modules/playwright/index.mjs \
  node --experimental-strip-types docs/qa-evidence/seat-comparison-2026-11-29/verify.mjs
```

Skrypt zapisuje zrzuty i `results.json` do katalogu `/tmp/salesbeyond-b6`.
`B6_RUN` pozwala uruchomić osobno `webglDesktop`, `mobileWebgl` lub
`mobileFallback`.

- [Porównanie po polsku, 1440×900](desktop-webgl-pl.png) zawiera dwa odległe
  fotele i zatokę. C1 pokazuje cenę katalogową po wygaśnięciu odczytu.
- [Porównanie po angielsku, 1440×900](desktop-webgl-en-club.png) zachowuje
  obrazy i oznacza je jako zapis poprzedniego profilu.
- [Widok stadionu po zamknięciu panelu](desktop-webgl-fourth.png) pokazuje
  aktualnie oglądane czwarte miejsce. Escape zachował jego ID.
- [Tryb 2D po angielsku, 390×844](mobile-fallback-en.png) pokazuje placeholder
  zamiast kadru. Zawartość kart przewija się wewnątrz panelu.
- [WebGL po polsku, 390×844](mobile-webgl-pl.png) pokazuje zatokę oraz
  fotel z prawidłowo przypisanymi kadrami.
- [Wyniki automatyczne](results.json) zawierają licznik blokady i rozmiary
  zakodowanych obrazów.
