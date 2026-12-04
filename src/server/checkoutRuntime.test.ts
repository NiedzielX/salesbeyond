import assert from 'node:assert/strict';
import {createHash, createHmac} from 'node:crypto';
import {test} from 'node:test';
import {createCheckoutRuntime} from './checkoutRuntime.ts';

const origin = 'https://salesbeyond.example';
const orderId = 'af7375de-2b10-4fa7-ad2e-168679cff2c1';
const foreignId = 'bf7375de-2b10-4fa7-ad2e-168679cff2c1';
const holdId = '31d17ebc-80b5-4582-b95e-77444322e91b';
const eventId = 'enea-demo';
const reference = 'cs_test_fixture1';
const stripeUrl = `https://checkout.stripe.com/c/pay/${reference}#fixture`;
const secret = 'a'.repeat(64);
const owner = createHash('sha256').update(secret).digest('hex');
const cookie = `__Host-salesbeyond_fan=${secret}`;
const attempt = Date.parse('2026-11-29T12:00:00Z');
const expiry = attempt / 1000 + 1860;
const expiresAt = new Date(expiry * 1000).toISOString();
const env = {
  CHECKOUT_ENABLED: '1', APP_ORIGIN: origin, HOLD_RATE_LIMIT_SECRET: 'fake-rate-key'.repeat(3),
  SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_fixture',
  STRIPE_SECRET_KEY: 'sk_test_fixture', STRIPE_WEBHOOK_SECRET: 'whsec_fixture',
};
const startInput = {eventId, holdId, idempotencyKey: 'fixture-key'};
const firstOrder = {
  id: orderId, eventId, holdId, status: 'creating_checkout', currency: 'PLN', subtotalMinor: 12010,
  items: [
    {seatId: 'wheelchair', priceMinor: 8005, ticketTypeId: 'accessible', kind: 'wheelchair_bay', pairId: 'pair1', pairedSeatId: 'companion'},
    {seatId: 'companion', priceMinor: 4005, ticketTypeId: 'companion', kind: 'companion_seat', pairId: 'pair1', pairedSeatId: 'wheelchair'},
  ],
  providerReference: null, checkoutUrl: null, expiresAt: null,
  version: 2, holdExpiresAt: new Date(attempt + 60_000).toISOString(),
  firstAttemptAt: new Date(attempt).toISOString(), requestedExpiresAt: expiry,
};
const pending = {...firstOrder, providerReference: reference, checkoutUrl: stripeUrl, expiresAt, status: 'pending_payment'};
const stripeSession = {
  id: reference, object: 'checkout.session', mode: 'payment', livemode: false, status: 'open', payment_status: 'unpaid',
  client_reference_id: orderId, metadata: {salesbeyond_order_id: orderId},
  amount_total: firstOrder.subtotalMinor, currency: 'pln', expires_at: expiry, url: stripeUrl,
};
const paid = {...stripeSession, status: 'complete', payment_status: 'paid', url: null};
const expired = {...stripeSession, status: 'expired', url: null};

function browser(op: string, body?: unknown, changes: Record<string, string> = {}) {
  const headers = new Headers({cookie, 'x-forwarded-for': '203.0.113.23', ...changes});
  if (body !== undefined) {
    if (!headers.has('origin')) headers.set('origin', origin);
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
  }
  return new Request(`${origin}/api/checkout?op=${op}`, body === undefined ? {headers}
    : {method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body)});
}
function stripeEvent(type = 'checkout.session.completed', object = stripeSession, event = {}) {
  return JSON.stringify({id: 'evt_fixture', object: 'event', type, data: {object}, livemode: false, ...event}, null, 2);
}
function webhook(payload: string, options: {now?: number; original?: string} = {}) {
  const ts = Math.floor((options.now ?? attempt) / 1000);
  const signature = createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(`${ts}.${options.original ?? payload}`).digest('hex');
  return new Request(`${origin}/api/stripe-webhook`, {method: 'POST', body: payload,
    headers: {'stripe-signature': `v0=ignored,v1=${'0'.repeat(64)},t=${ts},v1=${signature}`, origin: 'https://third-party.example'}});
}
const orderResult = (order: object | null) => Response.json({ok: true, order});

