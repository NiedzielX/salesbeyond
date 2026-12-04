import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {SeatHold} from '../integrations/seatHoldClient.ts';
import type {VerifiedPaymentEvent} from './checkoutProviderContract.ts';
import {createOrderFromHold, decideOrderIdempotency, orderSnapshotFingerprint, reduceOrder} from './orderContract.ts';
import type {OrderState} from './orderContract.ts';

const deadline = Date.parse('2035-01-01T12:02:00.000Z');
const beforeDeadline = deadline - 1;

function hold(patch: Partial<SeatHold> = {}): SeatHold {
  return {
    id: 'ec0eed6a-21e7-4c8d-b134-bf7e379f1971',
    eventId: 'event-a',
    status: 'active',
    expiresAt: new Date(deadline).toISOString(),
    version: 7,
    currency: 'PLN',
    subtotalMinor: 15099,
    items: [
      {
        seatId: 'bay-2', priceMinor: 10599, ticketTypeId: 'accessible',
        kind: 'wheelchair_bay', pairId: 'pair-2', pairedSeatId: 'companion-2',
      },
      {
        seatId: 'companion-2', priceMinor: 4500,
        kind: 'companion_seat', pairId: 'pair-2', pairedSeatId: 'bay-2',
      },
    ],
    ...patch,
  };
}

function create(source = hold(), patch: Partial<Parameters<typeof createOrderFromHold>[0]> = {}) {
  return createOrderFromHold({
    orderId: 'order-a', hold: source, expectedEventId: 'event-a', expectedCurrency: 'PLN',
    nowMs: beforeDeadline, ...patch,
  });
}

test('creates an immutable ordered snapshot of the exact hold, including accessibility and optional ticket type', () => {
  const source = {
    ...hold(),
    quoteToken: 'omitted-token',
    items: hold().items.map(item => ({...item, unmodeledField: {value: 'omitted'}})),
  };
  const expected = hold();
  const order = create(source);
  source.version++;
  source.subtotalMinor++;
  source.items[0].priceMinor++;
  source.items[0].pairedSeatId = 'changed';
  source.items[0].ticketTypeId = 'changed';
  source.items.reverse();
  source.items.pop();
  assert.deepEqual(order, {
    id: 'order-a', status: 'pending_payment', reservationDeadlineMs: deadline,
    snapshot: {
      eventId: expected.eventId,
      holdId: expected.id,
      version: expected.version,
      currency: expected.currency,
      subtotalMinor: expected.subtotalMinor,
      items: expected.items,
    },
  });
  assert.ok(Object.isFrozen(order));
  assert.ok(Object.isFrozen(order.snapshot));
  assert.ok(Object.isFrozen(order.snapshot.items));
  assert.ok(order.snapshot.items.every(Object.isFrozen));
});

test('accepts exact minor units at the safe integer limit and rejects an unsafe running total', () => {
  const subtotalMinor = Number.MAX_SAFE_INTEGER;
  const items = [{seatId: 'one', priceMinor: subtotalMinor - 1}, {seatId: 'two', priceMinor: 1}];
  assert.equal(create(hold({subtotalMinor, items})).snapshot.subtotalMinor, subtotalMinor);
  items[1].priceMinor++;
  assert.throws(() => create(hold({subtotalMinor, items})), RangeError);
});

test('rejects invalid status, event, deadline, currency, version, seat set, and subtotal', () => {
  const invalidHolds: [string, Partial<SeatHold>][] = [
    ['released', {status: 'released'}],
    ['expired', {status: 'expired'}],
    ['foreign event', {eventId: 'event-b'}],
    ['invalid expiry', {expiresAt: 'invalid'}],
    ['past expiry', {expiresAt: new Date(beforeDeadline - 1).toISOString()}],
    ['currency mismatch', {currency: 'EUR'}],
    ['invalid currency', {currency: 'pln'}],
    ['zero version', {version: 0}],
    ['fractional version', {version: 1.5}],
    ['unsafe version', {version: Number.MAX_SAFE_INTEGER + 1}],
    ['empty items', {items: []}],
    ['duplicate seats', {items: [hold().items[0], hold().items[0]], subtotalMinor: 21198}],
    ['subtotal mismatch', {subtotalMinor: 15100}],
  ];
  for (const [description, patch] of invalidHolds) {
    assert.throws(() => create(hold(patch)), RangeError, description);
  }
  assert.throws(() => create(hold(), {nowMs: deadline}), RangeError);
  assert.throws(() => create(hold(), {nowMs: NaN}), RangeError);
});

test('rejects negative, fractional and unsafe minor units on both items and subtotal', () => {
  for (const amount of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN]) {
    assert.throws(() => create(hold({subtotalMinor: amount})), RangeError, `subtotal ${amount}`);
    assert.throws(() => create(hold({items: [{seatId: 'one', priceMinor: amount}]})), RangeError, `item ${amount}`);
  }
});

