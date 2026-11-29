---
started: 2026-11-29
ended: 2026-11-29
agent: root
spec: .ai/specs/2026-11-24-ticket-types-and-selection-policy.md
outcome: success
---

## Zadanie

Istniejąca regresja B5a/B1 AC3: produkcyjny podgląd miejsca eventB pokazuje78PLN,
koszyk normalny94PLN, a serwer quote/hold78PLN. Zatwierdzony kontrakt wymaga
spójności cen i oddziela projekcję katalogową od live base minor units.

## Przebieg

Root obejrzał produkcyjne obrazy koszyka i holda, potwierdził header B:
standard adjustmentMinor0, version4. ticketPriceMinor ponownie używa
priceForEvent na cenie już przeliczonej przez seatsForEvent lub live overlay.
Wszystkie produkcyjne wywołania helpera dostają już cenę bieżącego wydarzenia.
Naprawa w głównym worktree; B6 ma oddzielnego właściciela i nie edytuje tego pliku.

## Weryfikacja

Regresja przed poprawką:9400 !=7800. Po poprawce lint/typecheck/build pass,
266 testów źródłowych +1 kompilowanego API. Browser1440×900/390×844:
normalny/ulgowy/dziecko z bazą7800/7835; zero błędów/overflow, zrzuty obejrzane.
Dowody: docs/qa-evidence/event-ticket-prices-2026-11-29.
Pierwszy test browser przywracał stary koszyk zamiast dodawać miejsce po live
odczycie; poprawiono fixture, zachowując istniejącą aktualizację koszyka przez
podsumowanie. Nie zmieniono zakresu App ani kontraktu wznowienia.

## Wynik

Cena już pochodzi z bieżącego eventu; helper dodaje wyłącznie korektę typu biletu. Live priceMinor ma pierwszeństwo. Bez migracji i bez publikacji.

## Lekcje

Projekcja eventu ma następować raz; test rabatów musi sprawdzać ceny absolutne, nie tylko różnice.
