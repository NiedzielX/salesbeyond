// Optional real-CSS acceptance. Requires a local dev or preview server.
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.QA_URL??'http://127.0.0.1:4186';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Use a local fixture server');
function luminance(rgb){
 const values=rgb.match(/[\d.]+/g)?.map(Number);
 assert.ok(values?.length===3,'opaque computed RGB required: '+rgb);
 const [r,g,b]=values.map(v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
 return .2126*r+.7152*g+.0722*b;
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],results=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/seat-api**',route=>route.fulfill({json:{ok:true,configured:false,mode:'demo'}}));
 // This checks CSS, not WebGL; avoid creating expensive geometry for the fixture.
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'||type==='webgl2'?null:original.call(this,type,...args);};});
 for(const club of ['poznan-demo','club-demo']){
  await page.goto(base+'/?lang=en&club='+club);
  const button=page.locator('.group-search button');await button.waitFor();await button.scrollIntoViewIfNeeded();
  const capture=async state=>{
   const colors=await button.evaluate(el=>{
    const s=getComputedStyle(el),p=getComputedStyle(document.querySelector('.group-finder'));
    return {color:s.color,background:s.backgroundColor,outlineColor:s.outlineColor,outlineWidth:s.outlineWidth,outlineStyle:s.outlineStyle,focus:el.matches(':focus-visible'),hover:el.matches(':hover'),active:el.matches(':active'),surface:p.backgroundColor,text:p.color};
   });
   const ratios={button:contrast(colors.color,colors.background),surface:contrast(colors.text,colors.surface)};
   assert.ok(ratios.button>=4.5,club+' '+state+' primary text');
   assert.ok(ratios.surface>=4.5,club+' '+state+' surface text');
   if(state==='hover')assert.ok(colors.hover);
   if(state==='pressed')assert.ok(colors.active);
   if(state==='focus'){
    assert.ok(colors.focus,'actual keyboard focus-visible required');
    assert.equal(colors.outlineStyle,'solid');assert.ok(parseFloat(colors.outlineWidth)>=2);
    ratios.focusSurface=contrast(colors.outlineColor,colors.surface);
    ratios.focusPrimary=contrast(colors.outlineColor,colors.background);
    assert.ok(ratios.focusSurface>=3);assert.ok(ratios.focusPrimary>=3);
   }
   results.push({club,state,colors,ratios});
  };
  await page.mouse.move(0,0);await capture('normal');
  await button.hover();await page.waitForTimeout(250);await capture('hover');
  await page.mouse.down();await capture('pressed');
  // Release outside the button so the test does not trigger group search.
  await page.mouse.move(0,0);await page.mouse.up();
  await page.keyboard.press('Tab');await button.focus();await capture('focus');
  await page.screenshot({path:`/tmp/b5b-contrast-${club}.png`});
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({results,errors},null,2));
}finally{await browser.close();}