test('looks up by session, event and request key, then compares the independent snapshot fingerprint', () => {
  const original = create();
  const records = new Map<string, {orderId: string; fingerprint: string}>();
  const first = decideOrderIdempotency(records, 'session:a', 'key-a', original.snapshot);
  assert.ok(first.outcome === 'create');
  records.set(first.lookupKey, {orderId: original.id, fingerprint: first.fingerprint});

  const retry = create(hold(), {orderId: 'new-candidate-id'});
  assert.deepEqual(decideOrderIdempotency(records, 'session:a', 'key-a', retry.snapshot), {
    outcome: 'replay', orderId: original.id,
  });
  const items = hold().items;
  const variants = [
    create(hold({id: '7861a60a-75d3-4f29-ae5a-dee828398c46'})),
    create(hold({version: 8})),
    create(hold({currency: 'EUR'}), {expectedCurrency: 'EUR'}),
    create(hold({subtotalMinor: 15100, items: [{...items[0], priceMinor: 10600}, items[1]]})),
    create(hold({items: [{...items[0], priceMinor: 10600}, {...items[1], priceMinor: 4499}]})),
    create(hold({items: [{...items[0], ticketTypeId: 'adult'}, items[1]]})),
    create(hold({items: [{...items[0], seatId: 'bay-3'}, items[1]]})),
    create(hold({items: [{...items[0], pairId: 'pair-3'}, items[1]]})),
    create(hold({items: [{...items[0], pairedSeatId: 'companion-3'}, items[1]]})),
    create(hold({items: [items[1], items[0]]})),
  ];
  for (const {snapshot} of variants) {
    assert.deepEqual(decideOrderIdempotency(records, 'session:a', 'key-a', snapshot), {outcome: 'conflict'});
  }
  const otherEvent = create(hold({eventId: 'event-b'}), {expectedEventId: 'event-b'});
  const scopes = [
    decideOrderIdempotency(records, 'session:b', 'key-a', original.snapshot),
    decideOrderIdempotency(records, 'session:a', 'key-b', original.snapshot),
    decideOrderIdempotency(records, 'session:a', 'key-a', otherEvent.snapshot),
  ];
  assert.ok(scopes.every(decision => decision.outcome === 'create' && decision.lookupKey !== first.lookupKey));

  const separatorsA = decideOrderIdempotency(records, 'session:', 'key', create(hold(), {
    hold: hold({eventId: 'x'}), expectedEventId: 'x',
  }).snapshot);
  const separatorsB = decideOrderIdempotency(records, 'session', 'key', create(hold(), {
    hold: hold({eventId: ':x'}), expectedEventId: ':x',
  }).snapshot);
  assert.ok(separatorsA.outcome === 'create' && separatorsB.outcome === 'create');
  assert.notEqual(separatorsA.lookupKey, separatorsB.lookupKey);
});

test('canonicalizes the item properties without sorting the items or incorporating the clock', () => {
  const [bay, companion] = hold().items;
  const reorderedFields = {
    pairedSeatId: bay.pairedSeatId,
    pairId: bay.pairId,
    kind: bay.kind,
    ticketTypeId: bay.ticketTypeId,
    priceMinor: bay.priceMinor,
    seatId: bay.seatId,
  };
  assert.equal(
    orderSnapshotFingerprint(create().snapshot),
    orderSnapshotFingerprint(create(hold({items: [reorderedFields, companion]}), {nowMs: deadline - 2000}).snapshot),
  );
});

const eventKeys = new Set<string>();
type PaymentKind = VerifiedPaymentEvent['kind'];
type OrderAction = Parameters<typeof reduceOrder>[1];
type PaymentPatch = Partial<{
  providerId: string; providerEventId: string; orderId: string; amountMinor: number; currency: string;
}>;

function payment(kind: PaymentKind, patch: PaymentPatch = {}): OrderAction {
  const details = kind === 'paid' ? {kind, amountMinor: 15099, currency: 'PLN'} : {kind};
  // Test fixture only. A runtime adapter must verify the provider notification first.
  const event = {
    providerId: 'test-provider', providerEventId: kind, orderId: 'order-a', ...details, ...patch,
  } as VerifiedPaymentEvent;
  return {type: 'payment', event, processedEventKeys: eventKeys};
}

