import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkoutIdempotencyKey} from './checkoutProviderContract.ts';
import type {CheckoutProviderAdapter, NormalizedPaymentEvent, VerifiedPaymentEvent} from './checkoutProviderContract.ts';
import {createOrderFromHold, reduceOrder} from './orderContract.ts';

type AssertFalse<T extends false> = T;
type _UnsignedPayloadIsNotVerified = AssertFalse<NormalizedPaymentEvent extends VerifiedPaymentEvent ? true : false>;

type FakeNotification = Readonly<{
  payload?: NormalizedPaymentEvent;
  fixtureSignature?: 'valid-test-signature';
  success?: boolean;
}>;

function makeTestAdapter(): CheckoutProviderAdapter<FakeNotification> {
  const sessions = new Map<string, {providerReference: string; checkoutUrl: string}>();
  return {
    async createCheckout(_order, key) {
      const existing = sessions.get(key);
      if (existing) return existing;
      const id = sessions.size + 1;
      const created = {providerReference: `test-session-${id}`, checkoutUrl: `https://checkout.example.test/${id}`};
      sessions.set(key, created);
      return created;
    },
    async verifyPaymentEvent({payload, fixtureSignature}) {
      // Test-only trust simulation. This does not implement signature verification.
      if (!payload || fixtureSignature !== 'valid-test-signature') return null;
      return Object.freeze({...payload}) as VerifiedPaymentEvent;
    },
  };
}

function orderFixture(orderId: string) {
  return createOrderFromHold({
    orderId, expectedEventId: 'event-a', expectedCurrency: 'PLN', nowMs: 0,
    hold: {
      id: 'hold-a', eventId: 'event-a', status: 'active', expiresAt: '2035-01-01T12:00:00.000Z',
      version: 1, currency: 'PLN', subtotalMinor: 15099,
      items: [{seatId: 'seat-a', ticketTypeId: 'adult', priceMinor: 15099}],
    },
  });
}

async function checkCheckoutAdapter<Notification>(
  adapter: CheckoutProviderAdapter<Notification>,
  notifications: {verified: Notification; unsigned: Notification; unknown: Notification},
) {
  const order = orderFixture('order-a');
  const key = checkoutIdempotencyKey(order);
  const first = await adapter.createCheckout(order, key);
  const retryOrder = {...order};
  const retryKey = checkoutIdempotencyKey(retryOrder);
  assert.equal(retryKey, key);
  assert.ok(first.providerReference);
  assert.equal(new URL(first.checkoutUrl).protocol, 'https:');
  assert.equal((await adapter.createCheckout(retryOrder, retryKey)).providerReference, first.providerReference);
  const otherOrder = orderFixture('order-b');
  const otherKey = checkoutIdempotencyKey(otherOrder);
  assert.notEqual(otherKey, key);
  assert.notEqual((await adapter.createCheckout(otherOrder, otherKey)).providerReference, first.providerReference);

  assert.equal(await adapter.verifyPaymentEvent(notifications.unsigned), null);
  assert.equal(await adapter.verifyPaymentEvent(notifications.unknown), null);
  const event = await adapter.verifyPaymentEvent(notifications.verified);
  assert.ok(event);
  assert.equal(event.orderId, order.id);
  const result = reduceOrder(order, {type: 'payment', event, processedEventKeys: new Set()}, 1000);
  assert.equal(result.order.status, 'paid');
  assert.equal(result.reservationEffect, 'confirm');
}

test('test-only adapter conforms to checkout retry and verified notification contracts', async () => {
  const payload = {
    providerId: 'fixture', providerEventId: 'test-event-a', orderId: 'order-a',
    kind: 'paid', amountMinor: 15099, currency: 'PLN',
  } as const;
  await checkCheckoutAdapter(makeTestAdapter(), {
    verified: {payload, fixtureSignature: 'valid-test-signature'},
    unsigned: {payload, success: true},
    unknown: {fixtureSignature: 'valid-test-signature'},
  });
});
