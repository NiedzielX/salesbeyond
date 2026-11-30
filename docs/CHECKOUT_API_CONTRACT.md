# C4b — kontrakt integracji agentów

Spec: .ai/specs/2026-11-29-stripe-sandbox-checkout.md, in-progress po poleceniu właściciela.
Wyłącznie sandbox. Ta notatka ustala nazwy między równoległymi worktree.

## Public API

Web Request/Response jak api/seat-api.ts, same-origin cookies __Host-salesbeyond_fan.
Base /api/checkout. No-store; błędy {ok:false,error:{code:string}}.
- GET ?op=status → {ok:true,configured:boolean,mode:'sandbox'|'unavailable'}.
- GET ?op=current&eventId=ID → {ok:true,order:CheckoutOrder|null}; bez cookie null.
- GET ?op=get&orderId=UUID → {ok:true,order:CheckoutOrder}; wyłącznie właściciel.
- POST ?op=start JSON StartCheckout → {ok:true,order:CheckoutOrder}; stable idempotency per hold/attempt.
- POST ?op=cancel JSON {orderId:UUID} → {ok:true,order:CheckoutOrder}.
CheckoutOrder/StartCheckout i locked statuses: src/domain/checkout.ts.
Brak redirectu po statusie bez jawnej akcji użytkownika. checkoutUrl wyłącznie
https://checkout.stripe.com bez userinfo/niestandardowego portu, dopiero po attach.
Powrót Stripe na APP_ORIGIN/?event=EVENT&checkout=ORDER_ID (PL/EN zachować, gdy dostępne).
Query nie potwierdza płatności. current umożliwia recovery bez polegania na query.
Osobny POST /api/stripe-webhook: raw body, Stripe-Signature, testmode, no browser-origin gate.

## Internal RPC (service-role only)

Każdy result: {ok:true,order:InternalOrder|null} lub {ok:false,code:string}.
InternalOrder jest public view + version:number, holdExpiresAt:ISOstring (niezmienny pierwotny hold), providerReference:string|null,
firstAttemptAt:ISOstring, requestedExpiresAt:integer Unixseconds;
checkoutUrl może być null wewnętrznie. Brak sessionHash w payloadzie.
Snapshot pełny z holda: IDs/kwoty/typy/optional accessibility metadata, bez float.
- sb_checkout_begin(p_event_id,p_session_hash,p_hold_id,p_idempotency_key)
- sb_checkout_attach(p_order_id,p_session_hash,p_provider_reference,p_checkout_url,p_expires_at)
  p_expires_at: Unixseconds. Provider URL sprawdzony w serwerze; DB także ogranicza.
- sb_checkout_get(p_order_id,p_session_hash)
- sb_checkout_current(p_event_id,p_session_hash)
- sb_checkout_fail(p_order_id,p_session_hash,p_status,p_error_code)
  status checkout_unknown/failed/review_required: błędy create/kompensacji, nie paid.
- sb_checkout_close(p_order_id,p_session_hash,p_provider_reference,p_status)
  status cancelled/expired/failed, tylko po serwerowym potwierdzeniu expire Session.
- sb_checkout_apply(p_provider_event_id,p_provider_reference,p_order_id,p_kind,p_amount_minor,p_currency)
  verified provider event, kind paid/failed, amount/currency null dla failed.
  duplicate/mismatch/foreign/deferred mają jawny wynik bez błędnego confirm; apply zwraca opcjonalny disposition: applied/deferred/duplicate/ignored.

Tabele private sb_hold + RLS, wąskie public.sb_checkout_* wrappers service_roleonly.
Nie zmieniać innych aplikacji. SQL przygotować/zweryfikować na izolowanym PostgreSQL,
NIE stosować do zdalnego Supabase. Architektura może dodać seats.active_order i zachować
seats.expires_at jako wspólną blokadę, dzięki czemu quote/inventory nadal ją respektują.
Stary hold po transferze released, oryginalny expiresAt/snapshot bez zmiany; release starego
holda nie dotyka order-owned seats. Przy reclaim po expiry należy wyczyścić active_order
zanim nowy active_hold naruszy constraint. Sold zawsze pozostaje niedostępne.
Wspólny porządek locków event → session advisory → order/hold → sorted seats;
pod żadnym lockiem nie wywoływać Stripe. Races i FK/constraint wymagają realnych PG testów.

## Orkiestracja

begin utrwala próbę i requestedExpiresAt=firstAttemptAt+31min. Retry identycznego
requestu/Stripepayloadu tylko w budżecie30s. Po niepewnym timeout >30s unknown/review,
bez nowego klucza/create. Stripekey checkout:create:ORDER_ID. URL nie wychodzi przed attach.
Webhook przed attach zapisać jako deferred; attach musi atomowo zużyć inbox.
Przy znanym odrzuceniu attach serwer najpierw atomowo stawia review/checkout_compensation_pending; dopiero potem wygasza znaną open Session. Failed wymaga potwierdzonego expired+unpaid i braku paid evidence; niepewny/crash wynik zostaje review.
nie zwalnia cudzych claimów. Cancel completed/paid czeka na webhook, nie zwalnia miejsc.
Backend disabled bez CHECKOUT_ENABLED=1 i sandbox credentials; nie udawać sukcesu.
Dopuszczalne env names do osobnej konfiguracji: STRIPE_SECRET_KEY (wyłącznie sk_test_),
STRIPE_WEBHOOK_SECRET, APP_ORIGIN, existing SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY,
HOLD_RATE_LIMIT_SECRET. Brak SDK/dependency w projekcie bez konkretnego review;
REST/WebCrypto mogą być użyte po odczycie oficjalnych API/signature docs.
