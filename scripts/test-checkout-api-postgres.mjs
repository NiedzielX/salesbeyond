/** Actual Web Request handlers + real disposable PostgreSQL; Stripe transport alone is a fixture. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve,dirname,basename,join} from 'node:path';
import {createHoldRuntime} from '../src/server/holdRuntime.ts';
import {createCheckoutRuntime} from '../src/server/checkoutRuntime.ts';
import {createCartRuntime} from '../src/server/cartRuntime.ts';
import {createBuyerOrdersRuntime} from '../src/server/buyerOrdersRuntime.ts';
import {decodeBuyerOrdersCursor, encodeBuyerOrdersCursor} from '../src/domain/buyerOrdersCursor.ts';
import {sessionHash} from '../src/server/holdApi.ts';

const [container,database]=process.argv.slice(2);
assert.match(container??'',/^sb-holds-test-[a-f0-9]{10}$/);
assert.match(database??'',/^[a-z][a-z0-9_]*$/);
const native=process.env.SALESBEYOND_PG_NATIVE_BIN;
const socket=native?resolve(process.env.SALESBEYOND_PG_NATIVE_SOCKET??''):null;
if(native){assert.equal(dirname(dirname(socket)),'/tmp');assert.ok(basename(dirname(socket)).startsWith(container+'-'));}
const executable=native?join(resolve(native),'psql'):'docker';
const args=native?['-h',socket,'-p','56417']:['exec','-i',container,'psql'];
const query=sql=>execFileSync(executable,[...args,'-X','-qAt','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',timeout:15000}).trim();
function literal(value,key=''){
 if(value===null)return 'null';
 if(typeof value==='number'){assert.ok(Number.isSafeInteger(value));return String(value);}
 if(typeof value==='boolean')return value?'true':'false';
 if(Array.isArray(value)&&key==='p_seat_ids')return `array[${value.map(v=>literal(v)).join(',')}]::text[]`;
 const text=typeof value==='string'?value:JSON.stringify(value);
 return `'${text.replaceAll("'","''")}'${typeof value==='object'?'::jsonb':''}`;
}
const eventId='checkout-api-proof';
query(`insert into sb_hold.events(id,status,currency,version,max_seats,hold_seconds,prevent_single,min_seats,companion_policy)
 values('${eventId}','open','PLN',1,4,600,false,1,'optional');
 insert into sb_hold.ticket_types(event_id,id,label,adjustment_minor,sort_order)
 values('${eventId}','standard','Normalny',0,0);
 insert into sb_hold.seats(event_id,seat_id,section_id,row,number,run_id,run_order,price_minor)
 values('${eventId}','a','test',1,1,'test',0,6500),('${eventId}','b','test',1,2,'test',1,6500);`);

const origin='https://salesbeyond.test',signingSecret='whsec_LocalFixtureOnly';
const role=Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url');
const env={SEAT_HOLDS_ENABLED:'1',CHECKOUT_ENABLED:'1',APP_ORIGIN:origin,
 SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SERVICE_ROLE_KEY:`e30.${role}.fixture`,
 HOLD_RATE_LIMIT_SECRET:'local-test-only-rate-secret-32-characters',
 STRIPE_SECRET_KEY:'sk_test_LocalFixtureOnly',STRIPE_WEBHOOK_SECRET:signingSecret};
let session=null,createCount=0,loseCartResponse=false;
const fetcher=async(input,init={})=>{
 const url=new URL(input);
 if(url.hostname==='fixture.supabase.co'){
  const fn=url.pathname.split('/').at(-1);assert.match(fn,/^sb_[a-z_0-9]+$/);
  const body=JSON.parse(init.body);const args=Object.entries(body).map(([key,value])=>{
   assert.match(key,/^p_[a-z_0-9]+$/);return `${key} => ${literal(value,key)}`;
  });
  const result=query(`set role service_role;select public.${fn}(${args.join(',')});`);
  if(fn==='sb_sync_cart'&&loseCartResponse){
   loseCartResponse=false;
   throw new Error('Simulated transport loss after Postgres commit');
  }
  return Response.json(JSON.parse(result));
 }
 assert.equal(url.origin,'https://api.stripe.com','unexpected outbound request');
 if(url.pathname==='/v1/checkout/sessions'&&init.method==='POST'){
  createCount++;assert.equal(new Headers(init.headers).get('Idempotency-Key').startsWith('checkout:create:'),true);
  const form=new URLSearchParams(init.body);assert.equal(form.get('mode'),'payment');
  let total=0;for(let i=0;form.has(`line_items[${i}][quantity]`);i++)total+=Number(form.get(`line_items[${i}][quantity]`))*Number(form.get(`line_items[${i}][price_data][unit_amount]`));
  session??={object:'checkout.session',id:'cs_test_LocalIntegration',mode:'payment',livemode:false,
   status:'open',payment_status:'unpaid',amount_total:total,currency:'pln',
   expires_at:Number(form.get('expires_at')),client_reference_id:form.get('client_reference_id'),
   metadata:{salesbeyond_order_id:form.get('metadata[salesbeyond_order_id]')},
   url:'https://checkout.stripe.com/c/pay/cs_test_LocalIntegration'};
 }else{
  assert.equal(url.pathname,`/v1/checkout/sessions/${session.id}`);
  assert.equal(init.method,'GET');
 }
 return Response.json(session);
};
const holdApi=createHoldRuntime(env,fetcher);
const checkout=createCheckoutRuntime(env,fetcher);
let cookie='';
const request=(path,method='GET',body,owner=cookie)=>new Request(origin+path,{method,
 headers:{Origin:origin,'x-forwarded-for':'127.0.0.1',...(owner?{Cookie:owner}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},
 ...(body===undefined?{}:{body:JSON.stringify(body)})});
async function response(api,path,method='GET',body,owner=cookie){
 const r=await api(request(path,method,body,owner));const json=await r.json();
 assert.equal(r.status,200,JSON.stringify({path,status:r.status,json}));assert.equal(json.ok,true);return json;
}
const initialized=await holdApi(request('/api/seat-api?op=session'));
assert.equal(initialized.status,200);cookie=initialized.headers.get('set-cookie').split(';')[0];
const quoted=await response(holdApi,`/api/seat-api?op=quote-v2&eventId=${eventId}`,'POST',{
 items:[{seatId:'a',ticketTypeId:'standard'},{seatId:'b',ticketTypeId:'standard'}],expectedCatalogVersion:1,avoidSingle:false});
const createdResponse=await holdApi(request(`/api/seat-api?op=create-v2&eventId=${eventId}`,'POST',{
 quoteToken:quoted.quote.quoteToken,idempotencyKey:'local-hold-proof'}));
assert.equal(createdResponse.status,201);const source=(await createdResponse.json()).hold;
const payload={eventId,holdId:source.id,idempotencyKey:source.id};
const started=await response(checkout.checkout,'/api/checkout?op=start','POST',payload);
assert.equal(started.order.status,'pending_payment');assert.equal(started.order.subtotalMinor,13000);
assert.equal(started.order.checkoutUrl,session.url);
const replay=await response(checkout.checkout,'/api/checkout?op=start','POST',payload);
assert.equal(replay.order.id,started.order.id);assert.equal(createCount,1);
await response(holdApi,`/api/seat-api?op=hold-v2&holdId=${source.id}`,'DELETE');
const inventory=await response(holdApi,`/api/seat-api?op=inventory&eventId=${eventId}&sectionId=test`);
assert.ok(inventory.seats.every(s=>s.status==='held'),'old hold release must not free order seats');
const foreign=await checkout.checkout(request(`/api/checkout?op=get&orderId=${started.order.id}`,'GET',undefined,'__Host-salesbeyond_fan='+'f'.repeat(64)));
assert.equal(foreign.status,404);

session={...session,status:'complete',payment_status:'paid',url:null};
const raw=JSON.stringify({object:'event',id:'evt_LocalIntegration',type:'checkout.session.completed',livemode:false,data:{object:session}});
const timestamp=Math.floor(Date.now()/1000);
const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(signingSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
const digest=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}.${raw}`));
const signature=Buffer.from(digest).toString('hex');
const webhook=sig=>checkout.webhook(new Request(origin+'/api/stripe-webhook',{method:'POST',headers:{'Stripe-Signature':sig},body:raw}));
assert.equal((await webhook(`t=${timestamp},v1=${'0'.repeat(64)}`)).status,400);
const beforePaid=await response(checkout.checkout,`/api/checkout?op=get&orderId=${started.order.id}`);
assert.equal(beforePaid.order.status,'pending_payment');
for(let i=0;i<2;i++)assert.equal((await webhook(`t=${timestamp},v1=${signature}`)).status,200);
const paid=await response(checkout.checkout,`/api/checkout?op=current&eventId=${eventId}`);
assert.equal(paid.order.status,'paid');assert.equal(paid.order.subtotalMinor,source.subtotalMinor);
assert.equal(paid.order.checkoutUrl,undefined);
assert.equal(query(`select count(*) from sb_hold.seats where event_id='${eventId}' and state='sold' and active_hold is null and active_order is null;`),'2');
console.log(JSON.stringify({proof:'Web API + real isolated PostgreSQL, Stripe fixture only',snapshot:true,singleSession:createCount,oldReleaseSafe:true,foreignOwnerRejected:true,invalidSignatureRejected:true,duplicateWebhookSafe:true,paid:true,soldSeats:2}));


const cartEvent='cart-api-proof';
query(`insert into sb_hold.events(id,status,min_seats) values('${cartEvent}','open',2);
 insert into sb_hold.ticket_types(event_id,id,label,adjustment_minor,sort_order) values('${cartEvent}','standard','Standard',0,0);
 insert into sb_hold.seats(event_id,seat_id,section_id,row,number,run_id,run_order,price_minor)
 values('${cartEvent}','a','test',1,1,'test',0,6500),('${cartEvent}','b','test',1,2,'test',1,6500);`);
const cart=createCartRuntime(env,fetcher);
const status=await response(cart,'/api/cart?op=status');
assert.equal(status.configured,true);
const firstAdd={eventId:cartEvent,items:[{seatId:'a',ticketTypeId:'standard'}],expectedCatalogVersion:1,
 expectedHoldId:null,idempotencyKey:'cart-first-add'};
loseCartResponse=true;
const lost=await cart(request('/api/cart','POST',firstAdd));
assert.equal(lost.status,502);
assert.equal((await lost.json()).error.code,'backend_unavailable');
const restored=await response(holdApi,`/api/seat-api?op=current-v2&eventId=${cartEvent}`);
assert.equal(restored.hold.items.length,1);
assert.deepEqual((await response(cart,'/api/cart','POST',firstAdd)).hold,restored.hold);
const attemptsBefore=createCount;
const tooFew=await checkout.checkout(request('/api/checkout?op=start','POST',
 {eventId:cartEvent,holdId:restored.hold.id,idempotencyKey:restored.hold.id}));
assert.equal(tooFew.status,409);
assert.equal((await tooFew.json()).error.code,'below_minimum');
assert.equal(createCount,attemptsBefore);
const secondAdd={...firstAdd,items:[...firstAdd.items,{seatId:'b',ticketTypeId:'standard'}],
 expectedHoldId:restored.hold.id,idempotencyKey:'cart-second-add'};
const updated=await response(cart,'/api/cart','POST',secondAdd);
assert.notEqual(updated.hold.id,restored.hold.id);
assert.equal(updated.hold.expiresAt,restored.hold.expiresAt);
const stale=await cart(request('/api/cart','POST',firstAdd));
assert.equal(stale.status,409);
assert.equal((await stale.json()).error.holdId,updated.hold.id);
const foreignCart=await cart(request('/api/cart','POST',firstAdd,'__Host-salesbeyond_fan='+'f'.repeat(64)));
assert.equal(foreignCart.status,409);
assert.equal((await foreignCart.json()).error.code,'held');
const clear={...secondAdd,items:[],expectedHoldId:updated.hold.id,idempotencyKey:'cart-clear-all'};
assert.deepEqual(await response(cart,'/api/cart','POST',clear),{ok:true,hold:null});
assert.equal((await response(holdApi,`/api/seat-api?op=current-v2&eventId=${cartEvent}`)).hold,null);
console.log(JSON.stringify({proof:'Cart Web API + real isolated PostgreSQL',lostResponseRecovered:true,
 sameKeyReplayed:true,staleReplayRejected:true,foreignConflict:true,deadlinePreserved:true,clear:true,belowMinimumBeforeStripe:true}));

// History uses the production handlers and two read-only RPCs on the actual catalog events.
const ordersEvent = 'enea-demo';
const altOrdersEvent = 'enea-demo-alt';
const ownSecret = 'a'.repeat(64);
const foreignSecret = 'b'.repeat(64);
const ownHash = await sessionHash(ownSecret);
const foreignHash = await sessionHash(foreignSecret);
const ordersCookie = `__Host-salesbeyond_fan=${ownSecret}`;
const foreignOrdersCookie = `__Host-salesbeyond_fan=${foreignSecret}`;
const emptyOrdersCookie = `__Host-salesbeyond_fan=${'c'.repeat(64)}`;
const historyId = suffix => `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
const historyAt = microseconds => `2026-03-01T04:05:06.${String(microseconds).padStart(6, '0')}Z`;
const plainItem = {seatId: '101-1-2', ticketTypeId: 'standard', priceMinor: 6500};
const wheelchair = {seatId: 'I-3-23-35', ticketTypeId: 'standard', priceMinor: 6500,
 kind: 'wheelchair_bay', pairId: 'history-pair', pairedSeatId: 'I-3-23-36'};
const companion = {seatId: 'I-3-23-36', ticketTypeId: 'reduced', priceMinor: 5500,
 kind: 'companion_seat', pairId: 'history-pair', pairedSeatId: 'I-3-23-35'};
const extraPaymentFields = {providerReference: 'cs_test_Private', checkoutUrl: 'https://checkout.stripe.com/private',
 holdId: historyId(42), note: {providerEventId: 'evt_Private'}};
const cleanPaidItems = [wheelchair, companion];

function seedHistory(event, owner, suffix, at, status = 'failed') {
 const id = historyId(suffix);
 const paidItems = cleanPaidItems.map(item => ({...item, ...extraPaymentFields}));
 const items = status === 'paid' ? paidItems : [{...plainItem, ...extraPaymentFields}];
 const subtotal = items.reduce((sum, item) => sum + item.priceMinor, 0);
 const linked = ['pending_payment', 'paid', 'cancelled', 'expired'].includes(status);
 query(`with held as (
   insert into sb_hold.holds(event_id,session_hash,status,expires_at,items,subtotal_minor,version,currency,idempotency_key,request_hash)
   values(${literal(event)},${literal(owner)},'released','2026-03-01T04:15:06Z',${literal(items)},${subtotal},3,'PLN',
    'history-hold-${suffix}',sha256('history-hold-${suffix}'::bytea)) returning id
 ) insert into sb_hold.checkout_orders(id,event_id,hold_id,session_hash,idempotency_key,status,
   hold_expires_at,version,currency,subtotal_minor,items,first_attempt_at,requested_expires_at,
   provider_reference,checkout_url,expires_at)
 select '${id}',${literal(event)},held.id,${literal(owner)},'history-order-${suffix}',${literal(status)},
   '2026-03-01T04:15:06Z',3,'PLN',${subtotal},${literal(items)},${literal(at)},1772340000,
   ${literal(linked ? `cs_test_History${suffix}` : null)},
   ${literal(linked ? `https://checkout.stripe.com/c/pay/cs_test_History${suffix}` : null)},
   ${literal(linked ? '2026-03-01T04:30:06Z' : null)} from held;`);
 return id;
}

const ownOrders = [
 [101, 900, 'paid'], [102, 800, 'pending_payment'], [103, 700, 'failed'], [104, 600, 'review_required'],
 [120, 500, 'cancelled'], [119, 500, 'expired'], [107, 499, 'checkout_unknown'], [108, 498, 'creating_checkout'],
 [109, 400], [110, 301], [129, 300], [112, 200], [113, 100], [114, 90], [115, 80],
];
const ownOrderIds = ownOrders.map(([suffix, micros, status]) => seedHistory(ordersEvent, ownHash, suffix, historyAt(micros), status));
const altOrderIds = Array.from({length: 6}, (_, i) => seedHistory(altOrdersEvent, ownHash, 200 + i, historyAt(400 - i)));
const foreignId = seedHistory(ordersEvent, foreignHash, 300, historyAt(450));
const foreignAltIds = Array.from({length: 5}, (_, i) => seedHistory(altOrdersEvent, foreignHash, 310 + i, historyAt(400 - i)));
query(`update sb_hold.seats set active_order='${ownOrderIds[1]}',expires_at='2026-03-01T04:30:06Z'
 where event_id='${ordersEvent}' and seat_id=(select seat_id from sb_hold.seats where event_id='${ordersEvent}'
   and state='available' and active_order is null and active_hold is null order by seat_id limit 1);
 insert into sb_hold.request_buckets(request_key,bucket,request_count)
 values(repeat('9',64),floor(extract(epoch from clock_timestamp())/60),19);`);

let historyCalls = 0;
const historyFetcher = async (input, init) => {
 historyCalls++;
 const url = new URL(input);
 assert.equal(url.origin, 'https://fixture.supabase.co');
 const match = /^\/rest\/v1\/rpc\/(sb_buyer_orders_(?:list|get))$/.exec(url.pathname);
 assert.ok(match, `Unexpected buyer orders outbound request: ${url.pathname}`);
 const body = JSON.parse(init.body);
 const keys = match[1].endsWith('list') ? ['p_event_id', 'p_session_hash', 'p_before_at', 'p_before_id']
   : ['p_event_id', 'p_session_hash', 'p_order_id'];
 assert.deepEqual(Object.keys(body), keys);
 const rpcArgs = keys.map(key => `${key} => ${literal(body[key], key)}`);
 return Response.json(JSON.parse(query(`begin read only; set local timezone='Pacific/Auckland';
  set local role service_role; select public.${match[1]}(${rpcArgs.join(',')}); commit;`)));
};
const buyerOrders = createBuyerOrdersRuntime({CHECKOUT_ENABLED: '0', APP_ORIGIN: origin,
 SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY}, historyFetcher);
const listPath = (event, cursor) => `/api/orders?op=list&eventId=${event}${cursor === undefined ? '' : `&cursor=${cursor}`}`;
const getPath = (event, id) => `/api/orders?op=get&eventId=${event}&orderId=${id}`;
const historyGet = async (path, owner = ordersCookie, status = 200, method = 'GET', headers = {}) => {
 const result = await buyerOrders(new Request(origin + path, {method, headers: {Cookie: owner, ...headers}}));
 assert.equal(result.status, status, path);
 assert.equal(result.headers.get('cache-control'), 'no-store');
 assert.equal(result.headers.get('vary'), 'Cookie, Origin');
 assert.equal(result.headers.get('set-cookie'), null);
 if (status === 405) assert.equal(result.headers.get('allow'), 'GET');
 return result.json();
};
const dbSnapshot = () => query(`select jsonb_build_array(
 (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from sb_hold.checkout_orders o),
 (select md5(string_agg(to_jsonb(h)::text,',' order by id)) from sb_hold.holds h),
 (select md5(string_agg(to_jsonb(s)::text,',' order by event_id,seat_id)) from sb_hold.seats s),
 (select md5(string_agg(to_jsonb(b)::text,',' order by request_key,bucket)) from sb_hold.request_buckets b),
 (select md5(string_agg(to_jsonb(q)::text,',' order by id)) from sb_hold.quotes q),
 (select md5(string_agg(to_jsonb(w)::text,',' order by provider_event_id)) from sb_hold.checkout_webhook_inbox w));`);
const startSnapshot = dbSnapshot();
const noOrders = {ok: true, orders: [], nextCursor: null};
const notFound = {ok: false, error: {code: 'not_found'}};
for (const missing of ['', '__Host-salesbeyond_fan=malformed']) {
 assert.deepEqual(await historyGet(listPath(ordersEvent), missing), noOrders);
 assert.deepEqual(await historyGet(getPath(ordersEvent, ownOrderIds[0]), missing, 404), notFound);
}
const bad = {ok: false, error: {code: 'invalid_request'}};
const canonicalCursor = encodeBuyerOrdersCursor({at: historyAt(500), id: historyId(120)});
const duplicateCursorKey = Buffer.from(`{"at":"${historyAt(500)}","at":"${historyAt(500)}","id":"${historyId(120)}"}`).toString('base64url');
for (const path of [listPath('unknown'), '/api/orders?op=list', listPath(ordersEvent, ''),
 listPath(ordersEvent, 'A'.repeat(257)), listPath(ordersEvent, `${canonicalCursor}=`), listPath(ordersEvent, duplicateCursorKey),
 `${listPath(ordersEvent)}&%6fp=list`, `${listPath(ordersEvent)}&eventId=${ordersEvent}`,
 `${listPath(ordersEvent, canonicalCursor)}&cursor=${canonicalCursor}`, `${listPath(ordersEvent)}&orderId=${foreignId}`,
 `${getPath(ordersEvent, ownOrderIds[0])}&orderId=${foreignId}`, `${getPath(ordersEvent, ownOrderIds[0])}&cursor=${canonicalCursor}`]) {
 assert.deepEqual(await historyGet(path, ordersCookie, 400), bad);
}
assert.deepEqual(await historyGet(getPath(ordersEvent, 'malformed'), ordersCookie, 404), notFound);
assert.deepEqual(await historyGet(`/api/orders?op=get&eventId=${ordersEvent}`, ordersCookie, 404), notFound);
await historyGet(listPath(ordersEvent), ordersCookie, 405, 'POST');
await historyGet(listPath(ordersEvent), ordersCookie, 403, 'GET', {Origin: 'https://other.test'});
await historyGet(listPath(ordersEvent), ordersCookie, 403, 'GET', {'Sec-Fetch-Site': 'cross-site'});
await historyGet(`${listPath(ordersEvent)}&unknown=${'A'.repeat(1025)}`, ordersCookie, 413);
await historyGet(listPath(ordersEvent), ordersCookie, 413, 'GET', {'Content-Length': '1'});
assert.equal(historyCalls, 0);
assert.deepEqual(await historyGet(listPath(ordersEvent), emptyOrdersCookie), noOrders);

const first = await historyGet(listPath(ordersEvent));
const verifyPage = (page, ids, next) => {
 assert.deepEqual(Object.keys(page).sort(), ['nextCursor', 'ok', 'orders']);
 assert.equal(page.ok, true);
 assert.deepEqual(page.orders.map(order => order.id), ids);
 for (const order of page.orders) {
  assert.deepEqual(Object.keys(order).sort(), ['createdAt', 'currency', 'eventId', 'id', 'itemCount', 'status', 'subtotalMinor']);
 }
 assert.deepEqual(decodeBuyerOrdersCursor(page.nextCursor), next);
 assert.equal(page.nextCursor === null, next === null);
};
verifyPage(first, ownOrderIds.slice(0, 5), {at: historyAt(500), id: ownOrderIds[4]});
assert.deepEqual(first.orders.map(order => order.createdAt), ownOrders.slice(0, 5).map(([, micros]) => historyAt(micros)));
assert.equal(first.orders[0].itemCount, 2);
assert.equal(first.nextCursor, canonicalCursor);
assert.equal(dbSnapshot(), startSnapshot, 'initial history reads altered database state');

const newer = seedHistory(ordersEvent, ownHash, 130, historyAt(950));
const beforeRemaining = dbSnapshot();
const second = await historyGet(listPath(ordersEvent, first.nextCursor));
verifyPage(second, ownOrderIds.slice(5, 10), {at: historyAt(301), id: ownOrderIds[9]});
const third = await historyGet(listPath(ordersEvent, second.nextCursor));
verifyPage(third, ownOrderIds.slice(10), null);
assert.equal(third.orders[0].createdAt, historyAt(300));
assert.ok(third.orders[0].id > second.orders[4].id, 'microsecond mismatch must outweigh reverse UUID');
assert.deepEqual([...first.orders, ...second.orders, ...third.orders].map(order => order.id), ownOrderIds);
assert.equal((await historyGet(listPath(ordersEvent))).orders[0].id, newer);

const altFirst = await historyGet(listPath(altOrdersEvent));
verifyPage(altFirst, altOrderIds.slice(0, 5), {at: historyAt(396), id: altOrderIds[4]});
const altLast = await historyGet(listPath(altOrdersEvent, altFirst.nextCursor));
verifyPage(altLast, altOrderIds.slice(5), null);
const exactlyFive = await historyGet(listPath(altOrdersEvent), foreignOrdersCookie);
verifyPage(exactlyFive, foreignAltIds, null);
const foreignBoundary = encodeBuyerOrdersCursor({at: historyAt(450), id: foreignId});
verifyPage(await historyGet(listPath(ordersEvent, foreignBoundary)), ownOrderIds.slice(8, 13),
 {at: historyAt(100), id: ownOrderIds[12]});
verifyPage(await historyGet(listPath(ordersEvent, altFirst.nextCursor)), ownOrderIds.slice(9, 14),
 {at: historyAt(90), id: ownOrderIds[13]});
assert.deepEqual(await historyGet(listPath(ordersEvent, encodeBuyerOrdersCursor({at: historyAt(80), id: ownOrderIds[14]}))), noOrders);
assert.deepEqual(await historyGet(`${listPath(ordersEvent)}&owner=${foreignHash}&session=${foreignSecret}&status=expired&price=0`),
 await historyGet(listPath(ordersEvent)));

for (const [path, owner] of [[getPath(ordersEvent, ownOrderIds[0]), foreignOrdersCookie],
 [getPath(altOrdersEvent, ownOrderIds[0]), ordersCookie], [getPath(ordersEvent, foreignId), ordersCookie],
 [getPath(ordersEvent, historyId(400)), ordersCookie]]) {
 assert.deepEqual(await historyGet(path, owner, 404), notFound);
}
assert.deepEqual(await historyGet(getPath(ordersEvent, ownOrderIds[0])), {ok: true, order: {
 id: ownOrderIds[0], eventId: ordersEvent, status: 'paid', subtotalMinor: 12000, currency: 'PLN', items: cleanPaidItems,
}});
for (const [i, [, , status = 'failed']] of ownOrders.slice(1, 8).entries()) {
 const detail = await historyGet(getPath(ordersEvent, ownOrderIds[i + 1]));
 assert.deepEqual(detail.order, {id: ownOrderIds[i + 1], eventId: ordersEvent, status,
  subtotalMinor: 6500, currency: 'PLN', items: [plainItem]});
}
assert.equal(dbSnapshot(), beforeRemaining, 'history changed snapshot, reservation state, webhook or mutation quota');

const direct = (op, owner, tail) => JSON.parse(query(`begin read only; set local role service_role;
 select public.sb_buyer_orders_${op}('${ordersEvent}',${literal(owner)},${tail}); commit;`));
assert.equal(direct('list', ownHash, 'null,null').orders.length, 6);
assert.deepEqual(direct('get', ownHash, literal(ownOrderIds[0])).order.items, cleanPaidItems);
for (const owner of [null, '', 'z'.repeat(64), 'a'.repeat(65)]) {
 assert.deepEqual(direct('list', owner, 'null,null'), {ok: false, code: 'invalid_request'});
 assert.deepEqual(direct('get', owner, literal(ownOrderIds[0])), {ok: false, code: 'invalid_request'});
}
assert.deepEqual(direct('list', ownHash, `${literal(historyAt(500))},null`), {ok: false, code: 'invalid_request'});
assert.deepEqual(direct('list', ownHash, `'infinity',${literal(ownOrderIds[0])}`), {ok: false, code: 'invalid_request'});
assert.equal(query(`select count(*)=4 and bool_and(p.provolatile='s' and 'search_path=pg_catalog'=any(p.proconfig)
 and p.prosecdef=(n.nspname='sb_hold') and not has_function_privilege('anon',p.oid,'execute')
 and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute'))
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname,p.proname) in (('public','sb_buyer_orders_list'),('public','sb_buyer_orders_get'),
 ('sb_hold','buyer_orders_list'),('sb_hold','buyer_orders_get'));`), 't');
for (const role of ['anon', 'authenticated']) {
 query(`set role ${role}; do $verify$
 begin
  begin perform public.sb_buyer_orders_get('${ordersEvent}', '${ownHash}', '${ownOrderIds[0]}'::uuid);
   raise exception 'anonymous or authenticated detail execution unexpectedly succeeded';
  exception when insufficient_privilege then null; end;
  begin perform public.sb_buyer_orders_list('${ordersEvent}', '${ownHash}', null, null);
   raise exception 'anonymous or authenticated list execution unexpectedly succeeded';
  exception when insufficient_privilege then null; end;
  begin perform id from sb_hold.checkout_orders;
   raise exception 'anonymous or authenticated table access unexpectedly succeeded';
  exception when insufficient_privilege then null; end;
 end $verify$;`);
}
assert.equal(query(`select not has_schema_privilege('service_role','sb_hold','usage')
 and not has_table_privilege('service_role','sb_hold.checkout_orders','select');`), 't');
console.log(JSON.stringify({proof: 'Buyer orders Web API + real PostgreSQL in read-only transactions', stripeDisabled: true,
 ownHistory: ownOrderIds.length, foreignRowsScoped: true, pages: [0, 5, 6, 15], exactMicroseconds: true,
 sessionAndEventScoped: true, onlyPublicFields: true, malformedRejected: true, budgetAndStateUnchanged: true, grants: true}));
