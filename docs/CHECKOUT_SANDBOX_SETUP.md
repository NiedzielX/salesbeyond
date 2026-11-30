# C4b — późniejsze uruchomienie rzeczywistego sandboxu

Właściciel odłożył konto Stripe na później. Poniższe kroki są planem aktywacji,
nie informacją o wykonanym połączeniu lub zgodą na realne płatności.

1. Zatwierdzić i zastosować przejrzaną migrację
   database/20261129193139_checkout_reservations.sql w projekcie
   supabase-cerise-bucket/pnexqoyhazwlobzgdmzt. Zmiany danych tylko sb_hold;
   publiczne entrypointy sb_checkout_* mają EXECUTE wyłącznie service_role.
   Nie zmieniać innych aplikacji, publicznych tabel ani schematu wine.
2. Przygotować Stripe sandbox/test-mode dla jednego sprzedawcy. Kod dopuszcza
   sk_test_, odrzuca live keys i livemode=true. Uprawnienia/metody konta trzeba
   sprawdzić; nie obiecywać BLIK przed ich aktywacją.
3. Po osobnej zgodzie skonfigurować w Vercel server-only:
   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET i CHECKOUT_ENABLED=1.
   Istniejące SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, HOLD_RATE_LIMIT_SECRET
   oraz APP_ORIGIN muszą dotyczyć tego samego projektu i właściwegoHTTPSorigin.
   Nie wklejać wartości do czatu/repo ani do VITE_*.
4. Dodać testowy endpoint /api/stripe-webhook na zatwierdzonym publicznie
   dostępnym adresie aplikacji. Subskrypcje: checkout.session.completed,
   checkout.session.async_payment_succeeded, checkout.session.async_payment_failed.
   Endpoint oczekuje snapshot event z data.object i weryfikuje rawbody podpis.
   Wersja API w adapterze przypięta do2026-11-18.endive według zweryfikowanych docs.
   Zabezpieczony preview musi pozwolić Stripe dotrzeć do webhooka; nie wyłączać
   ochrony wdrożenia po cichu.
5. Zatwierdzić publikację konkretnego commitu i sprawdzić status /api/checkout?op=status.
   Brak konfiguracji daje unavailable i nie udaje udanej płatności.
6. Wykonać rzeczywisty sandbox E2E: własny hold→zamówienie→hostedCheckout→
   testowa metoda→podpisany webhook→paid. Powtórzyć anulowanie/timeout/reload,
   duplikaty i finalny cleanup. Bez prawdziwych kart/obciążeń.

[Oficjalne testy Stripe](https://docs.stripe.com/testing),
[Checkout](https://docs.stripe.com/payments/checkout),
[fulfillment](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page).
Nie twierdzić, że lokalny transport-fixture dowodzi działania tych usług.

Zwykły hold pozostaje10min. Osobny order ma termin zwrócony przez Stripe,
proponowany expires_at to31min od utrwalonej próby z ograniczonym retrybudget30s.
Unknown i przerwana kompensacja zostają review do uzgodnienia; sam redirect nie
jest dowodem zapłaty. Przed wyłączeniem działającego sandboxu rozstrzygnąć jego
aktywne zamówienia; znany lokalnyID pozostaje zablokowany przy niedostępnej usłudze.

Realne płatności, produkcyjny sprzedawca, zwroty oraz bilety QR/email należą do
następnych osobno zatwierdzanych etapów.
