# C4b — produkcja z wyłączonym checkoutem, 2026-11-30

Zgoda właściciela: „Zatwierdzam migrację i publikację C4b”.
Źródła: `e934eae740676a9e668ea1943f99e13bcfc0dfd7`.
Production READY: `dpl_D3Eg2KomMPofbFJTeDaSwid4raMj`; alias
https://salesbeyond.vercel.app wskazuje to wdrożenie.

## Baza i izolacja

Migracja `database/20261129193139_checkout_reservations.sql` została zastosowana
jako `20261130144433_salesbeyond_checkout_reservations` w pnexqoyhazwlobzgdmzt.
SHA256 źródła: `38c78f703c59bbdbb44abcc4dda06f39dac22360712d0ff9fe4f9f3aebe862f4`.
Nowe `sb_hold.checkout_orders` i `checkout_webhook_inbox` mają RLS.
Siedem publicznych RPC checkoutu: service_role EXECUTE tak, anon/authenticated nie.
Anon nie ma USAGE prywatnego schematu. Bez zmian aplikacji wine i sekretów.

Katalog przed/po: po 38078 miejsc, version=4, hold_seconds=600 dla obu eventów.
Hash obejmuje identyfikatory, pozycję, ceny, rodzaj i parę; nie stan rezerwacji.

| Event | Suma cen w groszach | Zatoki / opiekunowie | Hash katalogu przed = po |
|---|---:|---:|---|
| enea-demo | 286775000 | 4 / 4 | a3de77942cf530f3a060883ec370cae9 |
| enea-demo-alt | 344130000 | 4 / 4 | 3e410c86bb56ff836854996e569cdd85 |

Security advisor: wyłącznie INFO RLS enabled/no policy (deny-all), 30 pozycji.
Performance INFO dla FK checkout_orders(event_id,hold_id): istnieje unikalny indeks
hold_id, brak dedykowanego indeksu złożonego; osobny przegląd przed wzrostem ruchu.
Nie zastosowano dodatkowego niezatwierdzonego DDL ani zmian cudzych tabel.

## Rzeczywiste testy produkcji

`results.json`: desktop 1440 PL/event A i telefon 390 EN/event B, prawdziwe API,
quote → hold → reload/recovery → release. Suma pary odpowiednio 13000 i 15600 gr.
Brak błędów strony i poziomego overflow; cleanup obu sesji potwierdzony.
Po testach baza: 0 aktywnych holdów, 0 checkout orders.
Root obejrzał oba zrzuty holdów i oba zrzuty 3D/porównania.

`webgl.json`: WebGL2, perspektywa II-2-12-16, gotowa miniatura i porównanie
tego samego miejsca; brak błędów strony. SwiftShader z ograniczaniem RAF jest
narzędziem testowym, nie dowodem wydajności fizycznego GPU.
Vercel runtime error/fatal: brak wpisów w oknie testów (15 min).
Skrypty są utrwalonym materiałem odtworzenia, wymagają Playwright/Chromium.

## Granice

GET /api/checkout?op=status: HTTP200, configured=false, mode=unavailable.
POST /api/stripe-webhook: HTTP503. Panel checkoutu ukryty w świeżych sesjach.
Nie połączono Stripe ani nie ustawiono nowych sekretów. Nie wykonano hosted
Stripe sandbox E2E, płatności ani wydania biletu. C4b pozostaje in-progress
z powodu AC5; lokalne fixture nie zastępują tego odbioru.
