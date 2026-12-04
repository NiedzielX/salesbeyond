import type {BuyerOrderPage, BuyerOrderSummary, BuyerTicketOrder} from '../domain/buyerOrders.ts';
import type {CheckoutStatus} from '../domain/checkout.ts';
import {decodeBuyerOrdersCursor, isBuyerOrdersTimestamp} from '../domain/buyerOrdersCursor.ts';
import type {HoldItem} from './seatHoldClient.ts';

export class BuyerOrdersClientError extends Error {
  readonly code: string;
  readonly status: number | null;

  constructor(code: string, status: number | null = null) {
    super(code);
    this.name = 'BuyerOrdersClientError';
    this.code = code;
    this.status = status;
  }
}

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;
type Obj = Record<string, unknown>;
const object = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
const safeId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const minor = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const statuses = new Set<CheckoutStatus>(['creating_checkout', 'checkout_unknown', 'pending_payment', 'paid', 'failed', 'cancelled', 'expired', 'review_required']);

function invalid(): never { throw new BuyerOrdersClientError('invalid_response'); }

function readSummary(value: unknown, eventId: string): BuyerOrderSummary {
  if (!object(value) || !uuid(value.id) || value.eventId !== eventId || !safeId(value.eventId) ||
      !statuses.has(value.status as CheckoutStatus) || !isBuyerOrdersTimestamp(value.createdAt) ||
      typeof value.currency !== 'string' || !/^[A-Z]{3}$/.test(value.currency) ||
      !minor(value.subtotalMinor) || !Number.isSafeInteger(value.itemCount) || Number(value.itemCount) < 1 || Number(value.itemCount) > 10) invalid();
  return {
    id: value.id.toLowerCase(), eventId: value.eventId, status: value.status as CheckoutStatus,
    createdAt: value.createdAt, currency: value.currency, subtotalMinor: value.subtotalMinor,
    itemCount: Number(value.itemCount),
  };
}

function readItem(value: unknown): HoldItem {
  if (!object(value) || !safeId(value.seatId) || !minor(value.priceMinor) || !safeId(value.ticketTypeId)) invalid();
  if (value.kind === undefined || value.kind === 'seat') {
    if (value.pairId !== undefined || value.pairedSeatId !== undefined) invalid();
    return {seatId: value.seatId, priceMinor: value.priceMinor, ticketTypeId: value.ticketTypeId, ...(value.kind === 'seat' ? {kind: 'seat'} : {})};
  }
  if ((value.kind !== 'wheelchair_bay' && value.kind !== 'companion_seat') || !safeId(value.pairId) || !safeId(value.pairedSeatId) || value.pairedSeatId === value.seatId) invalid();
  return {seatId: value.seatId, priceMinor: value.priceMinor, ticketTypeId: value.ticketTypeId, kind: value.kind, pairId: value.pairId, pairedSeatId: value.pairedSeatId};
}

function readTicketOrder(value: unknown, eventId: string, orderId: string): BuyerTicketOrder {
  if (!object(value) || !uuid(value.id) || value.id.toLowerCase() !== orderId || value.eventId !== eventId || !safeId(value.eventId) ||
      !statuses.has(value.status as CheckoutStatus) || typeof value.currency !== 'string' || !/^[A-Z]{3}$/.test(value.currency) ||
      !minor(value.subtotalMinor) || !Array.isArray(value.items) || value.items.length < 1 || value.items.length > 10) invalid();
  const items = value.items.map(readItem);
  if (new Set(items.map(item => item.seatId)).size !== items.length ||
      items.reduce((sum, item) => sum + BigInt(item.priceMinor), 0n) !== BigInt(value.subtotalMinor)) invalid();
  return {id: value.id.toLowerCase(), eventId: value.eventId, status: value.status as CheckoutStatus,
    currency: value.currency, subtotalMinor: value.subtotalMinor, items};
}

export function createBuyerOrdersClient(fetcher: Fetcher = fetch) {
  async function request(query: URLSearchParams, signal: AbortSignal) {
    let response: Response;
    try {
      response = await fetcher(`/api/orders?${query}`, {method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal});
    } catch { throw new BuyerOrdersClientError('network_error'); }
    let value: unknown;
    try { value = await response.json(); } catch { invalid(); }
    if (!object(value)) invalid();
    if (!response.ok && value.ok === false && object(value.error) && typeof value.error.code === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(value.error.code)) {
      throw new BuyerOrdersClientError(value.error.code, response.status);
    }
    if (!response.ok || value.ok !== true) invalid();
    return value;
  }

  return {
    async list(eventId: string, cursor: string | null, signal: AbortSignal): Promise<BuyerOrderPage> {
      if (!safeId(eventId) || (cursor !== null && (cursor.length > 256 || !decodeBuyerOrdersCursor(cursor)))) throw new BuyerOrdersClientError('invalid_request');
      const query = new URLSearchParams({op: 'list', eventId});
      if (cursor !== null) query.set('cursor', cursor);
      const value = await request(query, signal);
      if (!Array.isArray(value.orders) || value.orders.length > 5 || !(value.nextCursor === null || typeof value.nextCursor === 'string')) invalid();
      if (value.nextCursor !== null && (value.nextCursor.length > 256 || !decodeBuyerOrdersCursor(value.nextCursor))) invalid();
      const orders = value.orders.map(order => readSummary(order, eventId));
      if (new Set(orders.map(order => order.id)).size !== orders.length) invalid();
      return {orders, nextCursor: value.nextCursor as string | null};
    },
    async get(eventId: string, orderId: string, signal: AbortSignal): Promise<BuyerTicketOrder> {
      if (!safeId(eventId) || !uuid(orderId)) throw new BuyerOrdersClientError('invalid_request');
      const normalizedOrderId = orderId.toLowerCase();
      const value = await request(new URLSearchParams({op: 'get', eventId, orderId: normalizedOrderId}), signal);
      return readTicketOrder(value.order, eventId, normalizedOrderId);
    },
  };
}
