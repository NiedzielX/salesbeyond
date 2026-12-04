// Optional browser regression; run Vite and supply an existing Playwright installation.
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.QA_URL??'http://127.0.0.1:4185';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 // No production service or external assets are required by this regression.
 await page.route('**/api/seat-api**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,configured:false,mode:'demo'})}));
 const read=()=>page.evaluate(()=>({title:document.title,description:document.querySelector('meta[name="description"]')?.content,lang:document.documentElement.lang}));
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:width===390?844:900});
  await page.goto(base+'/?event=enea-demo&seat=II-2-1-5&lang=en&club=club-demo');
  const control=page.locator('.language-control select');await control.waitFor();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  const en=await read();assert.equal(en.title,'SalesBeyond — Your stadium perspective');
  assert.match(en.description,/Explore the stadium in 3D/);
  await control.selectOption('pl');
  const pl=await read();assert.equal(pl.title,'SalesBeyond — Twój widok na stadion');
  assert.match(pl.description,/Odkryj stadion w 3D/);
  await page.evaluate(()=>{const url=new URL(location.href);url.searchParams.set('lang','en');history.replaceState(history.state,'',url);dispatchEvent(new PopStateEvent('popstate'));});
  await page.waitForFunction(()=>document.title==='SalesBeyond — Your stadium perspective');
  assert.deepEqual(await read(),en);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:`/tmp/b5b-metadata-${width}.png`,fullPage:true});
 }
 assert.deepEqual(errors,[]);console.log('Locale metadata: desktop/mobile start, switch and popstate passed.');
}finally{await browser.close();}