type Call = {name: string; url: URL; method: string; headers: Headers; body: Record<string, unknown>; form: string; signal?: AbortSignal | null};
function fixture(handlers: Record<string, (call: Call) => Response | Promise<Response>> = {}, now = () => attempt) {
  const calls: Call[] = [];
  const fetcher: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const name = url.hostname === 'api.stripe.com' ? `stripe:${method}${url.pathname.endsWith('/expire') ? ':expire' : ''}`
      : url.pathname.split('/').at(-1)!;
    const raw = init.body?.toString() ?? '';
    const call = {name, url, method, headers: new Headers(init.headers), body: name.startsWith('sb_') ? JSON.parse(raw) : {},
      form: raw, signal: init.signal};
    calls.push(call);
    const handler = handlers[name];
    if (handler) return handler(call);
    if (name === 'sb_consume_hold_request') return Response.json({ok: true, allowed: true});
    assert.fail(`Unexpected ${name}`);
  };
  return {calls, ...createCheckoutRuntime(env, fetcher, now)};
}

test('configuration is opt-in and rejects live Stripe, public database keys and untrusted origins or endpoints', async () => {
  const fetcher: typeof fetch = async () => assert.fail('Disabled checkout made an outbound request');
  for (const changed of [{CHECKOUT_ENABLED: '0'}, {STRIPE_SECRET_KEY: 'sk_live_fixture'}, {STRIPE_WEBHOOK_SECRET: ''},
    {SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_fixture'}, {SUPABASE_URL: 'https://fixture.supabase.co.evil.example'},
    {APP_ORIGIN: `${origin}/other`}, {HOLD_RATE_LIMIT_SECRET: 'short'}]) {
    const {checkout, webhook: receive} = createCheckoutRuntime({...env, ...changed}, fetcher);
    assert.deepEqual(await (await checkout(browser('status'))).json(), {ok: true, configured: false, mode: 'unavailable'});
    assert.equal((await checkout(browser('start', startInput))).status, 503);
    assert.equal((await receive(webhook(stripeEvent()))).status, 503);
  }
});

test('owned current/get use only hashed cookies and whitelist snapshot data and redirect URL', async () => {
  const {checkout, calls} = fixture({
    sb_checkout_current: call => {
      assert.deepEqual(call.body, {p_event_id: eventId, p_session_hash: owner});
      assert.equal(call.headers.get('apikey'), env.SUPABASE_SERVICE_ROLE_KEY);
      assert.equal(call.headers.get('authorization'), null);
      return orderResult({...pending, checkoutUrl: 'https://checkout.stripe.com:444/unsafe'});
    },
    sb_checkout_get: call => call.body.p_session_hash === owner
      ? orderResult({...pending, items: pending.items.map(item => ({...item, secret: 'private'})), sessionHash: owner})
      : Response.json({ok: false, code: 'not_found'}),
  }, () => attempt + 70_000);
  const anonymous = await checkout(new Request(`${origin}/api/checkout?op=current&eventId=${eventId}`));
  assert.deepEqual(await anonymous.json(), {ok: true, order: null});
  assert.equal(calls.length, 0);
  const current = await checkout(browser(`current&eventId=${eventId}`));
  assert.equal(current.headers.get('cache-control'), 'no-store');
  assert.equal((await current.json()).order.checkoutUrl, undefined);
  const get = await checkout(browser(`get&orderId=${orderId}`));
  assert.deepEqual((await get.json()).order, {
    id: orderId, eventId, holdId, status: 'pending_payment', currency: 'PLN', subtotalMinor: 12010,
    items: firstOrder.items, expiresAt, checkoutUrl: stripeUrl,
  });
  const denied = await checkout(browser(`get&orderId=${orderId}`, undefined, {cookie: `__Host-salesbeyond_fan=${'b'.repeat(64)}`}));
  assert.deepEqual(await denied.json(), {ok: false, error: {code: 'not_found'}});
  assert.equal(denied.status, 404);
  const deniedCancel = await checkout(browser('cancel', {orderId}, {cookie: `__Host-salesbeyond_fan=${'b'.repeat(64)}`}));
  assert.equal(deniedCancel.status, 404);
  assert.ok(!calls.some(call => call.name.startsWith('stripe:') || call.name === 'sb_checkout_close'));
});

test('origin, method, session, body and limiter reject before begin or Stripe', async () => {
  const {checkout, calls} = fixture({sb_consume_hold_request: call => {
    assert.match(call.body.p_key as string, /^[0-9a-f]{64}$/);
    assert.notEqual(call.body.p_key, owner);
    assert.equal(call.body.p_limit, 20);
    return Response.json({ok: true, allowed: false});
  }});
  for (const [request, status] of [
    [browser('start'), 405],
    [browser('start', startInput, {origin: 'https://evil.example'}), 403],
    [browser('start', startInput, {cookie: ''}), 401],
    [browser('start', startInput, {'content-type': 'text/plain'}), 415],
    [browser('start', 'x'.repeat(9000)), 413],
    [browser('start', '{bad'), 400],
    [browser('start', {...startInput, subtotalMinor: 1}), 400],
    [browser('start', startInput), 429],
  ] as const) assert.equal((await checkout(request)).status, status);
  assert.deepEqual(calls.map(call => call.name), ['sb_consume_hold_request']);
});

test('ownership, hold, order and idempotency conflicts are rejected before Stripe', async () => {
  for (const code of ['not_found', 'hold_inactive', 'idempotency_key_reused', 'active_order_exists', 'invalid_hold_snapshot']) {
    const {checkout, calls} = fixture({sb_checkout_begin: call => {
      assert.deepEqual(call.body, {p_event_id: eventId, p_session_hash: owner, p_hold_id: holdId, p_idempotency_key: startInput.idempotencyKey});
      return Response.json({ok: false, code});
    }});
    const response = await checkout(browser('start', startInput));
    assert.equal(response.status, code === 'not_found' ? 404 : 409);
    assert.deepEqual(await response.json(), {ok: false, error: {code}});
    assert.deepEqual(calls.map(call => call.name), ['sb_consume_hold_request', 'sb_checkout_begin']);
  }
});

test('lost create response reuses exact session key and payload, and exposes URL only after attach', async () => {
  const attachStarted = Promise.withResolvers<void>();
  const attachResponse = Promise.withResolvers<Response>();
  let creates = 0;
  let order = firstOrder;
  const {checkout, calls} = fixture({
    sb_checkout_begin: () => orderResult(order),
    'stripe:POST': () => {
      if (++creates === 1) throw new DOMException('timeout', 'TimeoutError');
      return Response.json(stripeSession);
    },
    sb_checkout_current: () => orderResult(order),
    sb_checkout_attach: call => {
      assert.deepEqual(call.body, {p_order_id: orderId, p_session_hash: owner, p_provider_reference: reference,
        p_checkout_url: stripeUrl, p_expires_at: expiry});
      attachStarted.resolve();
      return attachResponse.promise;
    },
  });
  const response = checkout(browser('start', startInput));
  await attachStarted.promise;
  assert.equal((await (await checkout(browser(`current&eventId=${eventId}`))).json()).order.checkoutUrl, undefined);
  order = pending;
  attachResponse.resolve(orderResult(order));
  assert.equal((await (await response).json()).order.checkoutUrl, stripeUrl);
  assert.equal((await (await checkout(browser('start', startInput))).json()).order.id, orderId);
  const [first, second, ...rest] = calls.filter(call => call.name === 'stripe:POST');
  assert.deepEqual(rest, []);
  assert.equal(first.form, second.form);
  assert.equal(first.headers.get('stripe-version'), '2026-11-18.endive');
  assert.equal(first.headers.get('idempotency-key'), `checkout:create:${orderId}`);
  assert.equal(first.headers.get('idempotency-key'), second.headers.get('idempotency-key'));
  assert.ok(first.signal instanceof AbortSignal);
  const form = new URLSearchParams(first.form);
  assert.equal(form.get('expires_at'), String(expiry));
  assert.equal(form.get('line_items[0][price_data][unit_amount]'), '8005');
  assert.equal(form.get('line_items[1][price_data][unit_amount]'), '4005');
  assert.equal(form.get('line_items[0][price_data][currency]'), 'pln');
  assert.equal(form.get('ui_mode'), 'hosted_page');
  assert.equal(form.get('adaptive_pricing[enabled]'), 'false');
  assert.equal(form.get('success_url'), `${origin}/?event=${eventId}&checkout=${orderId}`);
  assert.equal(form.get('cancel_url'), form.get('success_url'));
  assert.ok(!first.form.includes(secret));
  assert.match(new URLSearchParams(first.form).get('integration_identifier') ?? '', /^salesbeyond-[a-p]{8}$/);
});

test('attach uses the provider-returned deadline within the permitted expiry window', async () => {
  const providerExpiry = expiry - 30;
  const providerDeadline = new Date(providerExpiry * 1000).toISOString();
  const {checkout, calls} = fixture({
    sb_checkout_begin: () => orderResult(firstOrder),
    'stripe:POST': () => Response.json({...stripeSession, expires_at: providerExpiry}),
    sb_checkout_attach: call => {
      assert.equal(call.body.p_expires_at, providerExpiry);
      return orderResult({...pending, expiresAt: providerDeadline});
    },
  });
  const response = await checkout(browser('start', startInput));
  assert.equal(response.status, 200);
  const {order} = await response.json();
  assert.equal(order.expiresAt, providerDeadline);
  const [create] = calls.filter(call => call.name === 'stripe:POST');
  assert.equal(new URLSearchParams(create.form).get('expires_at'), String(expiry));
});

test('an attempt that crosses the stored retry window stays unknown without another create', async () => {
  let clock = attempt;
  const unknown = {...firstOrder, status: 'checkout_unknown'};
  const {checkout, calls} = fixture({
    sb_checkout_begin: () => orderResult(clock === attempt ? firstOrder : unknown),
    'stripe:POST': () => {clock += 30_001; throw new Error('timed out');},
    sb_checkout_fail: call => {assert.equal(call.body.p_status, 'checkout_unknown'); return orderResult(unknown);},
  }, () => clock);
  for (let replay = 0; replay < 2; replay++) {
    const response = await checkout(browser('start', startInput));
    const body = await response.json();
    assert.equal(body.order.status, 'checkout_unknown');
    assert.equal(body.order.checkoutUrl, undefined);
  }
  assert.equal(calls.filter(call => call.name === 'stripe:POST').length, 1);
  assert.ok(!calls.some(call => call.name === 'sb_checkout_attach'));
});

test('known attach rejection or mismatched amount expires the Session, while uncertain expiry requires review', async () => {
  for (const [session, rejection, status] of [
    [stripeSession, false, 'failed'],
    [{...stripeSession, amount_total: 1}, false, 'failed'],
    [stripeSession, true, 'review_required'],
  ] as const) {
    const {checkout, calls} = fixture({
      sb_checkout_begin: () => orderResult(firstOrder),
      'stripe:POST': () => Response.json(session),
      sb_checkout_attach: () => Response.json({ok: false, code: 'hold_inactive'}),
      'stripe:POST:expire': () => rejection ? new Response(null, {status: 400}) : Response.json(expired),
      'stripe:GET': () => Response.json(paid),
      sb_checkout_fail: call => orderResult({...firstOrder, status: call.body.p_status}),
    });
    const result = await (await checkout(browser('start', startInput))).json();
    assert.equal(result.order.status, status);
    assert.equal(result.order.checkoutUrl, undefined);
    assert.ok(calls.some(call => call.name === 'stripe:POST:expire'));
    assert.equal(calls.some(call => call.name === 'sb_checkout_attach'), session.amount_total === firstOrder.subtotalMinor);
    assert.deepEqual(calls.filter(call => call.name === 'sb_checkout_fail' || call.name === 'stripe:POST:expire')
      .map(call => call.name === 'sb_checkout_fail' ? [call.body.p_status, call.body.p_error_code] : call.name), rejection
      ? [['review_required', 'checkout_compensation_pending'], 'stripe:POST:expire']
      : [['review_required', 'checkout_compensation_pending'], 'stripe:POST:expire', ['failed', 'checkout_attach_rejected']]);
  }
});

test('lost attach responses recover the order by provider reference without expiring an attached Session', async () => {
  const {checkout, calls} = fixture({
    sb_checkout_begin: () => orderResult(firstOrder),
    'stripe:POST': () => Response.json(stripeSession),
    sb_checkout_attach: () => {throw new Error('result lost after commit');},
    sb_checkout_get: () => orderResult(pending),
  });
  const response = await checkout(browser('start', startInput));
  assert.equal((await response.json()).order.checkoutUrl, stripeUrl);
  assert.equal(calls.filter(call => call.name === 'sb_checkout_attach').length, 2);
  assert.ok(!calls.some(call => call.name === 'stripe:POST:expire'));
});

test('an unsuccessful compensation fence preserves retry identity and never expires Stripe', async () => {
  const {checkout, calls} = fixture({
    sb_checkout_begin: () => orderResult(firstOrder),
    'stripe:POST': () => Response.json(stripeSession),
    sb_checkout_attach: () => Response.json({ok: false, code: 'provider_mismatch'}),
    'stripe:POST:expire': () => Response.json(expired),
    sb_checkout_fail: () => Response.json({ok: false, code: 'not_found'}),
  });
  const response = await checkout(browser('start', startInput));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {ok: false, error: {code: 'backend_unavailable'}});
  assert.ok(!calls.some(call => call.name === 'stripe:POST:expire'));
});

