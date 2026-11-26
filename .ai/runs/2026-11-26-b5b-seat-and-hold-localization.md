---
started: 2026-11-26
ended:
agent: root
spec: .ai/specs/2026-11-26-club-presentation-and-localization.md
outcome: partial
---

# B5b — karta miejsca i panel blokady

Po ukończeniu platform (`fa97618`) kontynuujemy zatwierdzone B5b.
Root wydziela SeatPreviewCard i namespace tekstów karty/akcji. Luna tłumaczy
LiveHoldPanel w osobnym worktree, bez zmian hooka lub żądań API.

## Niezmienniki

- Karta wyświetla dokładne minor units live inventory i event.currency.
- Podgląd, dodanie/usunięcie, przelot i powrót zachowują istniejące handlery.
- Locale nie kluczuje/remontuje eventu ani holda i nie uruchamia mutacji.
- Zmiany katalogów root i agenta zostaną scalone z zachowaniem obu namespace.

## Weryfikacja

W toku.
