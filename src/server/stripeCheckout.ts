import {isRecord, isTestSessionId, isUuid, type InternalOrder} from './checkoutStore.ts';

const stripeVersion = '2026-11-18.endive';
const stripeSessions = 'https://api.stripe.com/v1/checkout/sessions';
export const stripeTimeoutMs = 6000;

export type StripeSession = {
  reference: string;
  orderId: string | null;
  status: 'open' | 'complete' | 'expired';
  paymentStatus: 'unpaid' | 'paid' | 'no_payment_required';
  amountMinor: number | null;
  currency: string | null;
  expiresAt: number;
  url: string | null;
};

export type StripeCheckout = {
  create: (order: InternalOrder, timeoutMs: number) => Promise<StripeSession>;
  retrieve: (reference: string) => Promise<StripeSession>;
  expire: (reference: string) => Promise<StripeSession>;
};

export function isHostedCheckoutUrl(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/checkout\.stripe\.com\/[^\\\s]*$/.test(url);
}

export function stripeOrderId(value: Record<string, unknown>): string | null {
  return isUuid(value.client_reference_id) && isRecord(value.metadata)
    && value.metadata.salesbeyond_order_id === value.client_reference_id ? value.client_reference_id : null;
}

function readSession(value: unknown): StripeSession {
  if (!isRecord(value) || value.object !== 'checkout.session' || value.livemode !== false
    || value.mode !== 'payment' || !isTestSessionId(value.id)
    || value.status !== 'open' && value.status !== 'complete' && value.status !== 'expired'
    || value.payment_status !== 'unpaid' && value.payment_status !== 'paid' && value.payment_status !== 'no_payment_required'
    || typeof value.expires_at !== 'number' || !Number.isSafeInteger(value.expires_at) || value.expires_at <= 0
    || value.amount_total !== null && (typeof value.amount_total !== 'number' || !Number.isSafeInteger(value.amount_total) || value.amount_total < 0)
    || value.currency !== null && (typeof value.currency !== 'string' || !/^[a-z]{3}$/.test(value.currency))) {
    throw new Error('Invalid Stripe sandbox session');
  }
  return {
    reference: value.id, orderId: stripeOrderId(value), status: value.status, paymentStatus: value.payment_status,
    amountMinor: value.amount_total, currency: value.currency?.toUpperCase() ?? null,
    expiresAt: value.expires_at, url: isHostedCheckoutUrl(value.url) ? value.url : null,
  };
}

export function isStripeTestKey(key: string): boolean {
  return /^[sr]k_test_[A-Za-z0-9]+$/.test(key);
}

export function createStripeCheckout(config: {secretKey: string; origin: string; fetcher?: typeof fetch}): StripeCheckout {
  if (!isStripeTestKey(config.secretKey)) throw new Error('Stripe sandbox key required');
  const fetcher = config.fetcher ?? fetch;
  async function stripe(path: string, init: RequestInit, timeoutMs = stripeTimeoutMs): Promise<StripeSession> {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${config.secretKey}`);
    headers.set('Stripe-Version', stripeVersion);
    const response = await fetcher(`${stripeSessions}${path}`, {
      ...init, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error('Stripe sandbox request failed');
    return readSession(await response.json());
  }
  async function load(reference: string, expire: boolean) {
    if (!isTestSessionId(reference)) throw new Error('Invalid Stripe sandbox reference');
    const session = await stripe(`/${reference}${expire ? '/expire' : ''}`, {method: expire ? 'POST' : 'GET'});
    if (session.reference !== reference) throw new Error('Stripe sandbox reference mismatch');
    return session;
  }
  return {
    create: (order, timeoutMs) => {
      const returnUrl = new URL('/', config.origin);
      returnUrl.searchParams.set('event', order.eventId);
      returnUrl.searchParams.set('checkout', order.id);
      const body = new URLSearchParams({
        mode: 'payment', ui_mode: 'hosted_page',
        // UUID randomness gives a stable eight-letter suffix across idempotent retries.
        integration_identifier: `salesbeyond-${order.id.replaceAll('-', '').slice(0, 8).split('').map(hex => String.fromCharCode(97 + parseInt(hex, 16))).join('')}`,
        success_url: returnUrl.href, cancel_url: returnUrl.href,
        client_reference_id: order.id, 'metadata[salesbeyond_order_id]': order.id,
        expires_at: String(order.requestedExpiresAt), 'adaptive_pricing[enabled]': 'false',
      });
      for (const [index, item] of order.items.entries()) {
        const line = `line_items[${index}]`;
        body.set(`${line}[quantity]`, '1');
        body.set(`${line}[price_data][currency]`, order.currency.toLowerCase());
        body.set(`${line}[price_data][unit_amount]`, String(item.priceMinor));
        body.set(`${line}[price_data][product_data][name]`, `SalesBeyond · ${item.seatId}`);
      }
      return stripe('', {
        method: 'POST', body,
        headers: {'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `checkout:create:${order.id}`},
      }, timeoutMs);
    },
    retrieve: reference => load(reference, false),
    expire: reference => load(reference, true),
  };
}

/** Verify exact bytes before decoding JSON. Stripe can send several v1 signatures during secret rotation. */
export async function verifyStripeSignature(body: Uint8Array, header: string, secret: string, nowMs: number) {
  if (header.length > 4096) return false;
  const values = header.split(',').map(part => part.trim().split('='));
  const times = values.filter(([name]) => name === 't');
  const time = times[0]?.[1];
  if (times.length !== 1 || times[0].length !== 2 || !/^\d{1,13}$/.test(time) || Math.abs(Math.floor(nowMs / 1000) - Number(time)) > 300) return false;
  const signatures = values.filter(([name, value, extra]) => name === 'v1' && extra === undefined && /^[0-9a-f]{64}$/i.test(value));
  if (signatures.length === 0) return false;
  const encoder = new TextEncoder();
  const prefix = encoder.encode(`${time}.`);
  const message = new Uint8Array(prefix.length + body.length);
  message.set(prefix);
  message.set(body, prefix.length);
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['verify']);
  const matches = await Promise.all(signatures.map(([, value]) => {
    const bytes = new Uint8Array(32);
    for (let index = 0; index < bytes.length; index++) bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
    return crypto.subtle.verify('HMAC', key, bytes, message);
  }));
  return matches.includes(true);
}
