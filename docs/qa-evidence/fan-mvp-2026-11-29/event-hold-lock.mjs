import assert from 'node:assert/strict';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const base='https://salesbeyond.vercel.app',browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const out={date:new Date().toISOString(),runs:[],errors:[]};
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:900}]]){
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport});
  await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return ['webgl','webgl2','experimental-webgl'].includes(type)?null:original.call(this,type,...args)}});
  const page=await context.newPage(),errors=[],ops=[];let holdPointer=null;page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('response',async r=>{try{const u=new URL(r.url()),op=u.searchParams.get('op');if(['quote-v2','create-v2','hold-v2'].includes(op)){let eventId=null;const data=r.request().postData();try{eventId=data?JSON.parse(data).eventId:null}catch{}ops.push({op,method:r.request().method(),status:r.status(),eventId})}}catch{}});
  const checks={};let stage='start';
  const shot=async label=>{await page.screenshot({path:`/tmp/20261129-b1-hold-${label}.png`,fullPage:true})};
  try{
   await page.goto(base+'/?event=enea-demo-alt&lang=pl&club=poznan-demo',{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForResponse(r=>r.url().includes('/api/seat-api?op=inventory')&&r.url().includes('eventId=enea-demo-alt')&&r.ok(),{timeout:25000});const aInv=page.waitForResponse(r=>r.url().includes('/api/seat-api?op=inventory')&&r.url().includes('eventId=enea-demo')&&r.ok(),{timeout:25000});await page.getByRole('radio',{name:/Spotkanie demonstracyjne A/}).click();await aInv;
   stage='sector101';const sInv=page.waitForResponse(r=>r.url().includes('/api/seat-api?op=inventory')&&r.url().includes('sectionId=101')&&r.ok(),{timeout:25000});await page.locator('.sector-list button').filter({has:page.locator('.sector-number',{hasText:'101'})}).click();await sInv;stage='seat1';await page.locator('.seat-grid button').nth(0).click();stage='add-seat1';await page.locator('.add-to-basket').click();
   stage='next-seat2';await page.getByRole('button',{name:'Następne',exact:true}).click();assert.ok(new URL(page.url()).searchParams.get('seat')?.endsWith('1-2'));stage='add-seat2';await page.locator('.add-to-basket').click();assert.equal(await page.locator('.basket-seats li').count(),2);
   await page.locator('.hold-actions').waitFor({state:'visible',timeout:15000});checks.section101Live=true;await shot('a-pair-ready');
   const panel=page.locator('.hold-panel');await panel.getByRole('button',{name:'Sprawdź dostępność i cenę',exact:true}).click();await panel.getByRole('button',{name:'Potwierdź blokadę miejsc',exact:true}).click({timeout:20000});await page.locator('.hold-active').waitFor({timeout:20000});
   holdPointer=await page.evaluate(()=>localStorage.getItem('salesbeyond:seat-hold:enea-demo'));assert.ok(holdPointer);checks.holdActive=true;checks.chooserBdisabled=await page.getByRole('radio',{name:/Spotkanie demonstracyjne B/}).isDisabled();assert.equal(checks.chooserBdisabled,true);await shot('a-hold-active');
   await page.goBack({waitUntil:'domcontentloaded'});await page.waitForTimeout(600);checks.backBlocked=new URL(page.url()).searchParams.get('event')==='enea-demo'&&!!(await page.locator('.hold-active').count());assert.ok(checks.backBlocked);await page.goForward({waitUntil:'domcontentloaded'});await page.waitForTimeout(600);checks.forwardBlocked=new URL(page.url()).searchParams.get('event')==='enea-demo'&&!!(await page.locator('.hold-active').count());assert.ok(checks.forwardBlocked);
   const target=new URL(page.url());target.searchParams.set('event','enea-demo-alt');await page.goto(target.toString(),{waitUntil:'domcontentloaded',timeout:60000});await page.waitForTimeout(2500);checks.manualUrlBlocked=new URL(page.url()).searchParams.get('event')==='enea-demo'&&!!(await page.locator('.hold-active').count());assert.ok(checks.manualUrlBlocked);assert.equal(await page.evaluate(()=>localStorage.getItem('salesbeyond:seat-hold:enea-demo')),holdPointer);await shot('a-manual-url-blocked');
   await panel.getByRole('button',{name:'Zwolnij całą grupę',exact:true}).click();await panel.locator('.hold-status').getByText('Miejsca zostały zwolnione.',{exact:true}).waitFor({timeout:20000});checks.released=true;await page.getByRole('radio',{name:/Spotkanie demonstracyjne B/}).click();await page.waitForResponse(r=>r.url().includes('/api/seat-api?op=inventory')&&r.url().includes('eventId=enea-demo-alt')&&r.ok(),{timeout:25000});assert.equal(new URL(page.url()).searchParams.get('event'),'enea-demo-alt');checks.switchAfterRelease=true;await shot('b-after-release');
   assert.deepEqual(errors,[]);checks.noConsoleErrors=true;out.runs.push({name,viewport,checks,ops,cleanup:'pending'});
  }catch(e){await shot('failure');out.errors.push(stage+': '+String(e.message).split('Call log:')[0]);}
  finally{
   let cleaned=false;if(holdPointer){cleaned=await page.evaluate(async id=>{const r=await fetch('/api/seat-api?op=hold-v2&holdId='+encodeURIComponent(id));const d=await r.json();if(d?.hold?.status==='active'){const x=await fetch('/api/seat-api?op=hold-v2&holdId='+encodeURIComponent(id),{method:'DELETE',headers:{'Content-Type':'application/json'},body:'{}'});return x.ok;}return true;},holdPointer).catch(()=>false)};
   const run=out.runs.at(-1);if(run)run.cleanup=holdPointer?(cleaned?'verified':'failed'):'no hold created';await context.close();
  }
 }
}finally{out.finished=new Date().toISOString();fs.writeFileSync('/tmp/20261129-b1-hold-qa.json',JSON.stringify(out,null,2));await browser.close()}
console.log(JSON.stringify(out,null,2));
