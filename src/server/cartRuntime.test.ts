import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCartRuntime} from './cartRuntime.ts';
import {holdRateKey, sessionHash} from './holdApi.ts';

const origin = 'https://salesbeyond.vercel.app';
const path = origin + '/api/cart';
const secret = 'a'.repeat(64);
const env = {SEAT_HOLDS_ENABLED: '1', APP_ORIGIN: origin, SUPABASE_URL: 'https://test.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'fake-server-only', HOLD_RATE_LIMIT_SECRET: 'z'.repeat(32)};
const headers = {Origin: origin, Cookie: '__Host-salesbeyond_fan=' + secret, 'Content-Type': 'application/json',
  'X-Forwarded-For': '192.0.2.2'};
const id = '67aab785-8f2e-450f-81cf-97bab644bea5';
const eventId = 'enea-demo-alt';
const items = [{seatId: '101-6-1', ticketTypeId: 'standard'}];
const input = {eventId, items, expectedCatalogVersion: 4, expectedHoldId: null, idempotencyKey: 'cart-attempt-1'};
const confirmed = {id, eventId, status: 'active', expiresAt: '2026-12-01T00:00:00Z', version: 4,
  currency: 'PLN', subtotalMinor: 10000, items: [{...items[0], priceMinor: 10000}]};

function mutation(body: object = input, extraHeaders: Record<string, string> = {}) {
  return new Request(path, {method: 'POST', headers: {...headers, ...extraHeaders}, body: JSON.stringify(body)});
}
function rpcName(url: RequestInfo | URL) {
  return String(url).split('/').at(-1);
}

test('cart status probes the deployed RPC and reports unavailable if config or RPC is absent', async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(rpcName(url), 'sb_sync_cart');
    assert.deepEqual(JSON.parse(String(init?.body)), {
      p_event_id: null, p_session_hash: null, p_items: null, p_expected_version: null,
      p_expected_hold_id: null, p_idempotency_key: null, p_avoid_single: null,
    });
    return Response.json({ok: true, configured: true});
  };
  const status = () => new Request(path + '?op=status');
  assert.deepEqual(await (await createCartRuntime({}, fetcher)(status())).json(), {ok: true, configured: false, mode: 'unavailable'});
  assert.equal(calls, 0);
  const available = await createCartRuntime(env, fetcher)(status());
  assert.equal(available.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await available.json(), {ok: true, configured: true, mode: 'service'});
  assert.equal(calls, 1);
  const absent = createCartRuntime(env, async () => Response.json({}, {status: 404}));
  assert.deepEqual(await (await absent(status())).json(), {ok: true, configured: false, mode: 'unavailable'});
});

test('cart forwards exact selection with a hashed fan session and trusted rate scope', async () => {
  const calls: {name: string | undefined; body: unknown}[] = [];
  const runtime = createCartRuntime(env, async (url, init) => {
    const name = rpcName(url);
    calls.push({name, body: JSON.parse(String(init?.body))});
    if (name === 'sb_consume_hold_request') return Response.json({ok: true, allowed: true});
    return Response.json({ok: true, hold: {...confirmed, sessionHash: secret, providerReference: 'hidden',
      items: [{...confirmed.items[0], undisclosed: 'hidden'}]}});
  });
  const response = await runtime(mutation());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(await response.json(), {ok: true, hold: confirmed});
  assert.deepEqual(calls, [
    {name: 'sb_consume_hold_request', body: {p_key: await holdRateKey('192.0.2.2', env.HOLD_RATE_LIMIT_SECRET), p_limit: 20}},
    {name: 'sb_sync_cart', body: {p_event_id: eventId, p_session_hash: await sessionHash(secret),
      p_items: items, p_expected_version: 4, p_expected_hold_id: null, p_idempotency_key: 'cart-attempt-1', p_avoid_single: false}},
  ]);
});

test('cart rejects wrong origin, absent session, oversized bodies and invalid selections before RPC', async () => {
  let calls = 0;
  const runtime = createCartRuntime(env, async () => {
    calls++;
    return Response.json(null);
  });
  const cases: [Request, number, string][] = [
    [mutation(input, {Origin: 'https://example.com'}), 403, 'origin_not_allowed'],
    [mutation(input, {Cookie: ''}), 401, 'session_required'],
    [mutation(input, {'Content-Type': 'text/plain'}), 415, 'unsupported_media'],
    [mutation(input, {'Content-Length': '8193'}), 413, 'too_large'],
    [mutation({...input, items: [items[0], items[0]]}), 400, 'invalid_request'],
    [mutation({...input, eventId: 'bad/id'}), 400, 'invalid_request'],
    [mutation({...input, items: undefined}), 400, 'invalid_request'],
    [mutation({...input, expectedHoldId: undefined}), 400, 'invalid_request'],
    [mutation({...input, sessionHash: secret}), 400, 'invalid_request'],
  ];
  for (const [request, status, code] of cases) {
    const response = await runtime(request);
    assert.equal(response.status, status);
    assert.equal((await response.json()).error.code, code);
  }
  assert.equal(calls, 0);
});

test('rate-limited requests never mutate the cart', async () => {
  const calls: (string | undefined)[] = [];
  const runtime = createCartRuntime(env, async url => {
    calls.push(rpcName(url));
    return Response.json({ok: true, allowed: false});
  });
  const response = await runtime(mutation());
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '60');
  assert.deepEqual(calls, ['sb_consume_hold_request']);
});

test('clear returns null and cart errors expose only allowlisted recovery details', async () => {
  const results = [
    {ok: true, hold: null},
    {ok: false, code: 'cart_conflict', holdId: id, providerReference: 'hidden'},
    {ok: false, code: 'active_order_exists', holdId: id},
  ];
  const runtime = createCartRuntime(env, async url => Response.json(
    rpcName(url) === 'sb_consume_hold_request' ? {ok: true, allowed: true} : results.shift(),
  ));
  const empty = await runtime(mutation({...input, items: [], expectedHoldId: id}));
  assert.deepEqual(await empty.json(), {ok: true, hold: null});
  for (const expected of [{code: 'cart_conflict', holdId: id}, {code: 'active_order_exists'}]) {
    const response = await runtime(mutation());
    assert.equal(response.status, 409);
    assert.deepEqual((await response.json()).error, {...expected, requestId: response.headers.get('X-SalesBeyond-Request-Id')});
  }
});
