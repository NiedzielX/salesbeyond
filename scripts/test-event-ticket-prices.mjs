// Isolated browser regression: event B's already projected/live price must not be multiplied again.
import assert from 'node:assert/strict';
import {sectorSeats} from '../src/data/stadium.ts';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.QA_URL??'http://127.0.0.1:4190';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Use a local fixture server');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const results=[];
 for(const [width,priceMinor] of [[1440,7800],[390,7835]]){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'||type==='webgl2'?null:original.call(this,type,...args);};
   localStorage.setItem('salesbeyond:enea-demo-alt:fan:v2:full',JSON.stringify({version:1,scope:'full',cart:[],ticketTypeBySeat:{},seatId:'101-1-1',sector:'101',row:1,view:'seat',filters:{maxPrice:0,availableOnly:true,accessibleOnly:false},stand:0,surface:'map'}));
  });
  const ticketTypes=[{id:'standard',label:'Normalny',adjustmentMinor:0},{id:'reduced',label:'Ulgowy',adjustmentMinor:-1500},{id:'child',label:'Dziecko',adjustmentMinor:-3000}];
  await page.route('**/api/seat-api**',route=>{
   const u=new URL(route.request().url()),op=u.searchParams.get('op');
   let body={ok:true};
   if(op==='status')body={...body,configured:true,mode:'service'};
   else if(op==='inventory'){
    const header={...body,eventId:'enea-demo-alt',status:'open',version:4,currency:'PLN',maxSeats:6,holdSeconds:600,preventSingle:false,selectionPolicy:{minSeats:2,maxSeats:6,companionPolicy:'optional'},ticketTypes,defaultTicketTypeId:'standard'};
    body=u.searchParams.has('sectionId')?{...header,seats:sectorSeats('101').map(s=>({seatId:s.id,sectionId:'101',row:s.row,number:s.number,priceMinor,status:'available',kind:'seat'}))}:{...header,sections:[{sectionId:'101',total:216,available:216,minPriceMinor:priceMinor}]};
   }else if(op==='current-v2')body={...body,hold:null};
   else if(op!=='session')throw Error('Unexpected mutation or request: '+op);
   return route.fulfill({json:body});
  });
  await page.goto(base+'/?event=enea-demo-alt&seat=101-1-1&lang=pl');
  const format=n=>new Intl.NumberFormat('pl-PL',{style:'currency',currency:'PLN'}).format(n/100);
  await page.waitForFunction(expected=>document.querySelector('.ticket-price strong')?.textContent===expected,format(priceMinor));
  await page.locator('.add-to-basket').click();
  const select=page.locator('.basket-seats select');await select.waitFor();
  for(const [id,adjustment] of [['standard',0],['reduced',-1500],['child',-3000]]){
   await select.selectOption(id);
   const expected=format(priceMinor+adjustment);
   await page.waitForFunction(expected=>document.querySelector('.basket-bottom strong')?.textContent===expected,expected);
   assert.equal(await page.locator('.basket-seats li > b').textContent(),expected);
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
  const screenshot=`/tmp/event-ticket-prices-${width}.png`;await page.locator('.basket').screenshot({path:screenshot});
  results.push({width,priceMinor,types:['standard','reduced','child'],errors,overflow:false,screenshot});await page.close();
 }
 console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