test('losing the committed compensation fence response leaves the order in review for retries', async () => {
  let order: object = firstOrder;
  const {checkout, calls} = fixture({
    sb_checkout_begin: () => orderResult(order),
    'stripe:POST': () => Response.json(stripeSession),
    sb_checkout_attach: () => Response.json({ok: false, code: 'hold_inactive'}),
    sb_checkout_fail: call => {
      order = {...firstOrder, status: call.body.p_status};
      throw new Error('fence committed but response was lost');
    },
  });
  const first = await checkout(browser('start', startInput));
  assert.equal(first.status, 503);
  const retry = await checkout(browser('start', startInput));
  assert.equal(retry.status, 200);
  const body = await retry.json();
  assert.equal(body.order.status, 'review_required');
  assert.equal(body.order.checkoutUrl, undefined);
  assert.deepEqual(calls.filter(call => call.name.startsWith('stripe:')).map(call => call.name), ['stripe:POST']);
});

test('compensation fence returns the Session if a competing attach already committed', async () => {
  const {checkout, calls} = fixture({
    sb_checkout_begin: () => orderResult(firstOrder),
    'stripe:POST': () => Response.json(stripeSession),
    sb_checkout_attach: () => Response.json({ok: false, code: 'event_closed'}),
    sb_checkout_fail: call => {
      assert.equal(call.body.p_status, 'review_required');
      assert.equal(call.body.p_error_code, 'checkout_compensation_pending');
      return orderResult(pending);
    },
  });
  const response = await checkout(browser('start', startInput));
  assert.equal((await response.json()).order.checkoutUrl, stripeUrl);
  assert.ok(!calls.some(call => call.name === 'stripe:POST:expire'));
});

