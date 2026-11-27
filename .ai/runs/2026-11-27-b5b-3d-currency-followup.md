---
started: 2026-11-27
ended: 2026-11-27
agent: b5b-3d-labels
spec: .ai/specs/2026-11-26-club-presentation-and-localization.md
outcome: success
---

## Zadanie
Dodać opcjonalną walutę do tooltipu 3D oraz odświeżanie aria-label canvasu LocalVenue po zmianie języka.

## Przebieg
Stadium przyjmuje `currency?: string`, przekazuje ją przez Scene do DemoSeats i przyjmuje PLN jako fallback. LocalVenue aktualizuje aria-label istniejącego canvasu po zmianie tłumacza, bez remountu sesji. Sprawdzono `lookAroundHintText('')` w @seatlayer/core 0.109.1: pusty ciąg daje domyślny angielski komunikat („Drag to look · pinch or scroll to zoom · Esc to close”), więc nie jest bezpiecznym sposobem wyłączenia podpowiedzi; zachowano aktualne tłumaczenie przy montowaniu.

## Weryfikacja
- `npm run lint` — pass.
- `npm run typecheck` — pass.
- `npm test` — pass.
- `npm run build` — pass; istniejące ostrzeżenie o dużym chunku Stadium (~1,035 kB).
- `git diff --check` — pass.

## Wynik
App musi przekazać walutę wydarzenia jako `<Stadium currency={eventCurrency}>` tam, gdzie jest dostępna. LocalVenue nie wyświetla ceny.

## Lekcje
Brak nowej trwałej lekcji.
