// Optional real-engine regression; run Vite and supply an existing Playwright installation.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=(process.env.QA_URL??'http://127.0.0.1:4185').replace(/\/$/,'');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
const pageErrors=[];
const page=await browser.newPage({viewport:{width:1100,height:850},deviceScaleFactor:1});
page.on('pageerror',e=>pageErrors.push(e.message));
await page.route(base+'/__qa_native_renderer',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div id="renderer" style="position:absolute;left:10px;top:10px;width:1000px;height:620px"></div></body></html>'}));
await page.goto(base+'/__qa_native_renderer');
await page.waitForFunction(()=>!!document.querySelector('#renderer'));
const beforeAfter=await page.evaluate(async()=>{
 const core=await import('/node_modules/.vite/deps/@seatlayer_core.js');
 const {createFullChart}=await import('/src/data/fullChart.ts');
 const {resolveClubPresentation,seatLabelColor}=await import('/src/data/clubPresentation.ts');
 const profileA=resolveClubPresentation('poznan-demo'),profileB=resolveClubPresentation('club-demo');
 const chart=createFullChart(true,profileA.colors);let callbackCount=0;
 const callbackState={count:0};const renderer=core.createRenderer(document.querySelector('#renderer'),{maxSelection:6,selectableStatuses:['free','booked'],loadingReveal:'progressive',portraitFitCrop:false,onSelect:()=>callbackState.count++,onDeselect:()=>callbackState.count++,onSectionTap:()=>callbackState.count++,onBackdropTap:()=>callbackState.count++});
 renderer.setChart(chart.doc);
 const [first,booked,owned,paintSample]=[...chart.domainByNative].filter(([,s])=>s.available).slice(0,4);
 renderer.setStatus([booked[0]],'booked');renderer.setStatus([owned[0]],'held');renderer.setOwnedHold([owned[0]]);renderer.select([first[0]]);renderer.setSelectionFocus(first[0]);renderer.focusSection(first[1].sectorId);
 await new Promise(r=>setTimeout(r,1200));
 const ids=[first[0],booked[0],owned[0]],refs={chartDoc:renderer.chartDoc,seats:renderer.seats,firstCircle:renderer.circleById.get(first[0]),paintCircle:renderer.circleById.get(paintSample[0])};
 const snap=()=>({status:ids.map(id=>renderer.getStatus(id)),selection:renderer.getSelection().map(s=>s.id),owned:[...renderer.ownedHold],focus:renderer.selectionFocusId,camera:renderer.getCameraPose(),paint:renderer.circleById.get(paintSample[0])?.fill(),category:renderer.categoryDisplayColor?.(chart.domainByNative.get(paintSample[0]).sectorId),background:renderer.canvasBackground,selectionColor:renderer.effSelection,focusRing:renderer.focusRing.stroke(),callbacks:callbackState.count,chartSame:renderer.chartDoc===refs.chartDoc,seatsSame:renderer.seats===refs.seats,firstCircleSame:renderer.circleById.get(first[0])===refs.firstCircle,paintCircleSame:renderer.circleById.get(paintSample[0])===refs.paintCircle,seatCount:renderer.seatCount()});
 const before=snap();window.__renderer=renderer;window.__before=before;window.__callbackState=callbackState;window.__ids=ids;window.__paintId=paintSample[0];window.__categoryKey=chart.domainByNative.get(paintSample[0]).sectorId;window.__refs={chartDoc:renderer.chartDoc,seats:renderer.seats,firstCircle:renderer.circleById.get(first[0]),paintCircle:renderer.circleById.get(paintSample[0])};
 if(typeof renderer.setPresentation!=='function')throw new Error('Patched renderer has no public setPresentation');
 const after=before;return {engineVersion:'0.109.1',patchedSetter:typeof renderer.setPresentation==='function',profileA:profileA.colors,profileB:profileB.colors,seatIds:ids,before,after};
});
await page.screenshot({path:'/tmp/b5b-seatlayer-renderer-before.png'});
const update=await page.evaluate(async()=>{const core=await import('/node_modules/.vite/deps/@seatlayer_core.js');const {resolveClubPresentation,seatLabelColor}=await import('/src/data/clubPresentation.ts');const {createFullChart}=await import('/src/data/fullChart.ts');const chart=createFullChart(true,resolveClubPresentation('poznan-demo').colors),colors=resolveClubPresentation('club-demo').colors;window.__renderer.setPresentation({theme:{background:colors.surface,selectionColor:colors.selected,accent:colors.primary,seatLabelColor:seatLabelColor(colors)},focusColor:colors.focus,categoryColours:Object.fromEntries(chart.doc.categories.map(c=>[c.key,colors.seat]))});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const r=window.__renderer;return {before:window.__before,after:{status:window.__ids.map(id=>r.getStatus(id)),selection:r.getSelection().map(s=>s.id),owned:[...r.ownedHold],focus:r.selectionFocusId,camera:r.getCameraPose(),paint:r.circleById.get(window.__paintId)?.fill(),category:r.categoryDisplayColor?.(window.__categoryKey),background:r.canvasBackground,selectionColor:r.effSelection,focusRing:r.focusRing.stroke(),chartSame:r.chartDoc===window.__refs.chartDoc,seatsSame:r.seats===window.__refs.seats,firstCircleSame:r.circleById.get(window.__ids[0])===window.__refs.firstCircle,paintCircleSame:r.circleById.get(window.__paintId)===window.__refs.paintCircle,callbacks:window.__callbackState.count}}});
await page.screenshot({path:'/tmp/b5b-seatlayer-renderer-after.png'});
const checks={paintChanged:update.before.paint!==update.after.paint&&update.after.paint==='#70827f',categoryChanged:update.before.category!==update.after.category&&update.after.category==='#70827f',selectionColorUpdated:update.after.selectionColor==='#bd7430',focusRingUpdated:update.after.focusRing==='#9466c8',cameraStable:JSON.stringify(update.before.camera)===JSON.stringify(update.after.camera),statusStable:JSON.stringify(update.before.status)===JSON.stringify(update.after.status),selectionStable:JSON.stringify(update.before.selection)===JSON.stringify(update.after.selection),ownedStable:JSON.stringify(update.before.owned)===JSON.stringify(update.after.owned),focusSeatStable:update.before.focus===update.after.focus,nodesStable:update.after.chartSame&&update.after.seatsSame&&update.after.firstCircleSame&&update.after.paintCircleSame,callbacksStable:update.before.callbacks===0&&update.after.callbacks===0};if(Object.values(checks).some(x=>!x))throw new Error('Renderer contract failed '+JSON.stringify(checks));console.log(JSON.stringify({setup:beforeAfter,update,checks},null,2));if(pageErrors.length)throw Error(JSON.stringify(pageErrors));
}finally{await browser.close();}
