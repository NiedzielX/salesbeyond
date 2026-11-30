import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const base='https://salesbeyond.vercel.app',out='/tmp/salesbeyond-c4c-production';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[];
try{
 for(const width of [1440,390]){
  const en=width===390,eventId=en?'enea-demo-alt':'enea-demo',errors=[];
  const context=await browser.newContext({viewport:{width,height:en?844:900},hasTouch:en,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
  await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return ['webgl','webgl2'].includes(t)?null:original.call(this,t,...a);};});
  const page=await context.newPage();page.setDefaultTimeout(30000);page.on('pageerror',e=>errors.push(e.message));
  const activate=l=>en?l.tap():l.click();let pointer=null;const checks={width,eventId};
  try{
   await page.goto(`${base}/?event=${eventId}&seat=101-1-1&lang=${en?'en':'pl'}`);
   const status=await page.evaluate(async()=>{const r=await fetch('/api/checkout?op=status');return {status:r.status,body:await r.json()};});
   assert.equal(status.status,200);assert.deepEqual(status.body,{ok:true,configured:false,mode:'unavailable'});checks.checkoutDisabled=true;assert.equal(await page.locator('.demo-ticket-entry').count(),0);checks.ticketHiddenWithoutPaidOrder=true;
   const webhook=await page.evaluate(async()=>{const r=await fetch('/api/stripe-webhook',{method:'POST',body:'{}'});return r.status;});
   assert.equal(webhook,503);checks.webhookDisabled=true;
   const seats=await page.evaluate(async eventId=>{const r=await fetch(`/api/seat-api?op=inventory&eventId=${eventId}&sectionId=101`);if(!r.ok)throw Error('Inventory '+r.status);const d=await r.json();const row=d.seats.filter(s=>s.status==='available'&&s.row===1&&(!s.kind||s.kind==='seat')).sort((a,b)=>a.number-b.number);const first=row.find((s,i)=>row[i+1]?.number===s.number+1);if(!first)throw Error('No adjacent test places');return row.filter(s=>s.number===first.number||s.number===first.number+1).slice(0,2).map(s=>({id:s.seatId,priceMinor:s.priceMinor}));},eventId);
   assert.equal(seats.length,2);checks.priceMinor=seats.reduce((n,s)=>n+s.priceMinor,0);
   for(const seat of seats){
    await page.evaluate(id=>{const u=new URL(location.href);u.searchParams.set('seat',id);history.pushState({},'',u);dispatchEvent(new PopStateEvent('popstate'));},seat.id);
    await page.waitForFunction(id=>{const d=[...document.querySelectorAll('.ticket-data b')].map(e=>e.textContent);return `${d[0]}-${Number(d[1])}-${Number(d[2])}`===id;},seat.id);
    await activate(page.locator('.add-to-basket'));
   }
   assert.equal(await page.locator('.basket-seats li').count(),2);
   const panel=page.locator('.hold-panel').filter({has:page.locator('.hold-status')});
   const quote=page.waitForResponse(r=>r.url().includes('op=quote-v2')&&r.request().method()==='POST');
   await activate(panel.getByRole('button',{name:en?'Check availability and price':'Sprawdź dostępność i cenę',exact:true}));
   const quoted=await quote;assert.equal(quoted.status(),200);checks.quote=true;
   const create=page.waitForResponse(r=>r.url().includes('op=create-v2')&&r.request().method()==='POST');
   await activate(panel.getByRole('button',{name:en?'Confirm seat hold':'Potwierdź blokadę miejsc',exact:true}));
   const created=await create;assert.equal(created.status(),201);const body=await created.json();pointer=body.hold.id;
   assert.equal(body.hold.eventId,eventId);assert.equal(body.hold.subtotalMinor,checks.priceMinor);checks.create=true;
   await page.locator('.hold-active').waitFor();assert.equal(await page.locator('.checkout-panel').count(),0);
   await page.reload();await page.locator('.hold-active').waitFor();
   assert.equal(await page.evaluate(id=>localStorage.getItem(`salesbeyond:seat-hold:${id}`),eventId),pointer);checks.recovery=true;
   const screenshot=`${out}/${width}-hold.png`;await panel.screenshot({path:screenshot});checks.screenshot=screenshot;
   const released=page.waitForResponse(r=>r.url().includes('op=hold-v2')&&r.request().method()==='DELETE');
   await activate(panel.getByRole('button',{name:en?'Release the whole group':'Zwolnij całą grupę',exact:true}));assert.equal((await released).status(),200);
   await panel.locator('.hold-status').getByText(en?'The seats have been released.':'Miejsca zostały zwolnione.',{exact:true}).waitFor();checks.release=true;
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
   checks.errors=errors;console.log('passed',width,eventId);
  }catch(error){checks.error=String(error);await page.screenshot({path:`${out}/${width}-failure.png`}).catch(()=>{});throw error;}
  finally{
   const cleanup=await page.evaluate(async eventId=>{const r=await fetch(`/api/seat-api?op=current-v2&eventId=${eventId}`);const d=await r.json();if(d.hold?.status==='active'){const x=await fetch(`/api/seat-api?op=hold-v2&holdId=${d.hold.id}`,{method:'DELETE'});if(!x.ok)return false;}const verified=await(await fetch(`/api/seat-api?op=current-v2&eventId=${eventId}`)).json();return !verified.hold||verified.hold.status!=='active';},eventId).catch(()=>false);
   checks.cleanup=cleanup;results.push(checks);await context.close();assert.equal(cleanup,true);
  }
 }
}finally{await writeFile(`${out}/results.json`,JSON.stringify(results,null,2));await browser.close();}
