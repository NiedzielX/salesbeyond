import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {CheckoutOrder} from './checkout.ts';
import {checkoutAttemptStorageKey, checkoutStorageKey, createCheckoutFlow} from './checkoutFlow.ts';
import {createCheckoutClient} from '../integrations/checkoutClient.ts';
import type {SeatHold} from '../integrations/seatHoldClient.ts';

const eventId = 'enea-demo';
const id = '10000000-0000-4000-8000-000000000001';
const holdId = '20000000-0000-4000-8000-000000000001';
const otherId = '10000000-0000-4000-8000-000000000002';
const now = () => Date.parse('2026-11-29T20:30:00.000Z');
const hold: SeatHold = {
  id: holdId, eventId, status: 'active', currency: 'PLN', subtotalMinor: 20_042,
  expiresAt: '2026-11-29T20:40:00.000Z', version: 2,
  items: [{seatId: 'A1-R1-S1', ticketTypeId: 'standard', priceMinor: 20_042, kind: 'seat'}],
};
const baseOrder: CheckoutOrder = {
  id, holdId, eventId, currency: hold.currency, subtotalMinor: hold.subtotalMinor, items: hold.items,
  expiresAt: '2026-11-29T21:01:00.000Z', status: 'pending_payment',
};
const configured = () => Response.json({ok: true, configured: true, mode: 'sandbox'});
const unavailable = () => Response.json({ok: true, configured: false, mode: 'unavailable'});
const notFound = () => Response.json({ok: false, error: {code: 'not_found'}}, {status: 404});
const result = (order: CheckoutOrder | null) => Response.json({ok: true, order});
const op = (url: string) => new URL(url, 'https://stadium.test').searchParams.get('op');

function browserStorage() {
  const data = new Map<string, string>();
  return {
    data, getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {data.set(key, value);},
    removeItem: (key: string) => {data.delete(key);},
  };
}

test('fresh recovery unlocks only after current confirms there is no order', async () => {
  const pending = Promise.withResolvers<Response>();
  const queried = Promise.withResolvers<void>();
  const flow = createCheckoutFlow({eventId, now, client: createCheckoutClient(async url => {
    if (op(url) === 'status') return configured();
    assert.equal(op(url), 'current');
    queried.resolve();
    return pending.promise;
  })});
  const restore = flow.restore();
  await queried.promise;
  assert.equal(flow.getState().locked, true);
  await flow.start(hold);
  pending.resolve(result(null));
  await restore;
  assert.equal(flow.getState().locked, false);
  assert.equal(flow.getState().mode, 'sandbox');
  assert.equal(flow.getState().order, null);
});

test('server-owned current order wins over a return hint; paid is published only from a status read', async () => {
  let order = baseOrder;
  const storage = browserStorage();
  const currentUrl = 'https://checkout.stripe.com/c/pay/cs_test_order';
  const client = createCheckoutClient(async url => {
    if (op(url) === 'status') return configured();
    if (op(url) === 'current') return result({...order, checkoutUrl: currentUrl});
    assert.equal(op(url), 'get');
    return result(order);
  });
  const flow = createCheckoutFlow({eventId, client, now, orderHint: otherId, storage});
  await flow.restore();
  assert.equal(flow.getState().order?.status, 'pending_payment');
  assert.equal(flow.getState().order?.checkoutUrl, currentUrl);
  assert.equal(flow.getState().locked, true);
  assert.deepEqual([...storage.data], [[checkoutStorageKey(eventId), id]]);
  order = {...baseOrder, status: 'paid'};
  await flow.refresh();
  assert.equal(flow.getState().order?.status, 'paid');
  assert.equal(flow.getState().order?.checkoutUrl, undefined);
  assert.equal(flow.getState().locked, false);
  assert.equal(storage.data.size, 0);
});

test('an order hint is an owned lookup, and a foreign or absent order confirms nothing', async () => {
  const calls: string[] = [];
  const client = createCheckoutClient(async url => {
    calls.push(url);
    if (op(url) === 'status') return configured();
    if (op(url) === 'get') return notFound();
    return result(null);
  });
  const flow = createCheckoutFlow({eventId, client, now, orderHint: id});
  await flow.restore();
  assert.match(calls.at(-1) ?? '', /op=get&orderId=/);
  assert.equal(flow.getState().order, null);
  assert.equal(flow.getState().locked, false);
});

