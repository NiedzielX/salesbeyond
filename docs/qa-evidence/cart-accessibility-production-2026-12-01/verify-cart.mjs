import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base='https://salesbeyond.vercel.app',out='/tmp/sb-cart-production';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[];
try{for(const [width,eventId] of [[1440,'enea-demo'],[390,'enea-demo-alt'],[390,'enea-demo']]){
 const mobile=width===390,errors=[],posts=[];
 const context=await browser.newContext({viewport:{width,height:mobile?844:900},hasTouch:mobile,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
 await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return ['webgl','webgl2','experimental-webgl'].includes(t)?null:original.call(this,t,...a);};});
 const page=await context.newPage();page.setDefaultTimeout(30000);
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('request',r=>{if(new URL(r.url()).pathname==='/api/cart'&&r.method()==='POST')posts.push(r.postDataJSON());});
 const checks={width,eventId,realApi:true};const activate=l=>mobile?l.tap():l.click();
 try{
  await page.goto(`${base}/?event=${eventId}&seat=${mobile?'III-3-23-35':'101-1-13'}&lang=${mobile?'en':'pl'}`);
  const inventory=await page.evaluate(async({eventId,mobile})=>{
   const status=await(await fetch('/api/cart?op=status')).json();if(!status.configured)throw Error('Cart unavailable');
   const checkout=await(await fetch('/api/checkout?op=status')).json();if(checkout.configured)throw Error('Checkout unexpectedly enabled');
   const r=await fetch(`/api/seat-api?op=inventory&eventId=${eventId}&sectionId=${mobile?'III-3':'101'}`);if(!r.ok)throw Error('Inventory '+r.status);return r.json();
  },{eventId,mobile});
  assert.equal(inventory.version,5);checks.checkoutDisabled=true;
  let seats;
  if(mobile){const bay=inventory.seats.find(s=>s.kind==='wheelchair_bay'&&s.status==='available'&&inventory.seats.some(c=>c.seatId===s.pairedSeatId&&c.status==='available'));assert.ok(bay,'Available accessible pair');seats=[bay,inventory.seats.find(s=>s.seatId===bay.pairedSeatId)];}
  else{const row=inventory.seats.filter(s=>s.status==='available'&&s.row===1&&(!s.kind||s.kind==='seat')).sort((a,b)=>a.number-b.number);const i=row.findIndex((s,i)=>row[i+1]?.number===s.number+1);assert.ok(i>=0);seats=row.slice(i,i+2);}
  checks.seatIds=seats.map(s=>s.seatId);
  async function preview(id){await page.evaluate(id=>{const u=new URL(location.href);u.searchParams.set('seat',id);history.pushState({},'',u);dispatchEvent(new PopStateEvent('popstate'));},id);await page.waitForFunction(id=>{const b=[...document.querySelectorAll('.ticket-data b')].map(e=>e.textContent);return `${b[0]}-${Number(b[1])}-${Number(b[2])}`===id;},id);}
  async function mutate(action,n){const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/cart'&&r.request().method()==='POST');await action();const r=await response,body=await r.json();assert.equal(r.status(),200,JSON.stringify(body));assert.equal(body.ok,true);await page.waitForFunction(n=>document.querySelectorAll('.basket-seats li').length===n&&!document.querySelector('.basket-clear')?.disabled,n);return body.hold;}
  const basket=page.locator('.basket'),add=page.locator('.add-to-basket');
  await preview(seats[0].seatId);await page.waitForFunction(()=>!!document.querySelector('.add-to-basket:not(:disabled)'));
  const first=await mutate(()=>activate(add),1);assert.deepEqual(first.items.map(s=>s.seatId),[seats[0].seatId]);assert.equal(first.subtotalMinor,seats[0].priceMinor);assert.equal(posts.length,1);
  await basket.locator('.basket-clock').waitFor();assert.equal(await page.locator('.hold-panel').count(),0);checks.oneClickReserves=true;
  await preview(seats[1].seatId);const second=await mutate(()=>activate(add),2);assert.notEqual(first.id,second.id);assert.equal(second.expiresAt,first.expiresAt);checks.deadlineInherited=true;
  assert.equal(second.subtotalMinor,seats.reduce((s,x)=>s+x.priceMinor,0));
  if(!mobile){const changed=await mutate(()=>basket.locator('select').first().selectOption('reduced'),2);const adjustment=inventory.ticketTypes.find(t=>t.id==='reduced').adjustmentMinor;assert.equal(changed.subtotalMinor,second.subtotalMinor+adjustment);assert.equal(changed.expiresAt,first.expiresAt);checks.ticketType=true;}
  await page.reload();await basket.locator('.basket-clock').waitFor();await page.waitForFunction(()=>document.querySelectorAll('.basket-seats li').length===2);checks.restored=true;
  await basket.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await basket.screenshot({path:`${out}/${width}-${eventId}-basket.png`});
  if(mobile){
   const required=inventory.selectionPolicy.companionPolicy==='requires_pair';
   const remaining=await mutate(()=>activate(basket.getByRole('button',{name:`Remove seat ${seats[0].number} from section ${seats[0].sectionId}`,exact:true})),required?0:1);
   if(required){assert.equal(remaining,null);checks.atomicPairRemoval=true;}
   else{assert.equal(remaining.items[0].seatId,seats[1].seatId);assert.equal(remaining.expiresAt,first.expiresAt);checks.optionalCompanionPreserved=true;await basket.getByText('You need at least 2 seats to continue to payment.',{exact:true}).waitFor();assert.equal(await mutate(()=>activate(basket.locator('.basket-clear')),0),null);checks.minimumExplained=true;}
  }
  else{const removed=await mutate(()=>basket.getByRole('button',{name:`Usuń miejsce ${seats[1].number} z sektora ${seats[1].sectionId}`,exact:true}).click(),1);assert.equal(removed.expiresAt,first.expiresAt);assert.equal(await mutate(()=>basket.locator('.basket-clear').click(),0),null);checks.removeAndClear=true;}
  assert.equal(await basket.locator('.basket-clock').count(),0);assert.deepEqual(errors,[]);checks.errors=errors;checks.posts=posts.length;
 }catch(error){checks.error=String(error);await page.screenshot({path:`${out}/${width}-${eventId}-failure.png`}).catch(()=>{});throw error;}
 finally{
  checks.cleanup=await page.evaluate(async eventId=>{const read=async()=>{const r=await fetch(`/api/seat-api?op=current-v2&eventId=${eventId}`);if(!r.ok)throw Error('Own current failed');return r.json();};let d=await read();if(d.hold?.status==='active'){const r=await fetch(`/api/seat-api?op=hold-v2&holdId=${d.hold.id}`,{method:'DELETE'});if(!r.ok)return false;}d=await read();return !d.hold||d.hold.status!=='active';},eventId).catch(()=>false);
  results.push(checks);await context.close();assert.equal(checks.cleanup,true,'Own session cleanup');
 }
}}finally{await writeFile(`${out}/results.json`,JSON.stringify(results,null,2));await browser.close();}
