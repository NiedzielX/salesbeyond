---
started: 2026-11-26
ended: 2026-11-26
agent: root
spec: .ai/specs/2026-11-26-accessible-seating-and-event-config.md
outcome: success
---

# B2 — miejsca dostępne i konfiguracja wydarzenia

## Zakres

- osiem demonstracyjnych pozycji w blokach II-2 i III-2: cztery zatoki i cztery
  powiązane fotele opiekuna, bez zmiany istniejących ID;
- wspólny filtr i liczniki dostępności, stabilne nazwy oraz relacja koszyka;
- zatoka jako osobna platforma 3D i marker fallbacku 2D, bez instancji krzesła;
- walidowana konfiguracja policy/pricebook z inventory z fallbackiem legacy;
- prywatna migracja `sb_hold`, relacja pary, snapshot quote/hold i walidacja SQL.

## Test-first

Pierwszy przebieg nowych testów: 3 oczekiwane porażki — brak rodzaju miejsca,
filtra i konfiguracji inventory. Po implementacji zestawy celowane są zielone.

## Weryfikacja

- `npm run lint`: pass.
- `npm run typecheck`: pass.
- `npm test`: 225 testów źródłowych + 1 test skompilowanego API, pass.
- `npm run build`: pass; pozostaje znane ostrzeżenie o rozmiarze chunka sceny 3D.
- `python3 scripts/test-holds-postgres.py`: pass na izolowanym PostgreSQL 17.6;
  migracje, RLS, quote/hold, wyścigi, expiry i idempotencja zaliczone.
- Browser QA desktop: filtr zawęża katalog do 8 pozycji, blok II-2 pokazuje
  4 pozycje, a wybór fotela opiekuna atomowo dodaje parę zatoka + opiekun.
  Siatka komunikuje symbole i pełne nazwy obu rodzajów. Błędy konsoli pochodziły
  wyłącznie z rozszerzenia środowiska testowego.
- Dokładna emulacja viewportu 390×844 była zablokowana polityką DevTools w
  przeglądarce chmurowej; regresje mobilnego kadru i sterowania zaliczyły testy.
- WebGL w przeglądarce QA przełączył się na działający fallback 2D; osobna
  platforma zatoki 3D została zweryfikowana testem integracyjnym sceny.
- Supabase production: nie migrowano, zgodnie z zakresem specyfikacji.

## Wynik

Implementacja kodowa i migracja są gotowe oraz zweryfikowane lokalnie. Migracja
produkcyjna i deploy pozostają osobno bramkowanymi operacjami.
