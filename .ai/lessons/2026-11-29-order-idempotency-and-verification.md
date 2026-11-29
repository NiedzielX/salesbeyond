---
date: 2026-11-29
area: orders-payments
status: active
source: C4a independent review and integration
---

## Reguła
Klucz lookup idempotencji to zaufany scope/event/key, a fingerprint żądania
jest osobną wartością porównywaną po lookup. Włączenie fingerprintu do klucza
ukrywa konflikt przy ponownym użyciu klucza ze zmienionym żądaniem.

Nominalny typ VerifiedPaymentEvent nie dowodzi autentyczności w runtime.
Przyszły adapter musi sprawdzić podpis/replay/provider reference, a reducer
musi porównać kwotę i walutę ze snapshotem przed potwierdzeniem. Late paid
po expiry/cancel/failed trafia do review, bez wskrzeszania rezerwacji.

## Weryfikacja
Testy orderContract i checkoutProviderContract sprawdzają powyższe reguły.
Normalnytsconfig pomija test.ts; negative type proof uruchamiaj osobno:
node scripts/test-order-contract-types.mjs. Test-only fake nie jest dowodem
operatora, atomowości bazy ani realnej idempotencji webhooka.
