import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results=[];
try{
 for(const [name,width,seat] of [['desktop-middle',1440,'II-2-12-16'],['desktop-upper-corner',1440,'C1-54-125'],['mobile-middle',390,'II-2-12-16']]){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},hasTouch:width===390,reducedMotion:'reduce',ignoreHTTPSErrors:true}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('https://salesbeyond.vercel.app/?event=enea-demo&lang=pl&seat='+seat);
  await page.locator('.scene canvas').waitFor({timeout:30000});
  await page.waitForFunction(()=>[...document.querySelectorAll('.seat-navigation button')].some(b=>b.innerText==='Na boisko'&&!b.disabled),null,{timeout:30000});
  assert.equal(new URL(page.url()).searchParams.get('seat'),seat);
  const originalCanvas=await page.$('.scene canvas');const viewport=page.locator('.viewport');
  const capture=async suffix=>{
   await viewport.scrollIntoViewIfNeeded();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const path='/tmp/20261129-'+name+'-'+suffix+'.png';await viewport.screenshot({path,timeout:30000});return path;
  };
  const empty=await capture('empty');
  await page.getByRole('button',{name:'Z kibicami',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.crowd-toggle button')].some(b=>b.innerText==='Z kibicami'&&b.getAttribute('aria-pressed')==='true'));
  const filled=await capture('filled');
  assert.equal(await originalCanvas.evaluate(el=>el===document.querySelector('.scene canvas')),true);
  assert.equal(new URL(page.url()).searchParams.get('seat'),seat);
  await page.getByRole('button',{name:'Puste trybuny',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.crowd-toggle button')].some(b=>b.innerText==='Puste trybuny'&&b.getAttribute('aria-pressed')==='true'));
  assert.equal(await originalCanvas.evaluate(el=>el===document.querySelector('.scene canvas')),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
  results.push({name,width,seat,sameCanvas:true,sameSeat:true,crowdToggle:'empty-filled-empty',errors,overflow:false,empty,filled});
  console.log(JSON.stringify({done:name}));await page.close();
 }
 await writeFile('/tmp/20261129-crowd-root.json',JSON.stringify(results,null,2));
}finally{await browser.close();}
