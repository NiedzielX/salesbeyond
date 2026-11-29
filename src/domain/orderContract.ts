import type {HoldItem, SeatHold} from '../integrations/seatHoldClient.ts';
import type {VerifiedPaymentEvent} from './checkoutProviderContract.ts';

export type OrderSnapshot = Readonly<{
  eventId: string;
  holdId: string;
  version: number;
  currency: string;
  subtotalMinor: number;
  items: readonly Readonly<HoldItem>[];
}>;

type OrderStatus = 'pending_payment' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'review_required';

export type OrderState = Readonly<{
  id: string;
  snapshot: OrderSnapshot;
  reservationDeadlineMs: number;
  status: OrderStatus;
}>;

type HoldSource = Readonly<Omit<SeatHold, 'items'>> & {
  readonly items: readonly Readonly<HoldItem>[];
};

type OrderFromHoldInput = Readonly<{
  orderId: string;
  hold: HoldSource;
  expectedEventId: string;
  expectedCurrency: string;
  nowMs: number;
}>;

/**
 * The server supplies the authenticated owner's hold and an authoritative clock.
 * expectedCurrency comes from validated event configuration. The factory checks
 * its format and match against the hold currency.
 * C4b must reserve the whole group atomically through the reservation deadline.
 */
export function createOrderFromHold({
  orderId, hold, expectedEventId, expectedCurrency, nowMs,
}: OrderFromHoldInput): OrderState {
  const reservationDeadlineMs = Date.parse(hold.expiresAt);
  if (hold.status !== 'active' || !Number.isSafeInteger(nowMs)
      || !Number.isFinite(reservationDeadlineMs) || nowMs >= reservationDeadlineMs) {
    throw new RangeError('The hold must be active and unexpired.');
  }
  if (!orderId || !hold.id || !hold.eventId || hold.eventId !== expectedEventId) {
    throw new RangeError('The order, hold and expected event must be identified.');
  }
  if (!Number.isSafeInteger(hold.version) || hold.version < 1
      || !/^[A-Z]{3}$/.test(hold.currency) || hold.currency !== expectedCurrency) {
    throw new RangeError('The hold version or currency is invalid.');
  }
  if (!Number.isSafeInteger(hold.subtotalMinor) || hold.subtotalMinor < 0 || hold.items.length === 0) {
    throw new RangeError('The hold subtotal or item count is invalid.');
  }

  const seatIds = new Set<string>();
  let sum = 0;
  const items: Readonly<HoldItem>[] = [];
  for (const {seatId, priceMinor, ticketTypeId, kind, pairId, pairedSeatId} of hold.items) {
    if (!seatId || seatIds.has(seatId) || !Number.isSafeInteger(priceMinor) || priceMinor < 0) {
      throw new RangeError('The hold contains an invalid seat or item price.');
    }
    seatIds.add(seatId);
    sum += priceMinor;
    if (!Number.isSafeInteger(sum)) throw new RangeError('The total exceeds safe minor units.');
    items.push(Object.freeze({
      seatId,
      priceMinor,
      ...(ticketTypeId === undefined ? {} : {ticketTypeId}),
      ...(kind === undefined ? {} : {kind}),
      ...(pairId === undefined ? {} : {pairId}),
      ...(pairedSeatId === undefined ? {} : {pairedSeatId}),
    }));
  }
  if (sum !== hold.subtotalMinor) throw new RangeError('The hold subtotal does not match its items.');

  const snapshot = Object.freeze({
    eventId: hold.eventId,
    holdId: hold.id,
    version: hold.version,
    currency: hold.currency,
    subtotalMinor: hold.subtotalMinor,
    items: Object.freeze(items),
  });
  return Object.freeze({id: orderId, snapshot, reservationDeadlineMs, status: 'pending_payment'});
}

