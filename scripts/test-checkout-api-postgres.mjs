/** Actual Web Request handlers + real disposable PostgreSQL; Stripe transport alone is a fixture. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve,dirname,basename,join} from 'node:path';
import {createHoldRuntime} from '../src/server/holdRuntime.ts';
import {createCheckoutRuntime} from '../src/server/checkoutRuntime.ts';
import {createCartRuntime} from '../src/server/cartRuntime.ts';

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