test('applies the transition table at the deadline and leaves terminal outcomes stable', () => {
  const cases: [OrderState['status'], OrderAction, number, OrderState['status'], string][] = [
    ['pending_payment', payment('paid'), beforeDeadline, 'paid', 'confirm'],
    ['pending_payment', payment('paid'), deadline, 'review_required', 'release'],
    ['pending_payment', payment('paid'), deadline + 1, 'review_required', 'release'],
    ['pending_payment', payment('failed'), beforeDeadline, 'failed', 'release'],
    ['pending_payment', payment('failed'), deadline, 'expired', 'release'],
    ['pending_payment', {type: 'cancel'}, beforeDeadline, 'cancelled', 'release'],
    ['pending_payment', {type: 'cancel'}, deadline, 'expired', 'release'],
    ['pending_payment', {type: 'expire'}, beforeDeadline, 'pending_payment', 'none'],
    ['pending_payment', {type: 'expire'}, deadline, 'expired', 'release'],
    ['pending_payment', payment('refund_notice'), beforeDeadline, 'pending_payment', 'none'],
    ['paid', payment('paid'), deadline, 'paid', 'none'],
    ['paid', payment('failed'), deadline, 'paid', 'none'],
    ['paid', payment('refund_notice'), deadline, 'paid', 'none'],
    ['paid', {type: 'cancel'}, deadline, 'paid', 'none'],
    ['paid', {type: 'expire'}, deadline, 'paid', 'none'],
    ['failed', payment('paid'), beforeDeadline, 'review_required', 'none'],
    ['failed', payment('paid'), deadline, 'review_required', 'none'],
    ['failed', payment('failed'), beforeDeadline, 'failed', 'none'],
    ['failed', {type: 'cancel'}, beforeDeadline, 'failed', 'none'],
    ['cancelled', {type: 'cancel'}, beforeDeadline, 'cancelled', 'none'],
    ['cancelled', payment('paid'), beforeDeadline, 'review_required', 'none'],
    ['cancelled', payment('failed'), deadline, 'cancelled', 'none'],
    ['expired', {type: 'expire'}, deadline, 'expired', 'none'],
    ['expired', payment('paid'), deadline, 'review_required', 'none'],
    ['expired', payment('failed'), deadline, 'expired', 'none'],
    ['review_required', payment('paid'), deadline, 'review_required', 'none'],
    ['review_required', payment('refund_notice'), deadline, 'review_required', 'none'],
  ];
  for (const [from, action, nowMs, to, effect] of cases) {
    const order = {...create(), status: from};
    const result = reduceOrder(order, action, nowMs);
    assert.equal(result.order.status, to, `${from} + ${JSON.stringify(action)} @ ${nowMs}`);
    assert.equal(result.reservationEffect, effect);
    if (from === to) {
      assert.equal(result.outcome, 'unchanged');
      assert.strictEqual(result.order, order);
    } else {
      assert.equal(result.outcome, 'transitioned');
      assert.strictEqual(result.order.snapshot, order.snapshot);
      assert.equal(order.status, from);
    }
  }
});

test('sends payments with a mismatched minor-unit amount or currency to review without confirmation', () => {
  const order = create();
  const mismatches = [{amountMinor: 15098}, {amountMinor: 15100}, {currency: 'EUR'}];
  for (const mismatch of mismatches) {
    const result = reduceOrder(order, payment('paid', mismatch), beforeDeadline);
    assert.equal(result.order.status, 'review_required');
    assert.equal(result.reservationEffect, 'release');
    const laterMatch = reduceOrder(result.order, payment('paid', {providerEventId: 'corrected'}), beforeDeadline);
    assert.equal(laterMatch.order.status, 'review_required');
    assert.equal(laterMatch.reservationEffect, 'none');
  }
});

test('consumes event identities once globally and records new terminal no-ops without repeating effects', () => {
  const order = create();
  const receipt = reduceOrder(order, payment('paid'), beforeDeadline);
  assert.ok(receipt.processedEventKey);
  assert.equal(receipt.reservationEffect, 'confirm');
  const processedEventKeys = new Set([receipt.processedEventKey]);
  const paid = payment('paid');
  assert.ok(paid.type === 'payment');
  assert.deepEqual(reduceOrder(receipt.order, {...paid, processedEventKeys}, deadline), {
    outcome: 'duplicate_event', order: receipt.order, reservationEffect: 'none',
  });

  const sameKind = reduceOrder(receipt.order, payment('paid', {providerEventId: 'distinct-event'}), deadline);
  assert.ok(sameKind.processedEventKey && sameKind.processedEventKey !== receipt.processedEventKey);
  assert.equal(sameKind.outcome, 'unchanged');
  assert.equal(sameKind.reservationEffect, 'none');
  const differentProvider = payment('paid', {providerId: 'other-provider'});
  assert.ok(differentProvider.type === 'payment');
  const independent = reduceOrder(receipt.order, {...differentProvider, processedEventKeys}, deadline);
  assert.equal(independent.outcome, 'unchanged');
  assert.ok(independent.processedEventKey && independent.processedEventKey !== receipt.processedEventKey);

  assert.deepEqual(reduceOrder(order, payment('paid', {orderId: 'unknown-order'}), beforeDeadline), {
    outcome: 'order_mismatch', order, reservationEffect: 'none',
  });
  const otherOrder = create(hold(), {orderId: 'other-order'});
  assert.deepEqual(reduceOrder(otherOrder, {...paid, event: {...paid.event, orderId: otherOrder.id}, processedEventKeys}, beforeDeadline), {
    outcome: 'duplicate_event', order: otherOrder, reservationEffect: 'none',
  });
});
