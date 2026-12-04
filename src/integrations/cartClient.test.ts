import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCartClient, type CartRequest} from './cartClient.ts';
import {SeatHoldClientError} from './seatHoldClient.ts';

const body: CartRequest = {
  eventId: 'enea-demo', items: [{seatId: 'A', ticketTypeId: 'standard'}],
  expectedCatalogVersion: 3, expectedHoldId: null, idempotencyKey: 'cart-key-0001', avoidSingle: false,
};
const hold = {
  id: '00000000-0000-0000-0000-000000000001', eventId: 'enea-demo', status: 'active',
  expiresAt: '2026-11-30T16:10:00.000Z', version: 3, currency: 'PLN',
  subtotalMinor: 2345, items: [{seatId: 'A', ticketTypeId: 'standard', priceMinor: 2345}],
};

test('cart transport posts the full exact body and requires an authoritative typed hold', async () => {
  const calls: {path: string; init?: RequestInit}[] = [];
  const client = createCartClient(async (path, init) => {
    calls.push({path: String(path), init});
    return Response.json(String(path).endsWith('op=status')
      ? {ok: true, configured: true, mode: 'service'}
      : String(path).endsWith('op=session') ? {ok: true} : {ok: true, hold});
  });

  assert.equal(await client.status(), true);
  await client.ensureSession();
  assert.deepEqual(await client.sync(body), hold);
  assert.deepEqual(calls.map(call => call.path), ['/api/cart?op=status', '/api/seat-api?op=session', '/api/cart']);
  assert.equal(calls[2].init?.method, 'POST');
  assert.equal(calls[2].init?.credentials, 'same-origin');
  assert.equal(calls[2].init?.body, JSON.stringify(body));
});

test('cart client rejects a wrong snapshot or echoed hold ID and requires explicit null on clear', async () => {
  let response: unknown = {...hold, items: [{...hold.items[0], ticketTypeId: 'reduced'}]};
  const client = createCartClient(async () => Response.json({ok: true, hold: response}));
  const invalid = (error: unknown) => error instanceof SeatHoldClientError && error.code === 'invalid_response';
  await assert.rejects(() => client.sync(body), invalid);
  response = hold;
  await assert.rejects(() => client.sync({...body, expectedHoldId: hold.id}), invalid);
  await assert.rejects(() => client.sync({...body, items: []}), invalid);
  response = null;
  assert.equal(await client.sync({...body, items: []}), null);
});

test('discovery accepts explicit absence and propagates transport-level not found', async () => {
  let found = false;
  const client = createCartClient(async () => found
    ? Response.json({ok: true, hold: null})
    : Response.json({ok: false, error: {code: 'not_found'}}, {status: 404}));
  await assert.rejects(() => client.current(body.eventId), {code: 'not_found'});
  found = true;
  assert.equal(await client.current(body.eventId), null);
});
