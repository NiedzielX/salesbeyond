---
started: 2026-11-30
ended: 2026-11-30
agent: cart-sync-ui
spec: .ai/specs/2026-11-30-cart-and-accessible-terraces-ux.md
outcome: success
---

## Zadanie

Zintegrować pojedynczy edytowalny koszyk z atomową rezerwacją serwerową.

## Przebieg

Operacja POST obejmuje pełny docelowy wybór i klucz zapisany przed wysyłką w sessionStorage. Zgubiona odpowiedź wywołuje odczyt bieżącego koszyka, a ponowienie używa identycznego żądania. Koszyk pokazuje ceny i typy z potwierdzonego snapshotu. Przycisk płatności jest w podsumowaniu i respektuje dostępność Stripe oraz minimum wydarzenia.

## Weryfikacja

- Stan wyjściowy: lint, typecheck, test i build zakończone pomyślnie.
- `npm run lint`, `npm run typecheck`, `npm test` (341 testów i 1 test emitowanego API), `npm run build` i `git diff --check` przeszły. Build zgłasza istniejące ostrzeżenie o rozmiarze pakietów.
- Testy kontrolera i klienta pokryły 11 przypadków, w tym brak lub zapełnienie pamięci sesji, utratę odpowiedzi, starszy snapshot podczas niepotwierdzonej mutacji, wznowienie po przeładowaniu, wygaśnięcie oraz konflikt z checkoutem.
- Przegląd przeglądarkowy po złożeniu geometrii i API należy do przebiegu integracji.

## Wynik

Usunięto panel technicznej blokady z głównego interfejsu. Stripe wyłączony w przewidzianym wdrożeniu. Zamówienie w stanie `review_required` blokuje edycję i zmianę wydarzenia do serwerowego rozstrzygnięcia. Przy uruchamianiu Stripe trzeba zweryfikować ponowne udostępnienie koszyka, jeśli okno blokady serwerowej wygasło, a zamówienie nadal wymaga ręcznego przeglądu.

## Lekcje

Obowiązuje reguła z `.ai/lessons/2026-11-30-cart-is-the-reservation-ui.md`.
