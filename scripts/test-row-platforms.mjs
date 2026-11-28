// Optional browser regression against a production build preview (Vite preview :4187).
// All availability uses local demo data; dev-only React/Html unmount warnings remain errors.
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.QA_URL??'http://127.0.0.1:4187';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Use a local fixture server');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const results=[];
 for(const [width,sector] of [[1440,'II-2'],[1440,'I-3'],[390,'III-2'],[390,'I-3']]){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/api/seat-api**',route=>route.fulfill({json:{ok:true,configured:false,mode:'demo'}}));
  await page.goto(base+`/?event=enea-demo&seat=${sector}-1-1&lang=pl`);
  await page.locator('.scene canvas').waitFor({timeout:30000});
  await page.getByRole('button',{name:'Wróć do rzędu 1',exact:true}).first().click();
  await page.locator('.row-marker').waitFor({timeout:30000});
  await page.locator('.viewport').scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  const state=await page.evaluate(()=>({
   webgl:!![...document.querySelectorAll('.scene canvas')].find(c=>c.getContext('webgl2')),
   overflow:document.documentElement.scrollWidth>innerWidth,
   platforms:[...document.querySelectorAll('.platform-symbol')].map(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height})),
   markers:document.querySelectorAll('.row-marker').length,
  }));
  assert.ok(state.webgl);assert.equal(state.overflow,false);assert.equal(state.markers,1);
  if(sector!=='I-3'){assert.equal(state.platforms.length,2);assert.ok(state.platforms.every(p=>p.width>=24&&p.height>=24));}
  else assert.equal(state.platforms.length,0);
  assert.deepEqual(errors,[]);
  const screenshot=`/tmp/row-platform-${sector}-${width}.png`;
  await page.locator('.experience').screenshot({path:screenshot});
  results.push({width,sector,state,errors,screenshot});await page.close();
 }
 console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
