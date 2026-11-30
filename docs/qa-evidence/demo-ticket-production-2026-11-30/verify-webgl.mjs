import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const out='/tmp/salesbeyond-c4c-production',errors=[];
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},ignoreHTTPSErrors:true,reducedMotion:'reduce'});page.setDefaultTimeout(40000);
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{const native=requestAnimationFrame.bind(window);let n=0,scheduled=false;const callbacks=new Map();window.requestAnimationFrame=fn=>{const id=++n;callbacks.set(id,fn);if(!scheduled){scheduled=true;setTimeout(()=>native(time=>{scheduled=false;const items=[...callbacks.values()];callbacks.clear();items.forEach(cb=>cb(time));}),220);}return id;};window.cancelAnimationFrame=id=>callbacks.delete(id);});
try{
 await page.goto('https://salesbeyond.vercel.app/?event=enea-demo&seat=II-2-12-16&lang=pl');
 await page.waitForFunction(()=>!!document.querySelector('.ticket-preview img')?.naturalWidth&&!!document.querySelector('.seat-recenter-slot button:not(:disabled)'));
 assert.ok(await page.locator('.scene canvas').evaluate(c=>!!c.getContext('webgl2')));
 assert.equal(await page.locator('.checkout-panel').count(),0);
 await page.locator('.viewport').screenshot({path:out+'/1440-webgl.png'});
 await page.getByRole('button',{name:'Dodaj do porównania',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.compare-count')?.textContent==='1/3');
 await page.locator('button[aria-haspopup="dialog"]').filter({has:page.locator('.compare-count')}).click();
 const card=page.locator('.compare-card[data-seat-id="II-2-12-16"]');await card.waitFor();await card.locator('img').evaluate(i=>i.decode());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
 await page.locator('.compare-dialog').screenshot({path:out+'/1440-comparison.png'});
 await writeFile(out+'/webgl.json',JSON.stringify({seatId:'II-2-12-16',webgl2:true,comparison:true,checkoutHidden:true,errors,renderer:'SwiftShader, test RAF throttle; no hardware performance claim'},null,2));
}finally{await browser.close();}
