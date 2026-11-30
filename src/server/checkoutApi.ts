import type {CheckoutOrder, StartCheckout} from '../domain/checkout.ts';
import {readFanSessionHash, readJsonBody, readRequestBytes} from './holdApi.ts';
import {isId, isRecord, isTestSessionId, isUuid, type CheckoutResult, type CheckoutStore, type InternalOrder, type ProviderPayment} from './checkoutStore.ts';
import {isHostedCheckoutUrl, stripeOrderId, stripeTimeoutMs, verifyStripeSignature, type StripeCheckout, type StripeSession} from './stripeCheckout.ts';

class CheckoutError extends Error {
  readonly status: number;
  constructor(code: string, status: number) {
    super(code);
    this.status = status;
  }
}

const conflicts = new Set([
  'event_closed', 'catalog_changed', 'hold_inactive', 'seat_unavailable',
  'active_order_exists', 'invalid_hold_snapshot', 'below_minimum',
  'idempotency_key_reused', 'reservation_conflict', 'checkout_closed', 'provider_mismatch',
]);
const ignoredPaymentErrors = new Set(['not_found', 'provider_mismatch', 'event_id_reused']);

type Services = {store: CheckoutStore; stripe: StripeCheckout; now: () => number};
function requireOrder(result: CheckoutResult, check: (order: InternalOrder) => boolean): InternalOrder {
  if (!result.ok) {
    if (result.code === 'not_found') throw new CheckoutError('not_found', 404);
    if (result.code === 'invalid_request') throw new CheckoutError('invalid_request', 400);
    if (conflicts.has(result.code)) throw new CheckoutError(result.code, 409);
    throw new Error('Unexpected checkout result');
  }
  if (!result.order) throw new CheckoutError('not_found', 404);
  if (!check(result.order)) throw new Error('Unexpected checkout order');
  return result.order;
}

function publicOrder(order: InternalOrder, nowMs: number, offerUrl = true): CheckoutOrder {
  const {id, eventId, holdId, status, currency, subtotalMinor, items, expiresAt, checkoutUrl, providerReference} = order;
  const checkoutAvailable = offerUrl && status === 'pending_payment' && providerReference !== null
    && expiresAt !== null && Date.parse(expiresAt) > nowMs && isHostedCheckoutUrl(checkoutUrl);
  return {id, eventId, holdId, status, currency, subtotalMinor, items, expiresAt,
    ...(checkoutAvailable ? {checkoutUrl} : {})};
}

function createTimeout(order: InternalOrder, nowMs: number): number {
  // Use both stored limits. The one-second granularity of expires_at may shorten the retry budget.
  return Math.floor(Math.min(stripeTimeoutMs, Date.parse(order.firstAttemptAt) + 30_000 - nowMs,
    order.requestedExpiresAt * 1000 - 1_830_000 - nowMs, Date.parse(order.holdExpiresAt) - nowMs));
}

async function createSession({stripe, now}: Services, order: InternalOrder) {
  // Retry a lost result at most once per request, with an identical idempotency key and body.
  for (let attempt = 0; attempt < 2; attempt++) {
    const timeout = createTimeout(order, now());
    if (timeout < 1) break;
    try {
      return await stripe.create(order, timeout);
    } catch {
      // The Session could already exist. Only this order's established key may be reused.
    }
  }
  return null;
}

async function expireOpenSession(stripe: StripeCheckout, session: StripeSession): Promise<StripeSession> {
  if (session.status !== 'open' || session.paymentStatus !== 'unpaid') return session;
  try {
    const expired = await stripe.expire(session.reference);
    if (expired.orderId !== session.orderId) throw new Error('Stripe checkout association changed');
    return expired;
  } catch {
    // Expire accepts only open Sessions. Retrieve after a possible payment or an unknown result.
    const latest = await stripe.retrieve(session.reference);
    if (latest.orderId !== session.orderId) throw new Error('Stripe checkout association changed');
    return latest;
  }
}

