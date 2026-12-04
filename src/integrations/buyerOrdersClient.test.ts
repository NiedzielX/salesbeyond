import test from 'node:test';
import assert from 'node:assert/strict';
import {createBuyerOrdersClient, BuyerOrdersClientError} from './buyerOrdersClient.ts';
import {encodeBuyerOrdersCursor} from '../domain/buyerOrdersCursor.ts';

const eventId = 'enea-demo';
const orderId = '123e4567-e89b-42d3-a456-426614174000';
const summary = {id: orderId, eventId, status: 'paid', createdAt: '2026-12-01T10:20:30.123456Z', currency: 'PLN', subtotalMinor: 12500, itemCount: 1};
const order = {id: orderId, eventId, status: 'paid', currency: 'PLN', subtotalMinor: 12500,
  items: [{seatId: 'S1', priceMinor: 12500, ticketTypeId: 'standard'}]};
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), {status, headers: {'Content-Type': 'application/json'}});
const signal = () => new AbortController().signal;

test('list uses same-origin no-store GET and returns only the summary allowlist', async () => {
  let init: RequestInit | undefined;
  const client = createBuyerOrdersClient(async (_url, request) => {
    init = request;
    return response({ok: true, orders: [{...summary, holdId: 'secret', providerId: 'secret'}], nextCursor: null});
  });
  const page = await client.list(eventId, null, signal());
  assert.deepEqual(page, {orders: [summary], nextCursor: null});
  assert.equal(init?.method, 'GET');
  assert.equal(init?.credentials, 'same-origin');
  assert.equal(init?.cache, 'no-store');
  assert.equal(init?.redirect, 'error');
});

test('list validates event, timestamp, count, page size and cursor', async () => {
  const cursor = encodeBuyerOrdersCursor({at: summary.createdAt, id: orderId});
  let url = '';
  const client = createBuyerOrdersClient(async (input) => { url = input; return response({ok: true, orders: [summary], nextCursor: cursor}); });
  const page = await client.list(eventId, cursor, signal());
  assert.equal(page.nextCursor, cursor);
  assert.match(url, /op=list/);
  assert.match(url, /cursor=/);
  const cases = [
    {...summary, eventId: 'other'},
    {...summary, createdAt: '2026-12-01T10:20:30.123Z'},
    {...summary, itemCount: 0},
  ];
  for (const bad of cases) {
    const badClient = createBuyerOrdersClient(async () => response({ok: true, orders: [bad], nextCursor: null}));
    await assert.rejects(badClient.list(eventId, null, signal()), BuyerOrdersClientError);
  }
  const oversized = createBuyerOrdersClient(async () => response({ok: true, orders: Array(6).fill(summary), nextCursor: null}));
  await assert.rejects(oversized.list(eventId, null, signal()), BuyerOrdersClientError);
  await assert.rejects(client.list(eventId, 'bad', signal()), (error: unknown) => error instanceof BuyerOrdersClientError && error.code === 'invalid_request');
});

test('get enforces requested event and order and strips unrelated fields', async () => {
  const client = createBuyerOrdersClient(async () => response({ok: true, order: {...order, holdId: 'secret', checkoutUrl: 'https://secret.test', providerId: 'secret'}}));
  assert.deepEqual(await client.get(eventId, orderId, signal()), order);
  const foreign = createBuyerOrdersClient(async () => response({ok: true, order: {...order, eventId: 'other'}}));
  await assert.rejects(foreign.get(eventId, orderId, signal()), BuyerOrdersClientError);
  const mismatched = createBuyerOrdersClient(async () => response({ok: true, order: {...order, id: '123e4567-e89b-42d3-a456-426614174001'}}));
  await assert.rejects(mismatched.get(eventId, orderId, signal()), BuyerOrdersClientError);
});

test('get rejects item-total mismatch and maps API/network errors', async () => {
  const mismatch = createBuyerOrdersClient(async () => response({ok: true, order: {...order, subtotalMinor: 12499}}));
  await assert.rejects(mismatch.get(eventId, orderId, signal()), BuyerOrdersClientError);
  const apiError = createBuyerOrdersClient(async () => response({ok: false, error: {code: 'not_found'}}, 404));
  await assert.rejects(apiError.get(eventId, orderId, signal()), (error: unknown) => error instanceof BuyerOrdersClientError && error.code === 'not_found' && error.status === 404);
  const network = createBuyerOrdersClient(async () => { throw new Error('offline'); });
  await assert.rejects(network.list(eventId, null, signal()), (error: unknown) => error instanceof BuyerOrdersClientError && error.code === 'network_error');
});
