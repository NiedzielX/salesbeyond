import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {eventCatalog,seatsForEvent} from '../../../src/data/event.ts';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.QA_URL??'http://127.0.0.1:4198';
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Local fixture only');
const out='/tmp/salesbeyond-cart-final';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const results=[];
try{
 for(const width of [1440,390]){
  const mobile=width===390,eventId='enea-demo',event=eventCatalog.find(e=>e.id===eventId),catalog=seatsForEvent(eventId);
  const ids=mobile?['III-3-23-35','III-3-23-36']:['101-1-13','101-1-14'];
  let hold=null,heldNext=false,unknownNext=false,checkoutOrder=null;
  const deadline=new Date(Date.now()+600000).toISOString(),ledger=new Map(),history=new Map(),calls=[],ops=[],errors=[],expectedConsole=[];
  const page=await browser.newPage({viewport:{width,height:mobile?844:900},hasTouch:mobile,reducedMotion:'reduce'});page.setDefaultTimeout(25000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()!=='error')return;const text=m.text();if(m.location().url.includes('/api/cart')&&(/409/.test(text)||/ERR_FAILED/.test(text)))expectedConsole.push(text);else errors.push(text);});
  await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return ['webgl','webgl2'].includes(t)?null:original.call(this,t,...a);};});
  await page.route('**/api/checkout?**',async r=>{
   assert.equal(r.request().method(),'GET','Checkout fixture never writes');
   const op=new URL(r.request().url()).searchParams.get('op');
   if(op==='status'&&!checkoutOrder){
    await page.locator('.basket').waitFor();
    assert.equal(await page.locator('.basket').getByText(mobile?'Your seats are in checkout. Follow your order below.':'Twoje miejsca są w zamówieniu. Kontynuuj poniżej.',{exact:true}).count(),0,'Loading does not invent an order');
   }
   return r.fulfill({json:op==='status'?{ok:true,configured:!!checkoutOrder,mode:checkoutOrder?'sandbox':'unavailable'}:{ok:true,order:checkoutOrder}});
  });
  await page.route('**/api/seat-api?**',async r=>{
   const u=new URL(r.request().url()),op=u.searchParams.get('op');ops.push({op,method:r.request().method()});assert.equal(r.request().method(),'GET','No legacy writes');
   if(op==='status')return r.fulfill({json:{ok:true,configured:true,mode:'service'}});
   if(op==='session')return r.fulfill({json:{ok:true}});
   if(op==='current-v2'||op==='current')return r.fulfill({json:{ok:true,hold}});
   if(op==='hold-v2')return r.fulfill({json:{ok:true,hold:history.get(u.searchParams.get('holdId'))??hold}});
   assert.equal(op,'inventory');assert.equal(u.searchParams.get('eventId'),eventId);
   const head={ok:true,eventId,status:'open',version:5,currency:'PLN',maxSeats:event.selectionPolicy.maxSeats,holdSeconds:600,preventSingle:false,selectionPolicy:event.selectionPolicy,ticketTypes:event.ticketTypes,defaultTicketTypeId:'standard'};
   const section=u.searchParams.get('sectionId');
   if(!section)return r.fulfill({json:{...head,sections:[]}});
   return r.fulfill({json:{...head,seats:catalog.filter(s=>s.sectorId===section).map(s=>({seatId:s.id,sectionId:section,row:s.row,number:s.number,priceMinor:Math.round(s.price*100),kind:s.kind,...(s.pairId?{pairId:s.pairId,pairedSeatId:s.pairedSeatId}:{}),status:hold?.items.some(i=>i.seatId===s.id)?'held':'available'}))}});
  });
  await page.route('**/api/cart**',async r=>{
   if(r.request().method()==='GET')return r.fulfill({json:{ok:true,configured:true,mode:'service'}});
   assert.equal(r.request().method(),'POST');const body=r.request().postDataJSON();calls.push(body);
   assert.equal(body.eventId,eventId);assert.equal(body.expectedCatalogVersion,5);
   const known=ledger.get(body.idempotencyKey);
   if(known){assert.deepEqual(known.body,body);if(known.resultId!==(hold?.id??null))return r.fulfill({status:409,json:{ok:false,error:{code:'cart_conflict'}}});return r.fulfill({json:{ok:true,hold}});}
   assert.equal(body.expectedHoldId,hold?.id??null,'CAS expected current snapshot');
   if(heldNext){heldNext=false;return r.fulfill({status:409,json:{ok:false,error:{code:'held',seatIds:[body.items.at(-1).seatId]}}});}
   if(unknownNext){unknownNext=false;return r.abort('failed');} // Deliberately lost before commit; current still returns old snapshot.
   if(hold)history.set(hold.id,{...hold,status:'released'});
   if(!body.items.length)hold=null;
   else{
    const items=body.items.map(i=>{const s=catalog.find(s=>s.id===i.seatId);assert.ok(s);const type=event.ticketTypes.find(t=>t.id===i.ticketTypeId);assert.ok(type);return {...i,priceMinor:Math.round(s.price*100)+type.adjustmentMinor,kind:s.kind,...(s.pairId?{pairId:s.pairId,pairedSeatId:s.pairedSeatId}:{})};});
    hold={id:randomUUID(),eventId,status:'active',version:5,currency:'PLN',expiresAt:deadline,items,subtotalMinor:items.reduce((sum,i)=>sum+i.priceMinor,0)};history.set(hold.id,hold);
   }
   ledger.set(body.idempotencyKey,{body,resultId:hold?.id??null});return r.fulfill({json:{ok:true,hold}});
  });
  const activate=l=>mobile?l.tap():l.click();
  async function preview(id){await page.evaluate(id=>{const u=new URL(location.href);u.searchParams.set('seat',id);history.pushState({},'',u);dispatchEvent(new PopStateEvent('popstate'));},id);await page.waitForFunction(id=>{const b=[...document.querySelectorAll('.ticket-data b')].map(e=>e.textContent);return `${b[0]}-${Number(b[1])}-${Number(b[2])}`===id;},id);}
  await page.goto(`${base}/?event=${eventId}&seat=${ids[0]}&lang=${mobile?'en':'pl'}`);
  const basket=page.locator('.basket'),add=page.locator('.add-to-basket');
  await page.waitForFunction(()=>!!document.querySelector('.add-to-basket:not(:disabled)'));
  assert.equal(await page.locator('.hold-panel').count(),0,'No separate reservation panel');
  await activate(add);await page.waitForFunction(n=>document.querySelectorAll('.basket-seats li').length===n,1);
  await basket.locator('.basket-clock').waitFor();assert.equal(calls.length,1,'One add gesture reserves');
  assert.equal(hold.expiresAt,deadline);assert.deepEqual(hold.items.map(i=>i.seatId),[ids[0]]);
  if(mobile){
   await preview(ids[1]);await activate(add);await page.waitForFunction(()=>document.querySelectorAll('.basket-seats li').length===2);
   assert.deepEqual(hold.items.map(i=>i.seatId),ids);assert.equal(hold.expiresAt,deadline);
  }
  if(!mobile){
   const firstHold=hold.id;
   await preview(ids[1]);await activate(add);await page.waitForFunction(()=>document.querySelectorAll('.basket-seats li').length===2);
   assert.notEqual(hold.id,firstHold);assert.equal(hold.expiresAt,deadline);
   await basket.getByRole('combobox').first().selectOption('reduced');
   await page.waitForFunction(()=>document.querySelector('.basket-seats select')?.value==='reduced'&&!document.querySelector('.basket-clear')?.disabled);
   assert.equal(hold.items.find(i=>i.seatId===ids[0]).ticketTypeId,'reduced');
   await page.reload();await basket.locator('.basket-clock').waitFor();assert.equal(await basket.locator('li').count(),2);
   await basket.getByRole('button',{name:'Usuń miejsce 14 z sektora 101',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.basket-seats li').length===1);
   heldNext=true;await preview('101-1-15');await activate(add);await basket.getByText('Ktoś właśnie zablokował część miejsc. Zmień wybór i sprawdź go ponownie.',{exact:true}).waitFor();
   assert.equal(await basket.locator('li').count(),1,'Conflict keeps original basket');
   unknownNext=true;await activate(add);await basket.locator('.basket-retry').waitFor();
   const uncertain=calls.at(-1);assert.equal(hold.items.length,1,'Recovery read observes previous snapshot');assert.equal(await add.isDisabled(),true);
   await page.reload();await basket.locator('.basket-retry').waitFor();assert.equal(await add.isDisabled(),true,'Reload preserves mutation fence');
   await basket.locator('.basket-retry').click();await page.waitForFunction(()=>document.querySelectorAll('.basket-seats li').length===2&&!document.querySelector('.basket-clear')?.disabled);
   assert.deepEqual(calls.at(-1),uncertain,'Exact same body/key after reload');assert.equal(hold.expiresAt,deadline);
  }
  await basket.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await basket.screenshot({path:`${out}/${width}-basket.png`});
  if(mobile){await activate(basket.getByRole('button',{name:'Remove seat 35 from section III-3',exact:true}));}
  else await basket.locator('.basket-clear').click();
  await page.waitForFunction(()=>document.querySelectorAll('.basket-seats li').length===0);
  assert.equal(hold,null);assert.equal(await basket.locator('.basket-clock').count(),0);
  assert.equal(await page.locator('.hold-panel').count(),0);assert.deepEqual(errors,[]);
  const seat=catalog.find(s=>s.id===ids[0]);
  checkoutOrder={id:randomUUID(),holdId:randomUUID(),eventId,status:'pending_payment',currency:'PLN',subtotalMinor:Math.round(seat.price*100),expiresAt:deadline,items:[{seatId:seat.id,ticketTypeId:'standard',priceMinor:Math.round(seat.price*100),kind:seat.kind,...(seat.pairId?{pairId:seat.pairId,pairedSeatId:seat.pairedSeatId}:{})}]};
  await page.reload();await page.locator('.checkout-panel').waitFor();
  await basket.getByText(mobile?'Your seats are in checkout. Follow your order below.':'Twoje miejsca są w zamówieniu. Kontynuuj poniżej.',{exact:true}).waitFor();
  assert.equal(await basket.getByText(mobile?'Choose a seat on the map or in the stands and add it to your basket.':'Wybierz miejsce na planie lub w widoku trybun i dodaj je do koszyka.',{exact:true}).count(),0);
  await basket.screenshot({path:`${out}/${width}-checkout-basket.png`});assert.deepEqual(errors,[]);
  results.push({width,eventId,localFixture:true,oneClickReserves:true,compactSingleBasket:true,deadlineInherited:true,checkoutEmptyState:true,recoveryAfterReload:!mobile,conflictKeepsPrevious:!mobile,unknownBeforeCommitExactRetry:!mobile,atomicPairRemoval:mobile,allLegacyCallsReadOnly:true,cleanup:true,errors,expectedConsole,requests:calls.length});await page.close();
 }
}finally{await writeFile(`${out}/results.json`,JSON.stringify(results,null,2));await browser.close();}