test('disabled checkout is quiet when fresh and preserves a known order lock during an outage', async () => {
  let enabled = false;
  const storage = browserStorage();
  const client = createCheckoutClient(async url => {
    if (op(url) === 'status') return enabled ? configured() : unavailable();
    return result(baseOrder);
  });
  const fresh = createCheckoutFlow({eventId, client, now});
  await fresh.restore();
  assert.equal(fresh.getState().mode, 'disabled');
  assert.equal(fresh.getState().locked, false);

  storage.setItem(checkoutStorageKey(eventId), id);
  const restore = createCheckoutFlow({eventId, client, now, storage});
  await restore.restore();
  assert.equal(restore.getState().mode, 'unavailable');
  assert.equal(restore.getState().locked, true);
  assert.equal(storage.getItem(checkoutStorageKey(eventId)), id);
  enabled = true;
  await restore.refresh();
  assert.equal(restore.getState().order?.status, 'pending_payment');
  assert.equal(restore.getState().locked, true);
});

test('a lost start response retains the lock and replays the same hold key; cancelling races safely', async () => {
  const inputs: unknown[] = [];
  const cancel = Promise.withResolvers<Response>();
  const calls: (string | null)[] = [];
  const client = createCheckoutClient(async (url, init) => {
    const operation = op(url);
    calls.push(operation);
    if (operation === 'status') return configured();
    if (operation === 'current') return result(null);
    if (operation === 'cancel') return cancel.promise;
    inputs.push(JSON.parse(String(init.body)));
    if (inputs.length === 1) throw new TypeError('response lost');
    return result(baseOrder);
  });
  const flow = createCheckoutFlow({eventId, client, now});
  await flow.restore();
  await flow.start(hold);
  assert.equal(flow.getState().locked, true);
  assert.equal(flow.getState().canRetryStart, true);
  await flow.refresh();
  assert.equal(flow.getState().locked, true);
  assert.equal(flow.getState().error, 'start_unconfirmed');
  await flow.retryStart();
  assert.deepEqual(inputs, [
    {eventId, holdId, idempotencyKey: holdId}, {eventId, holdId, idempotencyKey: holdId},
  ]);
  assert.equal(flow.getState().order?.status, 'pending_payment');

  const closing = flow.cancel();
  assert.equal(flow.getState().operation, 'cancelling');
  assert.equal(flow.getState().locked, true);
  await Promise.all([flow.refresh(), flow.cancel(), flow.start(hold)]);
  assert.equal(calls.filter(call => call === 'cancel').length, 1);
  assert(!calls.includes('get'));
  cancel.resolve(result({...baseOrder, status: 'cancelled'}));
  await closing;
  assert.equal(flow.getState().order?.status, 'cancelled');
  assert.equal(flow.getState().locked, false);
});

test('an ambiguous cancel keeps confirmed pending state until a new server status settles the race', async () => {
  const client = createCheckoutClient(async url => {
    if (op(url) === 'status') return configured();
    if (op(url) === 'current') return result(baseOrder);
    if (op(url) === 'cancel') throw new TypeError('connection lost');
    return result({...baseOrder, status: 'paid'});
  });
  const flow = createCheckoutFlow({eventId, client, now});
  await flow.restore();
  await flow.cancel();
  assert.equal(flow.getState().order?.status, 'pending_payment');
  assert.equal(flow.getState().locked, true);
  assert.equal(flow.getState().error, 'network_error');
  await flow.refresh();
  assert.equal(flow.getState().order?.status, 'paid');
  assert.equal(flow.getState().locked, false);
});