test('unknown attach with no committed reference preserves the attempt without expiring Stripe', async () => {
  const {checkout, calls} = fixture({
    sb_checkout_begin: () => orderResult(firstOrder),
    'stripe:POST': () => Response.json(stripeSession),
    sb_checkout_attach: () => {throw new Error('attach unavailable');},
    sb_checkout_get: () => orderResult(firstOrder),
    sb_checkout_fail: call => {
      assert.equal(call.body.p_status, 'checkout_unknown');
      assert.equal(call.body.p_error_code, 'checkout_attach_unconfirmed');
      return orderResult({...firstOrder, status: 'checkout_unknown'});
    },
  });
  const response = await checkout(browser('start', startInput));
  assert.equal(response.status, 200);
  const {order} = await response.json();
  assert.equal(order.status, 'checkout_unknown');
  assert.equal(order.checkoutUrl, undefined);
  assert.ok(!calls.some(call => call.name === 'stripe:POST:expire'));
});

test('cancel closes reservation only after provider expiry and waits for a racing paid webhook', async () => {
  for (const paymentRace of [false, true]) {
    let reads = 0;
    const {checkout, calls} = fixture({
      sb_checkout_get: () => orderResult(pending),
      'stripe:GET': () => Response.json(reads++ ? paid : stripeSession),
      'stripe:POST:expire': () => paymentRace ? new Response(null, {status: 400}) : Response.json(expired),
      sb_checkout_close: call => {
        assert.deepEqual(call.body, {p_order_id: orderId, p_session_hash: owner, p_provider_reference: reference, p_status: 'cancelled'});
        return orderResult({...pending, status: 'cancelled'});
      },
    });
    const response = await checkout(browser('cancel', {orderId}));
    const body = await response.json();
    assert.equal(body.order.status, paymentRace ? 'pending_payment' : 'cancelled');
    assert.equal(body.order.checkoutUrl, undefined);
    assert.equal(calls.some(call => call.name === 'sb_checkout_close'), !paymentRace);
  }
});

