import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createCheckoutClient} from './checkoutClient.ts';
import type {CheckoutOrder} from '../domain/checkout.ts';

const eventId = 'enea-demo';
const id = '10000000-0000-4000-8000-000000000001';
const holdId = '20000000-0000-4000-8000-000000000001';
const stripe = 'https://checkout.stripe.com/c/pay/cs_test_checkout';
const order: CheckoutOrder = {
  id, holdId, eventId, status: 'pending_payment', expiresAt: '2026-11-29T21:00:00.000Z',
  currency: 'PLN', subtotalMinor: 10_037,
  items: [
    {seatId: 'A1-R1-S1', ticketTypeId: 'standard', priceMinor: 6000},
    {seatId: 'A1-R1-S2', ticketTypeId: 'reduced', priceMinor: 4037},
  ],
  checkoutUrl: stripe,
};
const signal = new AbortController().signal;
const json = (data: unknown, status = 200) => Response.json(data, {status});

test('checkout operations use same-origin credentials, no cache, and scoped request data', async () => {
  const calls: {query: URLSearchParams; init: RequestInit}[] = [];
  const client = createCheckoutClient(async (url, init) => {
    const [path, query] = url.split('?');
    assert.equal(path, '/api/checkout');
    const params = new URLSearchParams(query);
    calls.push({query: params, init});
    if (params.get('op') === 'status') return json({ok: true, configured: true, mode: 'sandbox'});
    if (params.get('op') === 'current') return json({ok: true, order: null});
    return json({ok: true, order: {...order, sessionHash: 'private-field-not-projected'}});
  });
  assert.deepEqual(await client.status(signal), {configured: true, mode: 'sandbox'});
  assert.equal(await client.current(eventId, signal), null);
  assert.deepEqual(await client.get(eventId, id, signal), order);
  assert.deepEqual(await client.start({eventId, holdId, idempotencyKey: holdId}, signal), order);
  assert.deepEqual(await client.cancel(eventId, id, signal), order);
  assert.deepEqual(calls.map(({query, init}) => [query.get('op'), init.method, query.get('eventId'), query.get('orderId')]), [
    ['status', 'GET', null, null], ['current', 'GET', eventId, null], ['get', 'GET', null, id],
    ['start', 'POST', null, null], ['cancel', 'POST', null, null],
  ]);
  assert.deepEqual(JSON.parse(String(calls[3].init.body)), {eventId, holdId, idempotencyKey: holdId});
  assert.deepEqual(JSON.parse(String(calls[4].init.body)), {orderId: id});
  for (const {init} of calls) {
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.equal(init.signal, signal);
  }
});

test('checkout rejects foreign responses, malformed IDs, unsafe amounts and wrong snapshots', async () => {
  const badOrder = [
    {...order, eventId: 'another-event'},
    {...order, id: holdId},
    {...order, holdId: '<bad>'},
    {...order, currency: 'pln'},
    {...order, subtotalMinor: order.subtotalMinor + 1},
    {...order, expiresAt: null},
    {...order, expiresAt: 'not a date'},
    {...order, status: 'succeeded'},
    {...order, items: [order.items[0], order.items[0]], subtotalMinor: 12_000},
    {...order, items: [{...order.items[0], ticketTypeId: ''}], subtotalMinor: 6000},
    {...order, items: [{...order.items[0], priceMinor: 1.23}], subtotalMinor: 1},
    {...order, items: [{...order.items[0], priceMinor: Number.MAX_SAFE_INTEGER + 1}], subtotalMinor: 6000},
    {...order, items: [{...order.items[0], kind: 'wheelchair_bay', pairId: 'pair'}], subtotalMinor: 6000},
  ];
  for (const bad of badOrder) {
    const client = createCheckoutClient(async () => json({ok: true, order: bad}));
    await assert.rejects(client.get(eventId, id, signal), {code: 'invalid_response'});
  }
  const allowed = createCheckoutClient(async () => json({ok: true, order}));
  await assert.rejects(allowed.start({eventId, holdId: id, idempotencyKey: id}, signal), {code: 'invalid_response'});
  await assert.rejects(allowed.cancel(eventId, holdId, signal), {code: 'invalid_response'});
});

test('checkout rejects links outside the exact Stripe Checkout origin or pending state', async () => {
  for (const checkoutUrl of [
    'http://checkout.stripe.com/c/pay/cs_test_example',
    'https://checkout.stripe.com.example.test/c/pay/cs_test_example',
    'https://checkout.stripe.com:444/c/pay/cs_test_example',
    'https://checkout.stripe.com:443/c/pay/cs_test_example',
    'https://user@checkout.stripe.com/c/pay/cs_test_example',
    'https://checkout.stripe.com@malicious.test/c/pay/cs_test_example',
    '//checkout.stripe.com/c/pay/cs_test_example',
  ]) {
    const client = createCheckoutClient(async () => json({ok: true, order: {...order, checkoutUrl}}));
    await assert.rejects(client.current(eventId, signal), {code: 'invalid_response'});
  }
  const paidWithUrl = createCheckoutClient(async () => json({ok: true, order: {...order, status: 'paid'}}));
  await assert.rejects(paidWithUrl.current(eventId, signal), {code: 'invalid_response'});
});

test('checkout distinguishes unavailable service, a rejected request, and an invalid response', async () => {
  const unavailable = createCheckoutClient(async () => json({ok: true, configured: false, mode: 'unavailable'}));
  assert.deepEqual(await unavailable.status(signal), {configured: false, mode: 'unavailable'});
  const denied = createCheckoutClient(async () => json({ok: false, error: {code: 'not_found'}}, 404));
  await assert.rejects(denied.get(eventId, id, signal), {code: 'not_found', status: 404});
  const malformed = createCheckoutClient(async () => new Response('<html>fallback</html>'));
  await assert.rejects(malformed.status(signal), {code: 'invalid_response'});
});