test('a mismatched price snapshot leaves start unresolved and exposes no Stripe link', async () => {
  const client = createCheckoutClient(async url => {
    if (op(url) === 'status') return configured();
    if (op(url) === 'current') return result(null);
    return result({...baseOrder, subtotalMinor: 20_043, items: [{...hold.items[0], priceMinor: 20_043}],
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_invalid_snapshot'});
  });
  const flow = createCheckoutFlow({eventId, client, now});
  await flow.restore();
  await flow.start(hold);
  assert.equal(flow.getState().order, null);
  assert.equal(flow.getState().locked, true);
  assert.equal(flow.getState().error, 'invalid_response');
});

test('disposing on event change aborts and discards an old response even if fetch resolves after abort', async () => {
  const late = Promise.withResolvers<Response>();
  let signal: AbortSignal | null = null;
  const storage = browserStorage();
  const old = createCheckoutFlow({eventId, now, storage, client: createCheckoutClient(async (url, init) => {
    if (op(url) === 'status') return configured();
    if (op(url) === 'current') return result(null);
    signal = init.signal ?? null;
    return late.promise;
  })});
  await old.restore();
  const waiting = old.start(hold);
  old.dispose();
  assert.equal(signal?.aborted, true);
  const next = createCheckoutFlow({eventId: 'different-event', now, storage, client: createCheckoutClient(async url =>
    op(url) === 'status' ? configured() : result(null))});
  await next.restore();
  late.resolve(result(baseOrder));
  await waiting;
  assert.equal(old.getState().order, null);
  assert.equal(next.getState().order, null);
  assert.equal(next.getState().locked, false);
  assert.deepEqual([...storage.data], [[checkoutAttemptStorageKey(eventId), holdId]]);
});


test('reload retries the same start identity even if the first mutation has not reached current', async () => {
  const storage = browserStorage();
  const startRequests: unknown[] = [];
  const client = createCheckoutClient(async (url, init) => {
    if (op(url) === 'status') return configured();
    if (op(url) === 'current') return result({...baseOrder, id: otherId, holdId: id, status: 'paid'});
    startRequests.push(JSON.parse(String(init.body)));
    if (startRequests.length === 1) throw new TypeError('response lost');
    return result(baseOrder);
  });
  const initial = createCheckoutFlow({eventId, client, now, storage});
  await initial.restore();
  await initial.start(hold);
  initial.dispose();

  const reloaded = createCheckoutFlow({eventId, client, now, storage});
  await reloaded.restore();
  assert.equal(reloaded.getState().locked, true);
  assert.equal(reloaded.getState().canRetryStart, true);
  assert.equal(reloaded.getState().order, null);
  await reloaded.retryStart();
  assert.deepEqual(startRequests, Array(2).fill({eventId, holdId, idempotencyKey: holdId}));
  assert.equal(reloaded.getState().order?.status, 'pending_payment');
  assert.deepEqual([...storage.data], [[checkoutStorageKey(eventId), id]]);
});

test('an order hint from a session without a cookie leaves selection usable', async () => {
  const client = createCheckoutClient(async url => {
    if (op(url) === 'status') return configured();
    if (op(url) === 'current') return result(null);
    return Response.json({ok: false, error: {code: 'session_required'}}, {status: 401});
  });
  const flow = createCheckoutFlow({eventId, client, now, orderHint: id});
  await flow.restore();
  assert.equal(flow.getState().order, null);
  assert.equal(flow.getState().locked, false);
  assert.equal(flow.getState().error, null);
});

test('a definitive replay rejection clears an attempt whose hold is no longer active', async () => {
  const storage = browserStorage();
  storage.setItem(checkoutAttemptStorageKey(eventId), holdId);
  const client = createCheckoutClient(async url => {
    if (op(url) === 'status') return configured();
    if (op(url) === 'current') return result(null);
    return Response.json({ok: false, error: {code: 'hold_inactive'}}, {status: 409});
  });
  const flow = createCheckoutFlow({eventId, client, now, storage});
  await flow.restore();
  assert.equal(flow.getState().locked, true);
  await flow.retryStart();
  assert.equal(flow.getState().locked, false);
  assert.equal(flow.getState().canRetryStart, false);
  assert.equal(storage.data.size, 0);
});

test('an explicitly unknown checkout never supplies a Stripe link and retries under the same key', async () => {
  const storage = browserStorage();
  const unknownOrder: CheckoutOrder = {...baseOrder, status: 'checkout_unknown', expiresAt: null};
  const client = createCheckoutClient(async (url, init) => {
    if (op(url) === 'status') return configured();
    if (op(url) === 'current') return result(unknownOrder);
    assert.deepEqual(JSON.parse(String(init.body)), {eventId, holdId, idempotencyKey: holdId});
    return result(unknownOrder);
  });
  const flow = createCheckoutFlow({eventId, client, now, storage});
  await flow.restore();
  assert.equal(flow.getState().canRetryStart, true);
  await flow.retryStart();
  assert.equal(flow.getState().order?.checkoutUrl, undefined);
  assert.equal(flow.getState().locked, true);
  assert.deepEqual([...storage.data], [[checkoutStorageKey(eventId), id]]);
});

test('history resume returns a fresh matching pending order, never a cached or different order', async () => {
  const url = 'https://checkout.stripe.com/c/pay/cs_test_resume';
  let gets = 0;
  const fresh = {...baseOrder, checkoutUrl: url};
  const flow = createCheckoutFlow({eventId, now, client: createCheckoutClient(async input => {
    if (op(input) === 'status') return configured();
    if (op(input) === 'current') return result(fresh);
    gets++;
    return result(fresh);
  })});
  await flow.restore();
  assert.equal(await flow.refreshPendingOrder(otherId, holdId), null);
  assert.equal(await flow.refreshPendingOrder(id, otherId), null);
  assert.equal(gets, 0);
  assert.equal((await flow.refreshPendingOrder(id, holdId))?.checkoutUrl, url);
  assert.equal(gets, 1);
  assert.equal(flow.getState().order?.id, id);
});

test('failed, busy or disposed history refresh cannot reuse a retained checkout URL', async () => {
  const pending = Promise.withResolvers<Response>();
  let fail = false, gets = 0;
  const order = {...baseOrder, checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_retained'};
  const flow = createCheckoutFlow({eventId, now, client: createCheckoutClient(async input => {
    if (op(input) === 'status') return configured();
    if (op(input) === 'current') return result(order);
    gets++;
    return fail ? Response.json({ok:false,error:{code:'backend_failure'}},{status:503}) : pending.promise;
  })});
  await flow.restore();
  fail = true;
  assert.equal(await flow.refreshPendingOrder(id, holdId), null);
  assert.equal(flow.getState().order?.checkoutUrl, order.checkoutUrl, 'cached presentation survives a read error');
  assert.equal(flow.getState().locked, true);
  fail = false;
  const fresh = flow.refreshPendingOrder(id, holdId);
  assert.equal(await flow.refreshPendingOrder(id, holdId), null, 'busy is not successful verification');
  flow.dispose();
  pending.resolve(result(order));
  assert.equal(await fresh, null, 'late completion after disposal supplies no URL');
  assert.equal(gets, 2);
});

test('history refresh accepts terminal updates but never resumes them or an expired pending order', async () => {
  for (const status of ['paid','expired','cancelled','review_required'] as const) {
    const initial = {...baseOrder, checkoutUrl:'https://checkout.stripe.com/c/pay/cs_test_terminal'};
    const terminal: CheckoutOrder = {...baseOrder,status};
    const flow = createCheckoutFlow({eventId,now,client:createCheckoutClient(async input =>
      op(input)==='status'?configured():result(op(input)==='current'?initial:terminal))});
    await flow.restore();
    assert.equal(await flow.refreshPendingOrder(id,holdId),null);
    assert.equal(flow.getState().order?.status,status);
  }
  const initial = {...baseOrder,checkoutUrl:'https://checkout.stripe.com/c/pay/cs_test_expired'};
  const expired = {...initial,expiresAt:'2026-11-29T20:29:00.000Z'};
  const flow=createCheckoutFlow({eventId,now,client:createCheckoutClient(async input =>
    op(input)==='status'?configured():result(op(input)==='current'?initial:expired))});
  await flow.restore();
  assert.equal(await flow.refreshPendingOrder(id,holdId),null);
});

test('history refresh rejects changed hold identity without switching the active checkout', async () => {
  const initial = {...baseOrder,checkoutUrl:'https://checkout.stripe.com/c/pay/cs_test_identity'};
  const flow=createCheckoutFlow({eventId,now,client:createCheckoutClient(async input=>
    op(input)==='status'?configured():result(op(input)==='current'?initial:{...initial,holdId:otherId}))});
  await flow.restore();
  assert.equal(await flow.refreshPendingOrder(id,holdId),null);
  assert.equal(flow.getState().order?.holdId,holdId);
  assert.equal(flow.getState().error,'invalid_response');
  assert.equal(flow.getState().locked,true);
});
