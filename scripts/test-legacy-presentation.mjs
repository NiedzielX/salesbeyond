import assert from 'node:assert/strict';
// Optional real-engine regression. Requires a running Vite dev server.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=(process.env.QA_URL??'http://127.0.0.1:4185').replace(/\/$/,'');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
await page.route('**/__legacy-presentation-harness',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}#panorama,#venue{width:100vw;height:100vh}</style><div id="panorama"></div><div id="venue"></div>'}));
await page.goto(base+'/__legacy-presentation-harness');
const direct=await page.evaluate(async()=>{
 const {mountPanorama}=await import('/node_modules/@seatlayer/core/dist/view3d/crossfade/panorama.js');
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;const ctx=canvas.getContext('2d');const grad=ctx.createLinearGradient(0,0,0,256);grad.addColorStop(0,'#4678a8');grad.addColorStop(.5,'#a5c2d4');grad.addColorStop(1,'#21553a');ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);const image=canvas.toDataURL('image/png');
 const root=document.querySelector('#panorama');const view={url:image,sourceWidth:512,sourceHeight:256};window.__testView=view;const handle=mountPanorama(root,view,{lookAroundHint:'Drag to look around from your selected seat.',fadeMs:0});
 const leaf=text=>[...root.querySelectorAll('*')].find(el=>el.childElementCount===0&&el.textContent?.trim()===text);
 const en='Drag to look around from your selected seat.',pl='Przeciągnij, aby rozejrzeć się z wybranego miejsca.';let hint=leaf(en);if(!hint)throw new Error('English hint not mounted');
 handle.setLookAroundHint(pl);const samePl=hint.isConnected&&hint===leaf(pl);handle.setLookAroundHint(en);const sameEn=hint.isConnected&&hint===leaf(en);
 window.__fallback=handle;return {samePl,sameEn};
});
assert.equal(direct.samePl,true,'fallback updates the existing hint element');assert.equal(direct.sameEn,true,'fallback updates the same element back to English');
await page.evaluate(()=>{const root=document.querySelector('#panorama');const leaves=[...root.querySelectorAll('*')].filter(el=>el.childElementCount===0);leaves.find(el=>el.textContent?.trim()==='Drag to look around from your selected seat.')?.closest('[role="dialog"]')?.scrollIntoView();});
await page.screenshot({path:'/tmp/b5b-legacy-public-desktop.png',fullPage:true});
await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);const mobile=await page.evaluate(()=>({innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth}));assert.equal(mobile.documentWidth<=mobile.innerWidth,true,'mobile page must not overflow horizontally');await page.screenshot({path:'/tmp/b5b-legacy-public-mobile.png',fullPage:true});
await page.evaluate(()=>{window.__fallback.dispose();document.querySelector('#panorama').style.display='none';Object.assign(document.querySelector('#venue').style,{position:'fixed',inset:'0'});});
await page.setViewportSize({width:1440,height:900});
const venue=await page.evaluate(async()=>{
 const {prepareLocalScene}=await import('/src/integrations/localScene.ts');
 const {mountVenue3D}=await import('/node_modules/.vite/deps/@seatlayer_core_view3d.js');
 const {doc,seats,prepared}=prepareLocalScene(false);const target=document.querySelector('#venue');
 const handle=mountVenue3D(target,{doc,seats,prepared,estimate:false},{lookAroundHint:'English hint',arriveAtSeatEye:false,seatViewStops:false,skipInitialOverviewAnimation:true,getSeatView:()=>window.__testView,seatViewActionLabel:()=>"Open test panorama"});
 const exists=typeof handle.setPresentation==='function';if(!exists)throw new Error('optimized Venue3DHandle is missing setPresentation');
 handle.setPresentation({lookAroundHint:'Polish hint'});handle.setPresentation({lookAroundHint:'English hint'});
 window.__venue=handle;const nativeId=seats[0].id;handle.setSelection([nativeId]);
 const result=await Promise.race([handle.flyToSeat(nativeId).then(()=>({finished:true})),new Promise(resolve=>setTimeout(()=>resolve({finished:false}),12000))]);
 const stop=handle.seatViewStop();const en='English hint',pl='Polish hint';
 const leaf=text=>[...target.querySelectorAll('*')].find(el=>el.childElementCount===0&&el.textContent?.trim()===text);
 const hint=leaf(en),canvas=target.querySelector('canvas');
 if(hint){handle.setPresentation({lookAroundHint:pl});if(hint!==leaf(pl))throw Error('3D hint node replaced');handle.setPresentation({lookAroundHint:en});if(hint!==leaf(en))throw Error('3D hint did not switch back');if(canvas!==target.querySelector('canvas')||stop!==handle.seatViewStop())throw Error('3D presentation changed view');}
 const stats=handle.stats();return {exists,seatCount:stats.seatCount,nativeId,result,stop,activeHint:!!hint};
});assert.equal(venue.exists,true,'optimized Venue3D entry exposes setPresentation');
const action=page.getByRole('button',{name:/Open test panorama/});await action.waitFor({timeout:5000});await action.click();
const hint=page.getByText('English hint',{exact:true});await hint.waitFor({timeout:8000});
const active=await page.evaluate(()=>{
 const root=document.querySelector('#venue'),handle=window.__venue;
 const leaf=text=>[...root.querySelectorAll('*')].find(el=>el.childElementCount===0&&el.textContent?.trim()===text);
 const hint=leaf('English hint'),canvas=root.querySelector('canvas'),camera=handle.getQualityEvidence().camera;
 handle.setPresentation({lookAroundHint:'Polish hint'});if(hint!==leaf('Polish hint'))throw Error('WebGL active hint node changed');
 handle.setPresentation({lookAroundHint:'English hint'});if(hint!==leaf('English hint'))throw Error('WebGL active hint did not update back');
 if(canvas!==root.querySelector('canvas')||JSON.stringify(camera)!==JSON.stringify(handle.getQualityEvidence().camera))throw Error('WebGL presentation changed camera/canvas');
 return {sameHint:true,sameCanvas:true,sameCamera:true};
});
venue.activeHint=true;venue.active=active;
await page.screenshot({path:'/tmp/b5b-legacy-webgl-active.png'});await page.evaluate(()=>window.__venue.dispose());
await page.waitForTimeout(200);const overflowFinal=await page.evaluate(()=>({innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth}));
assert.deepEqual(errors,[],'no browser errors');
console.log(JSON.stringify({direct:{samePl:direct.samePl,sameEn:direct.sameEn},venue,mobile,overflowFinal,errors,screenshots:['/tmp/b5b-legacy-public-desktop.png','/tmp/b5b-legacy-public-mobile.png']},null,2));
}finally{await browser.close();}
