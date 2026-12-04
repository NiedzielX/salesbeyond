import type {CheckoutOrder, CheckoutStatus, StartCheckout} from '../domain/checkout.ts';
import {createOrderFromHold} from '../domain/orderContract.ts';
import type {HoldItem} from '../integrations/seatHoldClient.ts';

export type InternalOrder = Omit<CheckoutOrder, 'checkoutUrl'> & {
  checkoutUrl: string | null;
  version: number;
  holdExpiresAt: string;
  providerReference: string | null;
  firstAttemptAt: string;
  requestedExpiresAt: number;
};

export type CheckoutResult = {ok: true; order: InternalOrder | null} | {ok: false; code: string};
export type CheckoutFailure = 'checkout_unknown' | 'failed' | 'review_required';
export type ProviderPayment = {
  eventId: string;
  reference: string;
  orderId: string;
} & ({kind: 'paid'; amountMinor: number; currency: string} | {kind: 'failed'; amountMinor: null; currency: null});

export type CheckoutStore = {
  begin: (input: StartCheckout, owner: string) => Promise<CheckoutResult>;
  attach: (id: string, owner: string, reference: string, checkoutUrl: string, expiresAt: number) => Promise<CheckoutResult>;
  get: (id: string, owner: string) => Promise<CheckoutResult>;
  current: (eventId: string, owner: string) => Promise<CheckoutResult>;
  fail: (id: string, owner: string, status: CheckoutFailure, code: string) => Promise<CheckoutResult>;
  close: (id: string, owner: string, reference: string, status: 'cancelled' | 'expired' | 'failed') => Promise<CheckoutResult>;
  apply: (payment: ProviderPayment) => Promise<CheckoutResult>;
  consumeRate: (key: string) => Promise<boolean>;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function isTestSessionId(value: unknown): value is string {
  return typeof value === 'string' && /^cs_test_[A-Za-z0-9]{1,200}$/.test(value);
}
const statuses: ReadonlySet<string> = new Set<CheckoutStatus>([
  'creating_checkout', 'checkout_unknown', 'pending_payment', 'paid',
  'failed', 'cancelled', 'expired', 'review_required',
]);

function snapshotItem(value: unknown): HoldItem {
  if (!isRecord(value) || !isId(value.seatId) || !isId(value.ticketTypeId)
    || typeof value.priceMinor !== 'number' || !Number.isSafeInteger(value.priceMinor) || value.priceMinor < 0) {
    throw new Error('Invalid checkout item');
  }
  const item = {seatId: value.seatId, ticketTypeId: value.ticketTypeId, priceMinor: value.priceMinor};
  if (value.kind === undefined) return item;
  if (value.kind === 'seat') return {...item, kind: 'seat'};
  if ((value.kind === 'wheelchair_bay' || value.kind === 'companion_seat')
    && isId(value.pairId) && isId(value.pairedSeatId)) {
    return {...item, kind: value.kind, pairId: value.pairId, pairedSeatId: value.pairedSeatId};
  }
  throw new Error('Invalid checkout accessibility metadata');
}

function readOrder(value: unknown): InternalOrder {
  if (!isRecord(value) || !isUuid(value.id) || !isId(value.eventId) || !isUuid(value.holdId)
    || typeof value.status !== 'string' || !statuses.has(value.status)
    || typeof value.currency !== 'string' || !/^[A-Z]{3}$/.test(value.currency)
    || typeof value.subtotalMinor !== 'number' || !Number.isSafeInteger(value.subtotalMinor) || value.subtotalMinor < 0
    || value.expiresAt !== null && (typeof value.expiresAt !== 'string' || !Number.isFinite(Date.parse(value.expiresAt)))
    || value.checkoutUrl != null && typeof value.checkoutUrl !== 'string'
    || value.providerReference !== null && !isTestSessionId(value.providerReference)
    || typeof value.version !== 'number' || typeof value.holdExpiresAt !== 'string'
    || typeof value.firstAttemptAt !== 'string' || !Number.isFinite(Date.parse(value.firstAttemptAt))
    || typeof value.requestedExpiresAt !== 'number' || !Number.isSafeInteger(value.requestedExpiresAt)
    || !Array.isArray(value.items) || value.items.length < 1 || value.items.length > 10) {
    throw new Error('Invalid checkout order');
  }
  const {snapshot} = createOrderFromHold({
    orderId: value.id, expectedEventId: value.eventId, expectedCurrency: value.currency,
    nowMs: Date.parse(value.firstAttemptAt),
    hold: {
      id: value.holdId, eventId: value.eventId, status: 'active', version: value.version,
      expiresAt: value.holdExpiresAt, currency: value.currency,
      subtotalMinor: value.subtotalMinor, items: value.items.map(snapshotItem),
    },
  });
  return {
    id: value.id, eventId: value.eventId, holdId: value.holdId, status: value.status as CheckoutStatus,
    currency: value.currency, subtotalMinor: value.subtotalMinor, items: snapshot.items, expiresAt: value.expiresAt,
    checkoutUrl: value.checkoutUrl ?? null, providerReference: value.providerReference,
    version: value.version, holdExpiresAt: value.holdExpiresAt, firstAttemptAt: value.firstAttemptAt, requestedExpiresAt: value.requestedExpiresAt,
  };
}

export function isServiceKey(key: string): boolean {
  if (/^sb_secret_[A-Za-z0-9_-]+$/.test(key)) return true;
  const jwt = /^[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$/.exec(key);
  if (!jwt) return false;
  try {
    // Configuration check. Supabase authenticates the token and authorizes the role.
    const claims: unknown = JSON.parse(atob(jwt[1].replace(/-/g, '+').replace(/_/g, '/')));
    return isRecord(claims) && claims.role === 'service_role';
  } catch {
    return false;
  }
}

/** Service-role transport. Only the narrow public wrappers are addressed here. */
export function createSupabaseCheckoutStore(config: {url: string; serviceKey: string; fetcher?: typeof fetch}): CheckoutStore {
  const url = new URL(config.url);
  if (url.protocol !== 'https:' || !/^[-a-z0-9]+\.supabase\.co$/i.test(url.hostname)
    || url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || !isServiceKey(config.serviceKey)) {
    throw new Error('Invalid checkout database configuration');
  }
  const fetcher = config.fetcher ?? fetch;
  const headers = new Headers({'Content-Type': 'application/json', apikey: config.serviceKey});
  // Legacy JWT service_role keys need the Authorization header. New secret API keys use apikey alone.
  if (!config.serviceKey.startsWith('sb_secret_')) headers.set('Authorization', `Bearer ${config.serviceKey}`);
  async function rpc(name: string, body: Record<string, unknown>): Promise<unknown> {
    const response = await fetcher(new URL(`/rest/v1/rpc/${name}`, url), {
      method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Checkout database request failed');
    return response.json();
  }
  async function orderRpc(name: string, body: Record<string, unknown>): Promise<CheckoutResult> {
    const result = await rpc(`sb_checkout_${name}`, body);
    if (isRecord(result)) {
      if (result.ok === true) return {ok: true, order: result.order === null ? null : readOrder(result.order)};
      if (result.ok === false && typeof result.code === 'string') return {ok: false, code: result.code};
    }
    throw new Error('Invalid checkout database result');
  }
  const ownerArgs = (id: string, owner: string) => ({p_order_id: id, p_session_hash: owner});
  return {
    begin: (input, owner) => orderRpc('begin', {
      p_event_id: input.eventId, p_session_hash: owner, p_hold_id: input.holdId, p_idempotency_key: input.idempotencyKey,
    }),
    attach: (id, owner, reference, checkoutUrl, expiresAt) => orderRpc('attach', {
      ...ownerArgs(id, owner), p_provider_reference: reference, p_checkout_url: checkoutUrl, p_expires_at: expiresAt,
    }),
    get: (id, owner) => orderRpc('get', ownerArgs(id, owner)),
    current: (eventId, owner) => orderRpc('current', {p_event_id: eventId, p_session_hash: owner}),
    fail: (id, owner, status, code) => orderRpc('fail', {...ownerArgs(id, owner), p_status: status, p_error_code: code}),
    close: (id, owner, reference, status) => orderRpc('close', {
      ...ownerArgs(id, owner), p_provider_reference: reference, p_status: status,
    }),
    apply: payment => orderRpc('apply', {
      p_provider_event_id: payment.eventId, p_provider_reference: payment.reference, p_order_id: payment.orderId,
      p_kind: payment.kind, p_amount_minor: payment.amountMinor, p_currency: payment.currency,
    }),
    consumeRate: async key => {
      const result = await rpc('sb_consume_hold_request', {p_key: key, p_limit: 20});
      if (!isRecord(result) || result.ok !== true || typeof result.allowed !== 'boolean') {
        throw new Error('Invalid checkout quota result');
      }
      return result.allowed;
    },
  };
}
