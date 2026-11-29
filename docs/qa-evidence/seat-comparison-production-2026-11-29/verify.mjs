import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import('/opt/codex/cua_node/lib/node_modules/playwright/index.mjs');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const out='/tmp/salesbeyond-b6-production';await mkdir(out,{recursive:true});
const results=[];
const base='https://salesbeyond.vercel.app';
async function navigate(page,id){
 await page.evaluate(id=>{const u=new URL(location.href);u.searchParams.set('seat',id);history.pushState({},'',u);dispatchEvent(new PopStateEvent('popstate'));},id);
 await page.waitForFunction(id=>{const x=[...document.querySelectorAll('.ticket-data b')].map(e=>e.textContent);return `${x[0]}-${Number(x[1])}-${Number(x[2])}`===id;},id);
}
try{
 for(const width of [1440,390]){
  const webgl=width===1440,errors=[],writes=[];
  const page=await browser.newPage({viewport:{width,height:webgl?900:844},hasTouch:!webgl,ignoreHTTPSErrors:true,reducedMotion:'reduce'});page.setDefaultTimeout(40000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('/api/seat-api')&&/quote|create|release/.test(new URL(r.url()).searchParams.get('op')))writes.push({method:r.method(),op:new URL(r.url()).searchParams.get('op')});});
  await page.addInitScript(webgl=>{
   if(!webgl){const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return ['webgl','webgl2'].includes(t)?null:get.call(this,t,...a);};return;}
   const raf=requestAnimationFrame.bind(window);let next=0,scheduled=false;const callbacks=new Map();
   window.requestAnimationFrame=fn=>{const id=++next;callbacks.set(id,fn);if(!scheduled){scheduled=true;setTimeout(()=>raf(time=>{scheduled=false;const items=[...callbacks.values()];callbacks.clear();items.forEach(cb=>cb(time));}),180);}return id;};window.cancelAnimationFrame=id=>callbacks.delete(id);
  },webgl);
  const event=webgl?'enea-demo':'enea-demo-alt',lang=webgl?'pl':'en';
  await page.goto(`${base}/?event=${event}&seat=II-2-12-16&lang=${lang}`);
  await page.locator('.ticket-data').waitFor();
  const live=await page.evaluate(async event=>{const r=await fetch(`/api/seat-api?op=inventory&eventId=${event}&sectionId=101`);if(!r.ok)throw Error('inventory '+r.status);const d=await r.json();const s=d.seats.find(s=>s.status==='available'&&s.row===1);return {seatId:s.seatId,priceMinor:s.priceMinor};},event);
  const ids=['II-2-12-16',live.seatId];
  for(const id of ids){
   await navigate(page,id);
   if(webgl)await page.waitForFunction(()=>!!document.querySelector('.seat-recenter-slot button:not(:disabled)')&&!!document.querySelector('.ticket-preview img')?.naturalWidth);
   const add=page.getByRole('button',{name:webgl?'Dodaj do porównania':'Add to comparison',exact:true});
   if(webgl)await add.click();else await add.tap();
   await page.waitForFunction(n=>document.querySelector('.compare-count')?.textContent===`${n}/3`,ids.indexOf(id)+1);
  }
  if(!webgl){
   const expected=new Intl.NumberFormat('en-GB',{style:'currency',currency:'PLN'}).format(live.priceMinor/100);
   await page.waitForFunction(expected=>document.querySelector('.ticket-price strong')?.textContent===expected,expected);
   await page.locator('.add-to-basket').tap();await page.locator('.basket-seats select').waitFor();
   assert.equal(await page.locator('.basket-bottom strong').textContent(),expected);
  }
  const cartBefore=await page.locator('.basket-seats li').count();
  const opener=page.locator('button[aria-haspopup="dialog"]').filter({has:page.locator('.compare-count')});
  if(webgl){await opener.focus();await page.keyboard.press('Enter');}else await opener.tap();
  const dialog=page.locator('.compare-dialog');await dialog.waitFor();
  assert.deepEqual(await dialog.locator('.compare-card').evaluateAll(cs=>cs.map(c=>c.dataset.seatId)),ids);
  if(webgl){const images=await dialog.locator('img').evaluateAll(async xs=>{await Promise.all(xs.map(x=>x.decode()));return xs.map(x=>({src:x.src,w:x.naturalWidth,h:x.naturalHeight}));});assert.equal(images.length,2);assert.notEqual(images[0].src,images[1].src);assert.ok(images.every(x=>x.w<=640&&x.h<=360));}
  else assert.equal(await dialog.getByText('3D preview unavailable',{exact:true}).count(),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await dialog.evaluate(d=>d.scrollWidth>d.clientWidth+1),false);
  const screenshot=`${out}/${width}.png`;await dialog.screenshot({path:screenshot});
  if(webgl){await page.keyboard.press('Escape');await page.waitForFunction(()=>document.activeElement?.hasAttribute('aria-haspopup'));}
  else await page.locator('.compare-close').tap();
  assert.equal(await page.locator('.basket-seats li').count(),cartBefore);
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  results.push({width,event,webgl,ids,comparison:true,priceMinor:live.priceMinor,basketPriceVerified:!webgl,errors,writes,screenshot});await page.close();
 }
}catch(e){results.push({error:String(e)});throw e;}
finally{await writeFile(`${out}/results.json`,JSON.stringify(results,null,2));await browser.close();}
