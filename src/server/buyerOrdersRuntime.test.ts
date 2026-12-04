import assert from 'node:assert/strict';
import {test} from 'node:test';
import {encodeBuyerOrdersCursor} from '../domain/buyerOrdersCursor.ts';
import {createBuyerOrdersRuntime} from './buyerOrdersRuntime.ts';
import {sessionHash} from './holdApi.ts';

const origin = 'https://salesbeyond.test';
const env = {
  APP_ORIGIN: origin,
  SUPABASE_URL: 'https://fixture.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_LocalFixtureOnly',
  CHECKOUT_ENABLED: '0',
};
const token = 'a'.repeat(64);
const eventId = 'enea-demo';
const baseUrl = `${origin}/api/orders`;
const listUrl = `${baseUrl}?op=list&eventId=${eventId}`;
const orderId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const getUrl = `${baseUrl}?op=get&eventId=${eventId}&orderId=${orderId.toUpperCase()}`;
const at = '2026-03-01T04:05:06.000501Z';
const cursor = encodeBuyerOrdersCursor({at, id: orderId});
const request = (url: string, value = token) => new Request(url, {
  headers: {Cookie: `__Host-salesbeyond_fan=${value}`, Origin: origin, 'Sec-Fetch-Site': 'same-origin'},
});

test('orders runtime reads a paid snapshot with checkout disabled and only existing database configuration', async () => {
  const expectedHash = await sessionHash(token);
  const item = {seatId: 'A101', ticketTypeId: 'standard', priceMinor: 6500};
  const summary = {id: orderId, eventId, status: 'paid', currency: 'PLN', subtotalMinor: 6500};
  const privateFields = {holdId: orderId, checkoutUrl: 'https://fixture.test/private', sessionHash: expectedHash};
  const calls: string[] = [];
  const runtime = createBuyerOrdersRuntime(env, async (input, init) => {
    const url = new URL(String(input));
    const rpc = url.pathname;
    calls.push(rpc);
    assert.equal(url.origin, env.SUPABASE_URL);
    assert.ok(init);
    assert.equal(init.method, 'POST');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    const headers = new Headers(init.headers);
    assert.equal(headers.get('apikey'), env.SUPABASE_SERVICE_ROLE_KEY);
    assert.equal(headers.get('authorization'), null);
    assert.equal(headers.get('cookie'), null);
    const body = JSON.parse(String(init.body));
    const scope = {p_event_id: eventId, p_session_hash: expectedHash};
    if (rpc.endsWith('_list')) {
      assert.deepEqual(body, {...scope, p_before_at: at, p_before_id: orderId});
      return Response.json({ok: true, orders: [{...summary, ...privateFields, createdAt: at, itemCount: 1}]});
    }
    assert.deepEqual(body, {...scope, p_order_id: orderId});
    return Response.json({ok: true, order: {...summary, ...privateFields, items: [{...item, ...privateFields}]}});
  });
  const list = await runtime(request(`${listUrl}&cursor=${cursor}&owner=foreign`));
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), {ok: true, orders: [{...summary, createdAt: at, itemCount: 1}], nextCursor: null});
  const get = await runtime(request(getUrl));
  assert.equal(get.status, 200);
  assert.equal(get.headers.get('cache-control'), 'no-store');
  assert.equal(get.headers.get('set-cookie'), null);
  assert.deepEqual(await get.json(), {ok: true, order: {...summary, items: [item]}});
  assert.deepEqual(calls, ['/rest/v1/rpc/sb_buyer_orders_list', '/rest/v1/rpc/sb_buyer_orders_get']);
});

test('orders runtime sends a legacy service JWT in both database authentication headers', async () => {
  const claims = btoa(JSON.stringify({role: 'service_role'})).replace(/=+$/, '');
  const key = `e30.${claims}.fixture`;
  const runtime = createBuyerOrdersRuntime({...env, SUPABASE_SERVICE_ROLE_KEY: key}, async (_input, init) => {
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('apikey'), key);
    assert.equal(headers.get('authorization'), `Bearer ${key}`);
    return Response.json({ok: true, orders: []});
  });
  assert.equal((await runtime(request(listUrl))).status, 200);
});

test('orders runtime separates absent sessions, invalid configuration and backend failure', async () => {
  let outbound = 0;
  const offline: typeof fetch = async () => {
    outbound++;
    throw new Error('simulated RPC timeout');
  };
  for (const runtime of [
    createBuyerOrdersRuntime({...env, APP_ORIGIN: 'http://salesbeyond.test'}, offline),
    createBuyerOrdersRuntime({...env, SUPABASE_URL: 'https://fixture.supabase.co/path'}, offline),
    createBuyerOrdersRuntime({...env, SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_Fixture'}, offline),
  ]) {
    const response = await runtime(new Request(listUrl, {headers: {Cookie: `__Host-salesbeyond_fan=${token}`}}));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {ok: false, error: {code: 'backend_not_configured'}});
  }
  const runtime = createBuyerOrdersRuntime(env, offline);
  const empty = await runtime(request(listUrl, 'invalid'));
  const missing = await runtime(new Request(getUrl));
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), {ok: true, orders: [], nextCursor: null});
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), {ok: false, error: {code: 'not_found'}});
  assert.equal(outbound, 0);
  const response = await runtime(request(listUrl));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {ok: false, error: {code: 'backend_unavailable'}});
  assert.equal(outbound, 1);
});

test('orders runtime rejects unscoped or invalid database responses', async () => {
  const summary = {id: orderId, eventId, status: 'paid', currency: 'PLN', subtotalMinor: 6500};
  const item = {seatId: 'A101', ticketTypeId: 'standard', priceMinor: 6500};
  const listEntry = {...summary, createdAt: at, itemCount: 1};
  for (const [url, body] of [
    [listUrl, {ok: true, orders: [{...listEntry, eventId: 'enea-demo-alt'}]}],
    [listUrl, {ok: true, orders: [{...listEntry, createdAt: '2026-03-01T04:05:06.000Z'}]}],
    [listUrl, {ok: true, orders: Array(7).fill(listEntry)}],
    [getUrl, {ok: true, order: {...summary, id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', items: [item]}}],
    [getUrl, {ok: true, order: {...summary, items: [{...item, priceMinor: 1}]}}],
    [getUrl, {ok: true, order: {...summary, subtotalMinor: 13000, items: [item, item]}}],
  ] as const) {
    const runtime = createBuyerOrdersRuntime(env, async () => Response.json(body));
    const response = await runtime(request(url));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {ok: false, error: {code: 'backend_unavailable'}});
  }
});
