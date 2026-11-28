// Optional exact marker regression on a local production build preview.
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.QA_URL??'http://127.0.0.1:4187';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Use a local fixture server');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const results=[];
 for(const [width,sector] of [[1440,'II-2'],[390,'III-2']]){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce',hasTouch:width===390}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/api/seat-api**',route=>route.fulfill({json:{ok:true,configured:false,mode:'demo'}}));
  await page.goto(base+`/?event=enea-demo&seat=${sector}-1-1&lang=pl`);
  await page.locator('.scene canvas').waitFor({timeout:30000});
  const back=()=>page.getByRole('button',{name:/Wróć do rzędu 1|Back to row 1/}).first();
  await back().click();await page.locator('.row-marker').waitFor({timeout:30000});
  await page.locator('.viewport').scrollIntoViewIfNeeded();
  for(const [index,number] of [[0,1],[1,3]]){
   const marker=page.locator('button.platform-symbol').nth(index);await marker.waitFor({timeout:5000});
   const rect=await marker.boundingBox();assert.ok(rect.width>=24&&rect.height>=24);
   // A return flight can still move projected pins after the row marker mounts.
   // Locator.tap waits for the actual target to settle and receive the touch.
   if(width===390)await marker.tap();
   else await marker.click();
   await page.waitForFunction(id=>new URL(location.href).searchParams.get('seat')===id,`${sector}-1-${number}`);
   assert.equal(await page.locator('button.platform-symbol').count(),0,'markers hidden in POV');
   await back().click();await page.locator('.row-marker').waitFor();
  }
  await page.locator('.language-control select').selectOption('en');
  const first=page.locator('button.platform-symbol').first();await first.focus();await first.press('Enter');
  await page.waitForFunction(id=>new URL(location.href).searchParams.get('seat')===id,`${sector}-1-1`);
  await back().click();await page.locator('.row-marker').waitFor();
  const second=page.locator('button.platform-symbol').nth(1);await second.focus();await second.press('Space');
  await page.waitForFunction(id=>new URL(location.href).searchParams.get('seat')===id,`${sector}-1-3`);
  await back().click();await page.locator('.row-marker').waitFor();
  assert.match(await page.locator('button.platform-symbol').first().getAttribute('aria-label'),/Select wheelchair bay/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
  await page.locator('button.platform-symbol').first().hover();
  const screenshot=`/tmp/platform-picker-${width}.png`;await page.locator('.experience').screenshot({path:screenshot});
  results.push({width,sector,clicks:[1,3],keyboard:['Enter','Space'],localized:true,errors,screenshot});await page.close();
 }
 console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