async function startCheckout(services: Services, owner: string, input: StartCheckout) {
  const {store, stripe} = services;
  const matchesHold = (order: InternalOrder) => order.holdId === input.holdId && order.eventId === input.eventId;
  const order = requireOrder(await store.begin(input, owner), matchesHold);
  if (order.status !== 'creating_checkout' && order.status !== 'checkout_unknown') return order;
  const matchesOrder = (candidate: InternalOrder) => candidate.id === order.id && matchesHold(candidate);
  const afterBegin = (result: CheckoutResult) => {
    // A failed read or update after begin is not a pre-attempt rejection. Keep the caller's retry identity.
    if (!result.ok || !result.order || !matchesOrder(result.order)) throw new Error('Checkout order update unconfirmed');
    return result.order;
  };
  const mark = async (status: 'checkout_unknown' | 'failed' | 'review_required', code: string) =>
    afterBegin(await store.fail(order.id, owner, status, code));
  if (order.subtotalMinor === 0) return mark('failed', 'zero_checkout_amount');
  const session = await createSession(services, order);
  if (!session) return mark('checkout_unknown', 'stripe_create_unconfirmed');

  if (session.orderId !== order.id) return mark('review_required', 'stripe_order_mismatch');
  const validSession = session.status === 'open' && session.paymentStatus === 'unpaid'
    && session.amountMinor === order.subtotalMinor && session.currency === order.currency
    && session.expiresAt >= order.requestedExpiresAt - 60 && session.expiresAt <= order.requestedExpiresAt;
  const checkoutUrl = session.url;
  if (validSession && checkoutUrl) {
    const attach = () => store.attach(order.id, owner, session.reference, checkoutUrl, session.expiresAt);
    let result: CheckoutResult;
    try {
      result = await attach();
    } catch {
      try {
        // The first response could have been lost after commit. Same-reference attach is idempotent.
        result = await attach();
      } catch {
        const latest = afterBegin(await store.get(order.id, owner));
        if (latest.providerReference !== null) return latest;
        return mark('checkout_unknown', 'checkout_attach_unconfirmed');
      }
    }
    if (result.ok) {
      const attached = afterBegin(result);
      if (attached.providerReference !== session.reference) throw new Error('Checkout attachment unconfirmed');
      return attached;
    }
  }

  // Fence attachment under the order lock. Keep the result in review until Stripe confirms expiry.
  const fenced = await mark('review_required', 'checkout_compensation_pending');
  if (fenced.providerReference !== null || fenced.status !== 'review_required') return fenced;
  let closed: StripeSession;
  try {
    closed = await expireOpenSession(stripe, session);
  } catch {
    // The Session is bounded by its provider deadline and needs sandbox reconciliation.
    return fenced;
  }
  if (closed.status !== 'expired' || closed.paymentStatus !== 'unpaid') return fenced;
  return mark('failed', 'checkout_attach_rejected');
}

async function cancelCheckout({store, stripe}: Services, owner: string, id: string) {
  const matchesOrder = (order: InternalOrder) => order.id === id;
  const get = async () => requireOrder(await store.get(id, owner), matchesOrder);
  const order = await get();
  if (order.status !== 'pending_payment' || !order.providerReference) return order;
  const current = await stripe.retrieve(order.providerReference);
  if (current.orderId !== order.id) throw new Error('Stripe checkout association mismatch');
  const latest = await expireOpenSession(stripe, current);
  if (latest.status === 'complete' || latest.paymentStatus === 'paid') return get(); // Webhook owns confirmation.
  if (latest.status !== 'expired' || latest.paymentStatus !== 'unpaid') throw new Error('Stripe expiry unconfirmed');
  return requireOrder(await store.close(id, owner, order.providerReference, 'cancelled'), matchesOrder);
}

function failure(error: unknown, headers: Headers): Response {
  const issue = error instanceof CheckoutError ? error : new CheckoutError('backend_unavailable', 503);
  return Response.json({ok: false, error: {code: issue.message}}, {status: issue.status, headers});
}

export function createCheckoutApi(config: {
  services: Services | null;
  origin: string | null;
  rateKey: (request: Request) => Promise<string>;
}) {
  return async (request: Request): Promise<Response> => {
    const headers = new Headers({'Cache-Control': 'no-store', Vary: 'Cookie, Origin'});
    const respond = (order: CheckoutOrder | null) => Response.json({ok: true, order}, {headers});
    try {
      const url = new URL(request.url);
      const op = url.searchParams.get('op');
      if (op !== 'status' && op !== 'current' && op !== 'get' && op !== 'start' && op !== 'cancel') {
        throw new CheckoutError('not_found', 404);
      }
      const method = op === 'start' || op === 'cancel' ? 'POST' : 'GET';
      if (request.method !== method) {
        headers.set('Allow', method);
        throw new CheckoutError('method_not_allowed', 405);
      }
      const {services} = config;
      if (op === 'status') {
        return Response.json({ok: true, configured: !!services, mode: services ? 'sandbox' : 'unavailable'}, {headers});
      }
      if ((!config.origin && method === 'POST') || (config.origin && (
        request.headers.get('sec-fetch-site') === 'cross-site'
        || (request.headers.has('origin') || method === 'POST') && request.headers.get('origin') !== config.origin
      ))) {
        if (!services) throw new CheckoutError('backend_not_configured', 503);
        throw new CheckoutError('origin_not_allowed', 403);
      }
      const owner = await readFanSessionHash(request);
      if (op === 'current' && !owner) return respond(null);
      if (!services) throw new CheckoutError('backend_not_configured', 503);
      if (!owner) throw new CheckoutError('session_required', 401);
      const {store, now} = services;
      if (op === 'current') {
        const eventId = url.searchParams.get('eventId');
        if (!isId(eventId)) throw new CheckoutError('invalid_request', 400);
        const result = await store.current(eventId, owner);
        if (result.ok && result.order === null) return respond(null);
        const order = requireOrder(result, candidate => candidate.eventId === eventId);
        return respond(publicOrder(order, now()));
      }
      if (op === 'get') {
        const orderId = url.searchParams.get('orderId');
        if (!isUuid(orderId)) throw new CheckoutError('invalid_request', 400);
        const id = orderId.toLowerCase();
        return respond(publicOrder(requireOrder(await store.get(id, owner), order => order.id === id), now()));
      }
      let body: unknown;
      try {
        body = await readJsonBody(request);
      } catch (error) {
        if (error instanceof Error && error.message === 'too_large') throw new CheckoutError('too_large', 413);
        if (error instanceof Error && error.message === 'unsupported_media') throw new CheckoutError('unsupported_media', 415);
        throw new CheckoutError('invalid_json', 400);
      }
      if (!isRecord(body)) throw new CheckoutError('invalid_request', 400);
      let mutate: () => Promise<InternalOrder>;
      if (op === 'start') {
        if (Object.keys(body).length !== 3 || !isId(body.eventId) || !isUuid(body.holdId)
          || typeof body.idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(body.idempotencyKey)) {
          throw new CheckoutError('invalid_request', 400);
        }
        const input = {eventId: body.eventId, holdId: body.holdId.toLowerCase(), idempotencyKey: body.idempotencyKey};
        mutate = () => startCheckout(services, owner, input);
      } else {
        if (Object.keys(body).length !== 1 || !isUuid(body.orderId)) throw new CheckoutError('invalid_request', 400);
        const id = body.orderId.toLowerCase();
        mutate = () => cancelCheckout(services, owner, id);
      }
      if (!await store.consumeRate(await config.rateKey(request))) {
        headers.set('Retry-After', '60');
        throw new CheckoutError('rate_limited', 429);
      }
      return respond(publicOrder(await mutate(), now(), op !== 'cancel'));
    } catch (error) {
      return failure(error, headers);
    }
  };
}

