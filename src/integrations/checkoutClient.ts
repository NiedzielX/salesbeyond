import type {CheckoutOrder, CheckoutStatus, StartCheckout} from '../domain/checkout.ts';
import type {HoldItem} from './seatHoldClient.ts';

export type CheckoutAvailability =
  | {configured: true; mode: 'sandbox'}
  | {configured: false; mode: 'unavailable'};

export class CheckoutClientError extends Error {
  readonly code: string;
  readonly status: number | null;

  constructor(code: string, status: number | null = null) {
    super(code);
    this.code = code;
    this.status = status;
    this.name = 'CheckoutClientError';
  }
}

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;
type RecordValue = Record<string, unknown>;

const orderStatuses = new Set<CheckoutStatus>([
  'creating_checkout', 'checkout_unknown', 'pending_payment', 'paid',
  'failed', 'cancelled', 'expired', 'review_required',
]);
const object = (value: unknown): value is RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const safeId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const minorAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export const isCheckoutId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function invalidResponse(): never {
  throw new CheckoutClientError('invalid_response');
}

function stripeUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('https://checkout.stripe.com/')) invalidResponse();
  let url: URL;
  try { url = new URL(value); }
  catch { invalidResponse(); }
  if (url.origin !== 'https://checkout.stripe.com' || url.username || url.password) invalidResponse();
  return url.href;
}

function readItem(value: unknown): HoldItem {
  if (!object(value) || !safeId(value.seatId) || !minorAmount(value.priceMinor) ||
      !safeId(value.ticketTypeId)) invalidResponse();
  const {seatId, priceMinor, ticketTypeId, kind, pairId, pairedSeatId} = value;
  if (kind === 'wheelchair_bay' || kind === 'companion_seat') {
    if (!safeId(pairId) || !safeId(pairedSeatId) || pairedSeatId === seatId) invalidResponse();
    return {seatId, priceMinor, ticketTypeId, kind, pairId, pairedSeatId};
  }
  if ((kind !== undefined && kind !== 'seat') || pairId !== undefined || pairedSeatId !== undefined) invalidResponse();
  return {seatId, priceMinor, ticketTypeId, ...(kind === 'seat' ? {kind} : {})};
}

function readOrder(value: unknown, expected: {eventId: string; orderId?: string; holdId?: string}): CheckoutOrder {
  if (!object(value) || !isCheckoutId(value.id) || !isCheckoutId(value.holdId) ||
      !safeId(value.eventId) || value.eventId !== expected.eventId ||
      (expected.orderId !== undefined && value.id !== expected.orderId) ||
      (expected.holdId !== undefined && value.holdId !== expected.holdId) ||
      !orderStatuses.has(value.status as CheckoutStatus) ||
      typeof value.currency !== 'string' || !/^[A-Z]{3}$/.test(value.currency) ||
      !minorAmount(value.subtotalMinor) ||
      !Array.isArray(value.items) || value.items.length < 1 || value.items.length > 10) invalidResponse();
  const status = value.status as CheckoutStatus;
  const expiresAt = value.expiresAt;
  if (expiresAt !== null && (typeof expiresAt !== 'string' || !Number.isFinite(Date.parse(expiresAt)))) invalidResponse();
  if ((status === 'pending_payment' || status === 'paid') && expiresAt === null) invalidResponse();
  if (value.checkoutUrl !== undefined && status !== 'pending_payment') invalidResponse();

  const items = value.items.map(readItem);
  if (new Set(items.map(item => item.seatId)).size !== items.length ||
      items.reduce((total, item) => total + BigInt(item.priceMinor), 0n) !== BigInt(value.subtotalMinor)) invalidResponse();

  return {
    id: value.id, eventId: value.eventId, holdId: value.holdId, status,
    currency: value.currency, subtotalMinor: value.subtotalMinor, items, expiresAt,
    ...(value.checkoutUrl === undefined ? {} : {checkoutUrl: stripeUrl(value.checkoutUrl)}),
  };
}

export function createCheckoutClient(fetcher: Fetcher = fetch) {
  async function request(op: string, params: Record<string, string>, signal: AbortSignal, body?: object) {
    const query = new URLSearchParams({op, ...params});
    let response: Response;
    try {
      response = await fetcher(`/api/checkout?${query}`, {
        method: body ? 'POST' : 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal,
        ...(body ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {}),
      });
    } catch {
      throw new CheckoutClientError('network_error');
    }
    let value: unknown;
    try { value = await response.json(); }
    catch { invalidResponse(); }
    if (!object(value)) invalidResponse();
    if (!response.ok && value.ok === false && object(value.error) &&
        typeof value.error.code === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(value.error.code)) {
      throw new CheckoutClientError(value.error.code, response.status);
    }
    if (!response.ok || value.ok !== true) invalidResponse();
    return value;
  }

  return {
    async status(signal: AbortSignal): Promise<CheckoutAvailability> {
      const value = await request('status', {}, signal);
      if (value.configured === true && value.mode === 'sandbox') return {configured: true, mode: 'sandbox'};
      if (value.configured === false && value.mode === 'unavailable') return {configured: false, mode: 'unavailable'};
      return invalidResponse();
    },
    async current(eventId: string, signal: AbortSignal) {
      const value = await request('current', {eventId}, signal);
      return value.order === null ? null : readOrder(value.order, {eventId});
    },
    async get(eventId: string, orderId: string, signal: AbortSignal) {
      if (!isCheckoutId(orderId)) throw new CheckoutClientError('invalid_request');
      const id = orderId.toLowerCase();
      const value = await request('get', {orderId: id}, signal);
      return readOrder(value.order, {eventId, orderId: id});
    },
    async start(input: StartCheckout, signal: AbortSignal) {
      if (!safeId(input.eventId) || !isCheckoutId(input.holdId) || !safeId(input.idempotencyKey)) {
        throw new CheckoutClientError('invalid_request');
      }
      const {eventId, holdId, idempotencyKey} = input;
      const value = await request('start', {}, signal, {eventId, holdId, idempotencyKey});
      return readOrder(value.order, {eventId, holdId});
    },
    async cancel(eventId: string, orderId: string, signal: AbortSignal) {
      if (!isCheckoutId(orderId)) throw new CheckoutClientError('invalid_request');
      const value = await request('cancel', {}, signal, {orderId});
      return readOrder(value.order, {eventId, orderId});
    },
  };
}
