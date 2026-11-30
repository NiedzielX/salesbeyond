---
date: 2026-11-30
area: checkout-transactions
status: active
source: C4b independent review and real PostgreSQL regressions
---

## Reguły

1. Nie blokuj dwóch osobno posortowanych grup miejsc w różnej kolejności.
   Wygaszenie starego ordera b, a potem rozpoczęcie nowego holda a w jednej
   transakcji zakleszcza legacy create[a,b]. Begin nowej próby nie wygasza
   starej grupy; odczyt/webhook rozstrzyga ją osobno, a current wybiera najnowszą próbę.
2. Zapis failed przed zewnętrznym expire Session nie dowodzi zakończenia
   kompensacji. Worker może zakończyć się po commit. Fence ma stan review,
   blokuje attach i dopiero po potwierdzonym expired/unpaid oraz braku dowodu
   paid przechodzi do failed. Przerwanie daje prawdziwą informację o niepewności.
3. Snapshot holda musi zachować kind/pairId/pairedSeatId również w kontrolerze
   klienta. Sam poprawny transportAPI nie wystarczy, gdy pośredni reducer je usuwa.

## Dowody

scripts/test-holds-postgres.py sprawdza legacy i checkout na izolowanym PG17.6.
Deterministyczny old-begin red deadlock i poprawiony green odnotowano w loguSQL.
scripts/test-checkout-api-postgres.mjs łączy rzeczywiste API i bazę z testowym
transportem Stripe. Browser fixture nie zastępuje rzeczywistego sandbox E2E.
