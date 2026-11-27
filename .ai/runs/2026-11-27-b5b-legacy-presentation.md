---
started: 2026-11-27
ended: 2026-11-27
agent: b5b-legacy-presentation
spec: .ai/specs/2026-11-26-club-presentation-and-localization.md
outcome: success
---

## Zadanie
Dodać do przypiętego SeatLayer 0.109.1 wąski, chroniony hashem runtime update dla hintu 3D oraz przekazywać zmianę języka przez LocalVenue i właściciela sesji bez remountu.

## Przebieg
- `build/legacyPresentationPatch.ts` deklaruje unikalne edycje trzech ESM bundle z oczekiwanym SHA-256. Kopia opcji prezentacji pozostaje wewnętrzna; `setPresentation` aktualizuje konfigurację dla kolejnego wejścia i aktywny handle.
- Handle WebGL i fallback zachowują hint node i zmieniają wyłącznie `textContent`. Otwierający seat view ponownie nakłada najnowszy hint po asynchronicznym mount.
- `ManagedVenue` akceptuje opcjonalne API, sesja buforuje najnowszą prezentację w trakcie importu, sprawdza obecność metody przez `presentationPort` i ignoruje aktualizacje po dispose.
- LocalVenue przesyła tłumaczenie przy zmianie locale; canvas aria-label nadal jest aktualizowany w tym samym efekcie.

## Weryfikacja
- `npm run lint` — pass.
- `npm run typecheck` — pass.
- `npm test` — 261 testów pass: 260 testów domeny/integracji/serwera oraz 1 skompilowanego API.
- `npm run build` — pass; pozostało ostrzeżenie o dużym lazy chunku Stadium (~1,035 kB).
- Tymczasowy esbuild sprawdził składnię, deterministyczne zastosowanie i idempotencję trzech transformacji względem oryginalnych, przypiętych bundle — pass.
- Nie sprawdzono przeglądarki, bo transform runtime nie jest jeszcze podłączony do Vite/optimizeDeps w tym worktree; integracja runtime należy do roota.

## Wynik
Zmiany ograniczone do `build/legacyPresentationPatch.ts`, `src/components/LocalVenue.tsx`, `src/integrations/venueSession.ts`, testów sesji i tego logu. Nie modyfikowano `node_modules`.

## Lekcje
Brak nowej trwałej lekcji.