const completionEvents = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);
const failureEvent = 'checkout.session.async_payment_failed';
export function createStripeWebhook(services: Services | null, signingSecret: string | undefined) {
  return async (request: Request): Promise<Response> => {
    const headers = new Headers({'Cache-Control': 'no-store'});
    const received = () => Response.json({ok: true}, {headers});
    try {
      if (request.method !== 'POST') {
        headers.set('Allow', 'POST');
        throw new CheckoutError('method_not_allowed', 405);
      }
      if (!services || !signingSecret) throw new CheckoutError('backend_not_configured', 503);
      const signature = request.headers.get('stripe-signature');
      if (!signature || signature.length > 4096) throw new CheckoutError('invalid_signature', 400);
      let payload: Uint8Array;
      try {
        payload = await readRequestBytes(request, 256 * 1024);
      } catch (error) {
        if (error instanceof Error && error.message === 'too_large') throw new CheckoutError('too_large', 413);
        throw new CheckoutError('invalid_event', 400);
      }
      if (!await verifyStripeSignature(payload, signature, signingSecret, services.now())) {
        throw new CheckoutError('invalid_signature', 400);
      }
      let event: unknown;
      try {
        event = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(payload));
      } catch {
        throw new CheckoutError('invalid_event', 400);
      }
      if (!isRecord(event) || event.object !== 'event' || typeof event.type !== 'string'
        || typeof event.id !== 'string' || !/^evt_[A-Za-z0-9]{1,200}$/.test(event.id) || event.livemode !== false) {
        throw new CheckoutError('invalid_event', 400);
      }
      const paidEvent = completionEvents.has(event.type);
      if (!paidEvent && event.type !== failureEvent) return received();
      if (!isRecord(event.data) || !isRecord(event.data.object) || event.data.object.object !== 'checkout.session'
        || event.data.object.livemode !== false || !isTestSessionId(event.data.object.id)) throw new CheckoutError('invalid_event', 400);
      const orderId = stripeOrderId(event.data.object);
      if (!orderId) return received();
      const session = await services.stripe.retrieve(event.data.object.id);
      if (session.orderId !== orderId) return received();
      const base = {eventId: event.id, reference: session.reference, orderId: session.orderId};
      let payment: ProviderPayment;
      if (paidEvent && session.status === 'complete' && session.paymentStatus === 'paid'
        && session.amountMinor !== null && session.currency !== null) {
        payment = {...base, kind: 'paid', amountMinor: session.amountMinor, currency: session.currency};
      } else if (event.type === failureEvent && session.status === 'complete' && session.paymentStatus === 'unpaid') {
        payment = {...base, kind: 'failed', amountMinor: null, currency: null};
      } else {
        if (event.type === 'checkout.session.async_payment_succeeded' || paidEvent && session.paymentStatus === 'paid') {
          throw new Error('Stripe payment status not yet verifiable');
        }
        return received();
      }
      // SQL matches the canonical reference and snapshot, deduplicates, and defers events received before attach.
      const result = await services.store.apply(payment);
      if (!result.ok && !ignoredPaymentErrors.has(result.code)) throw new Error('Checkout event application failed');
      return received();
    } catch (error) {
      return failure(error, headers);
    }
  };
}
