import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.C4C_PREVIEW??'http://127.0.0.1:4191';
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Fixture restricted to localhost');
const out='/tmp/salesbeyond-c4c-browser';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const results=[];
try{
 for(const width of [1440,390,1441]){
  const en=width===390,lang=en?'en':'pl',label=width===1441?'pl-ten':lang,eventId=en?'enea-demo-alt':'enea-demo';
  const orderId='10000000-0000-4000-8000-000000000001',holdId='20000000-0000-4000-8000-000000000001';
  const ids=en?['II-2-1-1','II-2-1-2']:Array.from({length:width===1441?10:2},(_,i)=>`101-1-${i+1}`);
  const items=ids.map((seatId,i)=>({seatId,ticketTypeId:i?'reduced':'standard',priceMinor:(en?7801:6501)-(i?1000:0),...(en?{kind:i?'companion_seat':'wheelchair_bay',pairId:'II-2-r1-p1',pairedSeatId:ids[1-i]}:{kind:'seat'})}));
  const order={id:orderId,holdId,eventId,status:'pending_payment',currency:'PLN',subtotalMinor:items.reduce((s,i)=>s+i.priceMinor,0),items,expiresAt:new Date(Date.now()+1860000).toISOString()};
  let reads=0,deny=false;const errors=[];
  const page=await browser.newPage({viewport:{width,height:en?844:900},hasTouch:en,reducedMotion:'reduce',acceptDownloads:true});page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
  page.on('console',message=>{
   if(message.type()!=='error')return;
   if(message.text().includes('404')&&message.location().url.includes('/api/checkout?'))return; // Intentional foreign-session/denied-read fixture.
   errors.push('console:'+message.text());
  });
  await page.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(t,...a){return ['webgl','webgl2'].includes(t)?null:original.call(this,t,...a);};
   window.__ticketPrints=[];
   window.print=()=>window.__ticketPrints.push(document.querySelector('.demo-ticket-sheet')?.textContent??null);
  });
  await page.route('**/api/seat-api?**',route=>route.fulfill({json:{ok:true,configured:false,mode:'demo'}}));
  await page.route('**/api/checkout?**',route=>{
   const op=new URL(route.request().url()).searchParams.get('op');
   if(op==='status')return route.fulfill({json:{ok:true,configured:true,mode:'sandbox'}});
   assert.ok(['get','current'].includes(op),'No checkout writes in ticket test');
   if(op==='get'){reads++;if(deny)return route.fulfill({status:404,json:{ok:false,error:{code:'not_found'}}});}
   return route.fulfill({json:{ok:true,order}});
  });
  await page.goto(`${base}/?event=${eventId}&checkout=${orderId}&success=true&status=paid&lang=${lang}`);
  const panel=page.locator('.checkout-panel');await panel.waitFor();
  await panel.getByText(en?'Waiting for Stripe to confirm the test payment.':'Oczekujemy na potwierdzenie płatności testowej przez Stripe.',{exact:true}).waitFor();
  assert.equal(await page.locator('.demo-ticket-entry').count(),0,'URL cannot authorize ticket');
  order.status='paid';await panel.getByRole('button',{name:en?'Check status':'Sprawdź status',exact:true}).click();
  const trigger=page.locator('.demo-ticket-entry');await trigger.waitFor();
  const before=reads;await trigger.click();
  const sheet=page.locator('.demo-ticket-sheet');await sheet.waitFor();assert.ok(reads>before);
  const warning=en?'DEMO — NOT VALID FOR ADMISSION':'DEMO — NIE JEST BILETEM WSTĘPU';
  await sheet.getByText(warning,{exact:true}).waitFor();
  await page.locator('.demo-ticket-actions button').last().waitFor();
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('.demo-ticket-actions button').last().evaluate(el=>el===document.activeElement),true,'Shift+Tab from initial heading must wrap to final modal control');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.demo-ticket-back').evaluate(el=>el===document.activeElement),true,'Tab must wrap to first modal control');
  const text=await sheet.innerText();assert.ok(!text.includes(orderId)&&!text.includes(holdId));
  if(en){assert.match(text,/Wheelchair/);assert.match(text,/Companion/);assert.match(text,/Concession/);}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:`${out}/${width}-ticket.png`});
  const beforeDownload=reads,downloadWait=page.waitForEvent('download');
  await page.locator('.demo-ticket-actions button').nth(0).click();
  const download=await downloadWait;await download.saveAs(`${out}/${label}-ticket.svg`);
  const svg=await readFile(`${out}/${label}-ticket.svg`,'utf8');
  assert.ok(reads>beforeDownload);assert.ok(svg.includes(warning));assert.ok(!svg.includes(orderId)&&!svg.includes(holdId));assert.ok(!/<script|foreignObject|href=/i.test(svg));
  const beforePrint=reads;await page.locator('.demo-ticket-actions button').nth(1).click();
  await page.waitForFunction(()=>window.__ticketPrints.length===1);
  assert.ok(reads>beforePrint);assert.ok((await page.evaluate(()=>window.__ticketPrints[0])).includes(warning));
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('#root').isVisible(),false);
  assert.equal(await sheet.isVisible(),true);
  await page.screenshot({path:`${out}/${width}-print.png`,fullPage:true});
  await page.pdf({path:`${out}/${label}-ticket.pdf`,format:'A4',printBackground:true});
  const info=execFileSync('pdfinfo',[`${out}/${label}-ticket.pdf`],{encoding:'utf8'});
  assert.match(info,/Pages:\s+1\b/,'Maximum ten items must fit one A4 page');
  const pdfText=execFileSync('pdftotext',[`${out}/${label}-ticket.pdf`,'-'],{encoding:'utf8'});
  assert.ok(pdfText.includes(warning));if(width===1441)assert.match(pdfText,/Miejsce 10/);
  await page.emulateMedia({media:'screen'});
  await page.keyboard.press('Escape');await page.locator('.demo-ticket-portal').waitFor({state:'detached'});
  assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
  await page.emulateMedia({media:'print'});assert.equal(await page.locator('#root').isVisible(),true,'Regular page print must remain visible');await page.emulateMedia({media:'screen'});
  await trigger.click();await sheet.waitFor();deny=true;
  await page.locator('.demo-ticket-actions button').nth(0).click();
  await page.getByRole('alert').waitFor();assert.equal(await sheet.count(),0,'Denied fresh get clears old document');
  deny=false;await page.locator('.demo-ticket-error button').click();await sheet.waitFor();
  await page.locator('.demo-ticket-back').click();await page.locator('.demo-ticket-portal').waitFor({state:'detached'});
  const svgPage=await browser.newPage({viewport:{width:650,height:950}});await svgPage.setContent(svg);
  assert.equal(await svgPage.locator('parsererror').count(),0);
  await svgPage.screenshot({path:`${out}/${label}-svg.png`,fullPage:true});await svgPage.close();
  assert.deepEqual(errors,[]);
  results.push({width,eventId,subtotalMinor:order.subtotalMinor,fixtureOnly:true,queryNotAuthority:true,freshViewDownloadPrint:true,deniedReadClears:true,retry:true,keyboardReturn:true,initialFocusTrap:true,pdfOnePage:true,regularPrintPreserved:true,errors});
  await page.close();
 }
}finally{await writeFile(`${out}/results.json`,JSON.stringify(results,null,2));await browser.close();}