test('invalid signature, modified raw body, replay, size and live events do not touch provider or database', async () => {
  const {webhook: receive, calls} = fixture();
  const original = stripeEvent();
  for (const request of [
    webhook(JSON.stringify(JSON.parse(original)), {original}),
    webhook(original, {now: attempt - 301_000}),
    webhook(original, {now: attempt + 301_000}),
    webhook(stripeEvent(undefined, undefined, {livemode: true})),
    webhook(stripeEvent(undefined, {...stripeSession, livemode: true})),
    new Request(`${origin}/api/stripe-webhook`, {method: 'POST', body: original}),
  ]) assert.equal((await receive(request)).status, 400);
  assert.equal((await receive(webhook('x'.repeat(256 * 1024 + 1)))).status, 413);
  assert.equal(calls.length, 0);
});

test('verified webhook re-fetches authoritative payment and passes duplicate/deferred/mismatch decisions to SQL', async () => {
  const applied: Record<string, unknown>[] = [];
  let authoritative = paid;
  const {webhook: receive} = fixture({
    'stripe:GET': () => Response.json(authoritative),
    sb_checkout_apply: call => {
      applied.push(call.body);
      const mismatch = call.body.p_amount_minor !== firstOrder.subtotalMinor || call.body.p_currency !== firstOrder.currency;
      return orderResult(mismatch ? {...pending, status: 'review_required'} : firstOrder);
    },
  });
  const request = () => webhook(stripeEvent(undefined, {...stripeSession, amount_total: 1, currency: 'usd'}));
  for (const response of await Promise.all([receive(request()), receive(request())])) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {ok: true});
  }
  const expected = {p_provider_event_id: 'evt_fixture', p_provider_reference: reference, p_order_id: orderId,
    p_kind: 'paid', p_amount_minor: firstOrder.subtotalMinor, p_currency: 'PLN'};
  assert.deepEqual(applied, [expected, expected]);
  authoritative = {...paid, amount_total: 42, currency: 'usd'};
  assert.equal((await receive(webhook(stripeEvent(undefined, undefined, {id: 'evt_mismatch'})))).status, 200);
  assert.deepEqual(applied[2], {...expected, p_provider_event_id: 'evt_mismatch', p_amount_minor: 42, p_currency: 'USD'});
  authoritative = {...paid, client_reference_id: foreignId, metadata: {salesbeyond_order_id: foreignId}};
  assert.equal((await receive(request())).status, 200);
  authoritative = {...paid, id: 'cs_test_other'};
  assert.equal((await receive(request())).status, 503);
  authoritative = {...paid, livemode: true};
  assert.equal((await receive(request())).status, 503);
  assert.equal(applied.length, 3);
});

