// Optional client acceptance against a local build; all seat API calls are intercepted.
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.QA_URL??'http://127.0.0.1:4186';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Use a local fixture server');
import { resolveSeat, sectorSeats } from '../src/data/stadium.ts';
const holdId='87654321-8765-4321-9876-123456789abc';
const expiresAt=new Date(Date.now()+120_000).toISOString();
const bay=resolveSeat('II-2-1-5');
const whole=sectorSeats('II-2');
let active=false;let released=false;const requests=[];const pageErrors=[];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
await context.addInitScript(()=>{
 localStorage.clear();
 localStorage.setItem('salesbeyond:enea-demo:fan:v2:full',JSON.stringify({version:1,scope:'full',cart:['II-2-1-5'],ticketTypeBySeat:{'II-2-1-5':'standard'},seatId:'II-2-1-5',sector:'II-2',row:1,view:'seat',filters:{maxPrice:0,availableOnly:true,accessibleOnly:false},stand:-1,surface:'map'}));

});
const page=await context.newPage();page.on('pageerror',e=>pageErrors.push(String(e)));
await page.route('**/api/seat-api**',async route=>{
 const u=new URL(route.request().url()),op=u.searchParams.get('op');requests.push({op,method:route.request().method(),body:route.request().postDataJSON()});
 const ok=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify({ok:true,...body})});
 if(op==='status')return ok({configured:true,mode:'service'});
 if(op==='inventory'){
  const sectionId=u.searchParams.get('sectionId');
  if(!sectionId)return ok({eventId:'enea-demo',status:'open',version:7,currency:'PLN',maxSeats:10,holdSeconds:600,preventSingle:false,selectionPolicy:{minSeats:1,maxSeats:10,companionPolicy:'requires_pair'},ticketTypes:[{id:'standard',label:'Normalny',adjustmentMinor:0},{id:'reduced',label:'Ulgowy',adjustmentMinor:-1000},{id:'child',label:'Dziecko',adjustmentMinor:-2000}],defaultTicketTypeId:'standard',sections:[{sectionId:'II-2',total:whole.length,available:whole.length-(active?1:0),minPriceMinor:8500}]});
  const seats=sectorSeats(sectionId).map(s=>({seatId:s.id,sectionId:s.sectorId,row:s.row,number:s.number,priceMinor:8500,status:active&&s.id===bay.id?'held':'available',...(s.kind==='seat'?{}:{kind:s.kind,pairId:s.pairId,pairedSeatId:s.pairedSeatId})}));
  return ok({eventId:'enea-demo',status:'open',version:7,currency:'PLN',maxSeats:10,holdSeconds:600,preventSingle:false,seats});
 }
 const items=[{seatId:bay.id,priceMinor:8500,ticketTypeId:'standard'}];
 const hold={id:holdId,eventId:'enea-demo',status:released?'released':'active',expiresAt,version:7,currency:'PLN',subtotalMinor:8500,items};
 if(op==='current-v2')return ok({hold:active?hold:null});
 if(op==='quote-v2')return ok({quote:{...hold,quoteToken:holdId}});
 if(op==='create-v2'){active=true;return ok({hold});}
 if(op==='hold-v2'){if(route.request().method()==='DELETE'){active=false;released=true;hold.status='released';}return ok({hold});}
 if(op==='session')return ok({});
 return route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({ok:false,error:{code:'invalid_request'}})});
});

await page.goto(base+'/?event=enea-demo&seat=II-2-1-5&lang=en&club=poznan-demo');
const panel=page.locator('.hold-panel');
await panel.getByRole('button',{name:'Check availability and price',exact:true}).click();
await panel.getByRole('button',{name:'Confirm seat hold',exact:true}).waitFor();
await page.locator('.language-control select').selectOption('pl');
await page.evaluate(()=>{const u=new URL(location.href);u.searchParams.set('club','club-demo');history.replaceState(history.state,'',u);dispatchEvent(new PopStateEvent('popstate'));});
await panel.getByRole('button',{name:'Potwierdź blokadę miejsc',exact:true}).click();
await page.waitForSelector('.hold-active');
const pointer=await page.evaluate(()=>localStorage.getItem('salesbeyond:seat-hold:enea-demo'));
await page.locator('.language-control select').selectOption('en');
await panel.getByRole('button',{name:'Release the whole group',exact:true}).click();
await panel.getByRole('status').filter({hasText:'The seats have been released.'}).waitFor();
await page.screenshot({path:'/tmp/b5b-flow-release-en.png',fullPage:true});
await page.locator('.language-control select').selectOption('pl');
await panel.getByRole('status').filter({hasText:'Miejsca zostały zwolnione.'}).waitFor();
await page.setViewportSize({width:390,height:844});
await page.screenshot({path:'/tmp/b5b-flow-release-pl-mobile.png',fullPage:true});
const result={pointer,requests,errors:pageErrors,terminal:await panel.innerText(),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)};
if(pointer!==holdId||pageErrors.length||result.overflow||requests.filter(r=>r.op==='quote-v2').length!==1||requests.filter(r=>r.op==='create-v2').length!==1||requests.filter(r=>r.op==='hold-v2'&&r.method==='DELETE').length!==1)throw Error(JSON.stringify(result));
const quote=requests.find(r=>r.op==='quote-v2').body;
assert.deepEqual(quote,{items:[{seatId:bay.id,ticketTypeId:'standard'}],expectedCatalogVersion:7,avoidSingle:false});
assert.equal(requests.find(r=>r.op==='create-v2').body.quoteToken,holdId);
console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
