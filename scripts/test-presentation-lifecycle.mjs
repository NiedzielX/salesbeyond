/**
 * Optional browser regression (uses an existing Playwright installation).
 * Start dev :4177, run build-presentation-probe.mjs, serve QA_SITE on :4183.
 * PLAYWRIGHT_MODULE may point to an installed browser package. No backend writes.
 */
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),pageErrors=[],consoleErrors=[];
 page.on('pageerror',e=>pageErrors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.route('**/api/seat-api**',route=>route.fulfill({json:{ok:true,configured:false,mode:'demo'}}));
 await page.goto((process.env.QA_URL??'http://127.0.0.1:4183/')+'?seat=II-2-1-1&lang=en',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__presentationProbe?.geometryCalls>0&&!!document.querySelector('.scene canvas'));
 await page.evaluate(()=>{const p=window.__presentationProbe;p.initialGeometry=p.geometry;p.initialCatalog=p.catalog;});
 const capture=()=>page.evaluate(()=>{
  const p=window.__presentationProbe;
  return {geometryCalls:p.geometryCalls,catalogCalls:p.catalogCalls,sameGeometry:p.geometry===p.initialGeometry,sameCatalog:p.catalog===p.initialCatalog,lang:document.documentElement.lang,club:document.querySelector('.app')?.getAttribute('data-club')};
 });
 const initial=await capture();assert.ok(initial.geometryCalls>0);assert.ok(initial.catalogCalls>0);
 await page.getByLabel('Language',{exact:true}).selectOption('pl');
 await page.waitForFunction(()=>document.documentElement.lang==='pl');
 const locale=await capture();
 await page.evaluate(()=>{const u=new URL(location.href);u.searchParams.set('club','club-demo');history.replaceState(null,'',u);dispatchEvent(new PopStateEvent('popstate'));});
 await page.waitForFunction(()=>document.querySelector('.app')?.getAttribute('data-club')==='club-demo');
 const profile=await capture();
 for(const state of [locale,profile]){
  assert.equal(state.geometryCalls,initial.geometryCalls,'presentation must not rebuild geometry');
  assert.equal(state.catalogCalls,initial.catalogCalls,'presentation must not regenerate the catalogue');
  assert.equal(state.sameGeometry,true);assert.equal(state.sameCatalog,true);
 }
 assert.deepEqual(pageErrors,[]);
 console.log(JSON.stringify({initial,locale,profile,pageErrors,consoleErrors},null,2));
}finally{await browser.close();}