export function orderSnapshotFingerprint(snapshot: OrderSnapshot): string {
  return JSON.stringify([
    snapshot.holdId,
    snapshot.version,
    snapshot.currency,
    snapshot.subtotalMinor,
    snapshot.items.map(({seatId, ticketTypeId, priceMinor, kind, pairId, pairedSeatId}) =>
      [seatId, ticketTypeId, priceMinor, kind, pairId, pairedSeatId]),
  ]);
}

type OrderIdempotencyRecord = Readonly<{orderId: string; fingerprint: string}>;

type OrderIdempotencyDecision =
  | Readonly<{outcome: 'create'; lookupKey: string; fingerprint: string}>
  | Readonly<{outcome: 'replay'; orderId: string}>
  | Readonly<{outcome: 'conflict'}>;

/** Server-internal lookup. The authenticated session scope is never order data. */
export function decideOrderIdempotency(
  records: ReadonlyMap<string, OrderIdempotencyRecord>,
  trustedSessionScope: string,
  idempotencyKey: string,
  snapshot: OrderSnapshot,
): OrderIdempotencyDecision {
  const lookupKey = JSON.stringify([trustedSessionScope, snapshot.eventId, idempotencyKey]);
  const fingerprint = orderSnapshotFingerprint(snapshot);
  const record = records.get(lookupKey);
  if (!record) return {outcome: 'create', lookupKey, fingerprint};
  if (record.fingerprint === fingerprint) return {outcome: 'replay', orderId: record.orderId};
  return {outcome: 'conflict'};
}

type OrderAction =
  | Readonly<{type: 'cancel' | 'expire'}>
  | Readonly<{
    type: 'payment';
    event: VerifiedPaymentEvent;
    processedEventKeys: ReadonlySet<string>;
  }>;

type OrderTransition = Readonly<{
  outcome: 'transitioned' | 'unchanged' | 'duplicate_event' | 'order_mismatch';
  order: OrderState;
  reservationEffect: 'none' | 'confirm' | 'release';
  /** C4b must consume this key in the same transaction as any transition and effect. */
  processedEventKey?: string;
}>;

function targetStatus(order: OrderState, action: OrderAction, nowMs: number): OrderStatus {
  if (order.status === 'paid' || order.status === 'review_required') return order.status;

  const beforeDeadline = nowMs < order.reservationDeadlineMs;
  if (action.type === 'payment' && action.event.kind === 'paid') {
    const matchesSnapshot = action.event.amountMinor === order.snapshot.subtotalMinor
      && action.event.currency === order.snapshot.currency;
    return order.status === 'pending_payment' && beforeDeadline && matchesSnapshot ? 'paid' : 'review_required';
  }
  if (order.status !== 'pending_payment') return order.status;
  if (!beforeDeadline) return 'expired';
  if (action.type === 'cancel') return 'cancelled';
  if (action.type === 'payment' && action.event.kind === 'failed') return 'failed';
  return 'pending_payment';
}

/** nowMs is the trusted server decision time, including for late provider events. */
export function reduceOrder(order: OrderState, action: OrderAction, nowMs: number): OrderTransition {
  if (!Number.isSafeInteger(nowMs)) throw new RangeError('The order clock is invalid.');

  let processedEventKey: string | undefined;
  if (action.type === 'payment') {
    const {providerId, providerEventId, orderId} = action.event;
    if (orderId !== order.id) return {outcome: 'order_mismatch', order, reservationEffect: 'none'};
    processedEventKey = JSON.stringify([providerId, providerEventId]);
    if (action.processedEventKeys.has(processedEventKey)) {
      return {outcome: 'duplicate_event', order, reservationEffect: 'none'};
    }
  }

  const status = targetStatus(order, action, nowMs);
  const eventReceipt = processedEventKey === undefined ? {} : {processedEventKey};
  if (status === order.status) {
    return {outcome: 'unchanged', order, reservationEffect: 'none', ...eventReceipt};
  }

  const reservationEffect = order.status === 'pending_payment'
    ? status === 'paid' ? 'confirm' : 'release'
    : 'none';
  return {
    outcome: 'transitioned',
    order: Object.freeze({...order, status}),
    reservationEffect,
    ...eventReceipt,
  };
}
