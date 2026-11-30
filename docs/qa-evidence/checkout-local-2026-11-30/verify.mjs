import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {seatsForEvent,resolveEvent} from '../../../src/data/event.ts';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.C4B_PREVIEW??'http://127.0.0.1:4190';
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname));
const out='/tmp/salesbeyond-c4b-browser';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const results=[];
try{
 for(const width of [1440,390]){
  const en=width===390,eventId=en?'enea-demo-alt':'enea-demo',event=resolveEvent(eventId);
  const catalog=seatsForEvent(eventId),ids=['101-1-1','101-1-2'];
  const items=ids.map((seatId,i)=>({seatId,ticketTypeId:i?'reduced':'standard',priceMinor:Math.round(catalog.find(s=>s.id===seatId).price*100)+(i?event.ticketTypes.find(t=>t.id==='reduced').adjustmentMinor:0)}));
  const holdId='20000000-0000-4000-8000-000000000001',orderId='20000000-0000-4000-8000-000000000002';
  const subtotalMinor=items.reduce((sum,i)=>sum+i.priceMinor,0),expiresAt=new Date(Date.now()+1860000).toISOString();
  const hold={id:holdId,eventId,status:'active',expiresAt:new Date(Date.now()+600000).toISOString(),version:4,currency:'PLN',subtotalMinor,items};
  let order=null,holdActive=true;const starts=[],legacyWrites=[],errors=[];
  const page=await browser.newPage({viewport:{width,height:en?844:900},hasTouch:en,reducedMotion:'reduce'});page.setDefaultTimeout(25000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({eventId,holdId,ids})=>{
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(t,...a){return ['webgl','webgl2'].includes(t)?null:original.call(this,t,...a);};
   localStorage.setItem(`salesbeyond:${eventId}:fan:v2:full`,JSON.stringify({version:1,scope:'full',cart:ids,ticketTypeBySeat:{[ids[0]]:'standard',[ids[1]]:'reduced'},sector:'101',row:1,seatId:ids[0],view:'seat',surface:'map'}));
   localStorage.setItem(`salesbeyond:seat-hold:${eventId}`,holdId);
  },{eventId,holdId,ids});
  await page.route('**/api/seat-api?**',async route=>{
   const u=new URL(route.request().url()),op=u.searchParams.get('op');let json={ok:true};
   if(op==='status')json={...json,configured:true,mode:'service'};
   else if(op==='session')json={...json};
   else if(op==='current-v2'||op==='current')json={...json,hold:holdActive?hold:null};
   else if(op==='hold-v2'||op==='hold'){
    assert.equal(route.request().method(),'GET','checkout must not release the source hold from the browser');
    json={...json,hold:{...hold,status:holdActive?'active':'released'}};
   }else if(op==='inventory'){
    const section=u.searchParams.get('sectionId');
    const header={...json,eventId,status:'open',version:4,currency:'PLN',maxSeats:event.selectionPolicy.maxSeats,holdSeconds:600,preventSingle:false,selectionPolicy:event.selectionPolicy,ticketTypes:event.ticketTypes,defaultTicketTypeId:'standard'};
    json=section?{...header,seats:catalog.filter(s=>s.sectorId===section).map(s=>({seatId:s.id,sectionId:section,row:s.row,number:s.number,priceMinor:Math.round(s.price*100),kind:'seat',status:ids.includes(s.id)?order?.status==='paid'?'sold':holdActive||order?.status==='pending_payment'?'held':'available':'available'}))}:{...header,sections:[]};
   }else{legacyWrites.push(op);throw Error('Unexpected legacy mutation '+op);}
   await route.fulfill({json});
  });
  await page.route('**/api/checkout?**',async route=>{
   const u=new URL(route.request().url()),op=u.searchParams.get('op');
   if(op==='status')return route.fulfill({json:{ok:true,configured:true,mode:'sandbox'}});
   if(op==='start'){
    const body=route.request().postDataJSON();starts.push(body);assert.equal(body.holdId,holdId);assert.equal(body.eventId,eventId);
    order??={id:orderId,eventId,holdId,status:'pending_payment',currency:'PLN',subtotalMinor,items,expiresAt,checkoutUrl:'https://checkout.stripe.com/c/pay/fixture-only'};holdActive=false;
    if(!en&&starts.length===1)return route.abort('timedout');
   }else if(op==='get'&&u.searchParams.get('orderId')!==orderId)return route.fulfill({status:404,json:{ok:false,error:{code:'not_found'}}});
   else if(op==='cancel')order={...order,status:'cancelled',checkoutUrl:undefined};
   else if(!['current','get'].includes(op))throw Error('Unexpected checkout operation '+op);
   return route.fulfill({json:{ok:true,order}});
  });
  const returned=`${base}/?event=${eventId}&checkout=${orderId}&success=true`;
  await page.route('https://checkout.stripe.com/**',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html><head><meta charset="utf-8"></head><body><h1>Hosted checkout fixture — not a Stripe payment</h1><a id="return" href="${returned.replaceAll('&','&amp;')}">Return fixture</a></body></html>`}));
  await page.goto(`${base}/?event=${eventId}&lang=${en?'en':'pl'}${en?'&club=club-demo':''}`);
  const panel=page.locator('.checkout-panel');await panel.waitFor();
  const activate=locator=>en?locator.tap():locator.click();
  await activate(panel.getByRole('button',{name:en?'Prepare test payment':'Przygotuj płatność testową',exact:true}));
  if(!en){await panel.getByRole('button',{name:'Ponów przygotowanie płatności',exact:true}).click();assert.equal(starts.length,2);assert.equal(starts[0].idempotencyKey,starts[1].idempotencyKey);}
  const open=panel.getByRole('link',{name:en?'Continue to Stripe Checkout':'Przejdź do Stripe Checkout',exact:true});await open.waitFor();
  await activate(open);console.log('handoff',width,page.url());await page.getByRole('heading',{name:'Hosted checkout fixture — not a Stripe payment'}).waitFor();
  await activate(page.locator('#return'));await panel.waitFor();
  await page.waitForFunction(lang=>document.documentElement.lang===lang,en?'en':'pl');
  if(en)await page.locator('.app[data-club="club-demo"]').waitFor();
  await panel.getByText(en?'Waiting for Stripe to confirm the test payment.':'Oczekujemy na potwierdzenie płatności testowej przez Stripe.',{exact:true}).waitFor();
  assert.equal(await panel.getByText(en?'Test payment confirmed.':'Płatność testowa potwierdzona.',{exact:true}).count(),0,'success query is not payment evidence');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const pending=`${out}/${width}-pending.png`;await panel.screenshot({path:pending});
  await page.reload();await panel.waitFor();await panel.getByRole('link',{name:en?'Continue to Stripe Checkout':'Przejdź do Stripe Checkout',exact:true}).waitFor();
  order={...order,status:'paid',checkoutUrl:undefined};
  await activate(panel.getByRole('button',{name:en?'Check status':'Sprawdź status',exact:true}));
  await panel.getByText(en?'Test payment confirmed.':'Płatność testowa potwierdzona.',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('.basket-seats li').length===0);
  assert.equal(await panel.locator('.hold-clock').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const paid=`${out}/${width}-paid.png`;await panel.screenshot({path:paid});
  assert.deepEqual(errors,[]);assert.deepEqual(legacyWrites,[]);
  results.push({width,eventId,subtotalMinor,starts:starts.length,stableRetry:!en,returnQueryNotProof:true,recovery:true,serverPaid:true,basketCleared:true,errors,legacyWrites,pending,paid});await page.close();
 }
}catch(e){for(const context of browser.contexts())for(const page of context.pages()){console.error('fixture debug',page.url(),(await page.locator('body').innerText().catch(()=>'' )).slice(0,1000));await page.screenshot({path:out+'/failure.png'}).catch(()=>{});}results.push({error:String(e)});throw e;}
finally{await writeFile(`${out}/results.json`,JSON.stringify(results,null,2));await browser.close();}