test('completion without paid and stale async failure cannot confirm or release; real failed event reaches inbox', async () => {
  let authoritative = {...stripeSession, status: 'complete'};
  const {webhook: receive, calls} = fixture({
    'stripe:GET': () => Response.json(authoritative),
    sb_checkout_apply: request => {
      assert.equal(request.body.p_kind, 'failed');
      assert.equal(request.body.p_amount_minor, null);
      assert.equal(request.body.p_currency, null);
      return orderResult({...pending, status: 'failed'});
    },
  });
  const failure = () => webhook(stripeEvent('checkout.session.async_payment_failed'));
  assert.equal((await receive(webhook(stripeEvent()))).status, 200);
  assert.equal((await receive(webhook(stripeEvent('checkout.session.async_payment_succeeded')))).status, 503);
  assert.equal((await receive(webhook(stripeEvent('checkout.session.expired')))).status, 200);
  assert.equal((await receive(failure())).status, 200);
  authoritative = {...paid, url: stripeUrl};
  assert.equal((await receive(failure())).status, 200);
  assert.equal(calls.filter(call => call.name === 'sb_checkout_apply').length, 1);
});

test('a restricted Stripe test key can configure sandbox without enabling live or public keys', async () => {
  const noNetwork: typeof fetch = async()=>assert.fail('Configuration status must not use a credential');
  const test = createCheckoutRuntime({...env,STRIPE_SECRET_KEY:'rk_test_fixture'},noNetwork);
  assert.deepEqual(await(await test.checkout(browser('status'))).json(),{ok:true,configured:true,mode:'sandbox'});
  for(const key of ['rk_live_fixture','sk_live_fixture','pk_test_fixture','rk_test_']){
    const disabled=createCheckoutRuntime({...env,STRIPE_SECRET_KEY:key},noNetwork);
    assert.deepEqual(await(await disabled.checkout(browser('status'))).json(),{ok:true,configured:false,mode:'unavailable'});
  }
});
