import type {BuyerOrderSummary, BuyerTicketOrder} from '../domain/buyerOrders.ts';
import {isBuyerOrdersTimestamp, type BuyerOrdersCursor} from '../domain/buyerOrdersCursor.ts';
import type {CheckoutStatus} from '../domain/checkout.ts';
import type {HoldItem} from '../integrations/seatHoldClient.ts';
import {isId, isRecord, isServiceKey, isUuid} from './checkoutStore.ts';

export type BuyerOrdersStore = {
  list: (eventId: string, owner: string, before: BuyerOrdersCursor | null) => Promise<BuyerOrderSummary[]>;
  get: (eventId: string, owner: string, id: string) => Promise<BuyerTicketOrder | null>;
};

export const buyerOrdersPageSize = 5;
const statuses: ReadonlySet<unknown> = new Set<CheckoutStatus>([
  'creating_checkout', 'checkout_unknown', 'pending_payment', 'paid',
  'failed', 'cancelled', 'expired', 'review_required',
]);

function isMinorAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function invalidResult(): never {
  throw new Error('Invalid buyer orders database result');
}

function readCommon(value: Record<string, unknown>, eventId: string) {
  const {id, status, currency, subtotalMinor} = value;
  if (!isUuid(id) || id !== id.toLowerCase() || value.eventId !== eventId || !statuses.has(status)
    || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) || !isMinorAmount(subtotalMinor)) invalidResult();
  return {id, eventId, status: status as CheckoutStatus, currency, subtotalMinor};
}

function isItemCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
}

function readSummary(value: unknown, eventId: string): BuyerOrderSummary {
  if (!isRecord(value) || !isBuyerOrdersTimestamp(value.createdAt) || !isItemCount(value.itemCount)) invalidResult();
  return {...readCommon(value, eventId), createdAt: value.createdAt, itemCount: value.itemCount};
}

function readItem(value: unknown): HoldItem {
  if (!isRecord(value)) invalidResult();
  const {seatId, ticketTypeId, priceMinor, kind, pairId, pairedSeatId} = value;
  if (!isId(seatId) || !isId(ticketTypeId) || !isMinorAmount(priceMinor)) invalidResult();
  const item = {seatId, ticketTypeId, priceMinor};
  if (kind === undefined) return item;
  if (kind === 'seat') return {...item, kind};
  if ((kind === 'wheelchair_bay' || kind === 'companion_seat') && isId(pairId) && isId(pairedSeatId)
    && pairedSeatId !== seatId) return {...item, kind, pairId, pairedSeatId};
  return invalidResult();
}

function readOrder(value: unknown, eventId: string, expectedId: string): BuyerTicketOrder | null {
  if (value === null) return null;
  if (!isRecord(value) || value.id !== expectedId || !Array.isArray(value.items) || !isItemCount(value.items.length)) {
    invalidResult();
  }
  const order = readCommon(value, eventId);
  const items = value.items.map(readItem);
  if (new Set(items.map(item => item.seatId)).size !== items.length
    || items.reduce((sum, item) => sum + BigInt(item.priceMinor), 0n) !== BigInt(order.subtotalMinor)) invalidResult();
  return {...order, items};
}

/** The history runtime can call only the two SELECT-only RPCs. */
export function createSupabaseBuyerOrdersStore(config: {
  url: string; serviceKey: string; fetcher?: typeof fetch;
}): BuyerOrdersStore {
  const url = new URL(config.url);
  if (url.protocol !== 'https:' || !/^[-a-z0-9]+\.supabase\.co$/i.test(url.hostname)
    || url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || !isServiceKey(config.serviceKey)) throw new Error('Invalid buyer orders database configuration');
  const fetcher = config.fetcher ?? fetch;
  const headers = new Headers({'Content-Type': 'application/json', apikey: config.serviceKey});
  if (!config.serviceKey.startsWith('sb_secret_')) headers.set('Authorization', `Bearer ${config.serviceKey}`);
  async function rpc(op: 'list' | 'get', body: Record<string, unknown>) {
    const response = await fetcher(new URL(`/rest/v1/rpc/sb_buyer_orders_${op}`, url), {
      method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Buyer orders database request failed');
    const result: unknown = await response.json();
    if (!isRecord(result) || result.ok !== true) invalidResult();
    return result;
  }
  return {
    list: async (eventId, owner, before) => {
      const {orders} = await rpc('list', {
        p_event_id: eventId, p_session_hash: owner, p_before_at: before?.at ?? null, p_before_id: before?.id ?? null,
      });
      if (!Array.isArray(orders) || orders.length > buyerOrdersPageSize + 1) invalidResult();
      return orders.map(order => readSummary(order, eventId));
    },
    get: async (eventId, owner, id) => {
      const {order} = await rpc('get', {p_event_id: eventId, p_session_hash: owner, p_order_id: id});
      return readOrder(order, eventId, id);
    },
  };
}
