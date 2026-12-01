import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.QA_URL??'http://127.0.0.1:4198';
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Local fixture only');
const out = '/tmp/salesbeyond-final-terraces';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = { base, captures: [], scenarios: [], failures: [], blockedApiCalls: [] };

function attachMocks(page, errors, webglOff = false) {
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('request', req => {
    if (new URL(req.url()).pathname.startsWith('/api/') && req.method() !== 'GET') results.blockedApiCalls.push(`${req.method()} ${req.url()}`);
  });
  page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/seat-api') return route.fulfill({ json: { ok: true, configured: false, mode: 'demo' } });
    if (url.pathname === '/api/cart') return route.fulfill({ json: { ok: true, configured: false, mode: 'unavailable', cart: null } });
    if (url.pathname === '/api/checkout') return route.fulfill({ json: { ok: true, configured: false, mode: 'unavailable' } });
    return route.fulfill({ status: 503, json: { ok: false, configured: false, mode: 'unavailable' } });
  });
  if (webglOff) page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') return null;
      return original.call(this, type, ...args);
    };
  });
  else page.addInitScript(() => {
    const native = window.requestAnimationFrame.bind(window);
    let serial = 0, scheduled = false;
    const callbacks = new Map();
    window.requestAnimationFrame = fn => {
      const id = ++serial; callbacks.set(id, fn);
      if (!scheduled) { scheduled = true; setTimeout(() => native(time => { scheduled = false; const pending = [...callbacks.values()]; callbacks.clear(); pending.forEach(cb => cb(time)); }), 220); }
      return id;
    };
    window.cancelAnimationFrame = id => callbacks.delete(id);
  });
}

async function newPage(width, height, webglOff = false) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width === 390 });
  const errors = []; attachMocks(page, errors, webglOff); page.setDefaultTimeout(45000);
  return { page, errors };
}
const seatUrl = (sector, seat) => `${base}/?event=enea-demo&seat=${sector}-23-${seat}&lang=pl`;
const back = page => page.getByRole('button', { name: /Wróć do rzędu 23|Back to row 23/ }).first();
async function waitView(page, seat) {
  await page.waitForFunction(id => new URL(location.href).searchParams.get('seat') === id, seat);
  await page.locator('.scene canvas').waitFor({ timeout: 30000 });
  await page.locator('.row-marker').waitFor({ state: 'detached', timeout: 30000 });
}
async function capture(page, name, selector = '.viewport') {
  const path = `${out}/${name}.png`;
  await page.locator(selector).screenshot({ path }); results.captures.push(path); return path;
}
async function assertNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false, 'horizontal overflow');
  return overflow;
}

try {
  // Desktop I-3: row view, both bays via pointer, plus Enter and Space with localized URL/label checks.
  {
    const { page, errors } = await newPage(1440, 900);
    await page.goto(seatUrl('I-3', 35)); await page.locator('.scene canvas').waitFor({ timeout: 30000 }); await back(page).click();
    await page.locator('.row-marker').waitFor(); await page.locator('.viewport').scrollIntoViewIfNeeded();
    const targets = page.locator('button.platform-symbol'); assert.equal(await targets.count(), 2);
    assert.match(await targets.nth(0).getAttribute('aria-label'), /accessible|wheelchair|niepełnospraw|wózk|zatok/i);
    const rects = await targets.evaluateAll(bs => bs.map(b => { const r=b.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; }));
    for (const r of rects) assert.ok(r.width >= 44 && r.height >= 44, `small hit target ${JSON.stringify(r)}`);
    assert.ok(rects[0].x + rects[0].width <= rects[1].x || rects[1].x + rects[1].width <= rects[0].x || rects[0].y + rects[0].height <= rects[1].y || rects[1].y + rects[1].height <= rects[0].y, 'platform markers overlap');
    await capture(page, 'row-I3');
    for (const [index, seat] of [[0, 35], [1, 37]]) {
      await targets.nth(index).click(); await waitView(page, `I-3-23-${seat}`);
      await back(page).click(); await page.locator('.row-marker').waitFor();
    }
    await page.locator('.language-control select').selectOption('en');
    const first = page.locator('button.platform-symbol').first(); await first.focus(); await first.press('Enter'); await waitView(page, 'I-3-23-35');
    await page.locator('.crowd-toggle button').nth(1).click(); await page.waitForTimeout(500); assert.equal(new URL(page.url()).searchParams.get('seat'),'I-3-23-35'); await capture(page, 'POV-filled-I3');
    await page.locator('.crowd-toggle button').nth(0).click(); await page.waitForTimeout(400); assert.equal(new URL(page.url()).searchParams.get('seat'),'I-3-23-35');
    assert.equal(await page.locator('button.platform-symbol').count(), 0, 'markers should hide in POV');
    await back(page).click(); await page.locator('.row-marker').waitFor();
    const second = page.locator('button.platform-symbol').nth(1); await second.focus(); await second.press('Space'); await waitView(page, 'I-3-23-37');
    assert.equal(new URL(page.url()).searchParams.get('seat'),'I-3-23-37');
    const horizontalOverflow = await assertNoHorizontalOverflow(page); assert.deepEqual(errors, []); results.scenarios.push({viewport:'desktop-1440x900',sector:'I-3',rowText:await page.locator('.row-marker').count(),pointer:[35,37],keyboard:['Enter→35','Space→37'],crowdOnOffPreservedSeat:true,hitboxes:rects,horizontalOverflow,errors}); await page.close();
  }

  // Mobile III-3: touch both bay buttons, then capture row, empty POV, filled POV.
  {
    const { page, errors } = await newPage(390, 844);
    await page.goto(seatUrl('III-3',35)); await page.locator('.scene canvas').waitFor({ timeout: 30000 }); await back(page).click();
    await page.locator('.row-marker').waitFor(); await page.locator('.viewport').scrollIntoViewIfNeeded();
    const targets=page.locator('button.platform-symbol'); assert.equal(await targets.count(),2);
    const rects=await targets.evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};}));
    for(const r of rects) assert.ok(r.width>=44&&r.height>=44,`small hit target ${JSON.stringify(r)}`);
    assert.ok(rects[0].x+rects[0].width<=rects[1].x||rects[1].x+rects[1].width<=rects[0].x||rects[0].y+rects[0].height<=rects[1].y||rects[1].y+rects[1].height<=rects[0].y,'platform markers overlap');
    await capture(page,'row-III3');
    for(const [index,seat] of [[0,35],[1,37]]) { await targets.nth(index).tap(); await waitView(page,`III-3-23-${seat}`); await back(page).click(); await page.locator('.row-marker').waitFor(); }
    await targets.first().tap(); await waitView(page,'III-3-23-35'); await capture(page,'POV-empty-III3');
    await page.locator('.crowd-toggle button').nth(1).click(); await page.waitForTimeout(500); assert.equal(new URL(page.url()).searchParams.get('seat'),'III-3-23-35'); await capture(page,'POV-filled-III3');
    await page.locator('.crowd-toggle button').nth(0).click(); await page.waitForTimeout(400); assert.equal(new URL(page.url()).searchParams.get('seat'),'III-3-23-35');
    assert.equal(new URL(page.url()).searchParams.get('seat'),'III-3-23-35');
    await back(page).click(); await page.locator('.row-marker').waitFor();
    const horizontalOverflow = await assertNoHorizontalOverflow(page); assert.deepEqual(errors,[]); results.scenarios.push({viewport:'mobile-390x844',sector:'III-3',pointer:['tap35','tap37'],crowdOnOffPreservedSeat:true,hitboxes:rects,horizontalOverflow,errors}); await page.close();
  }

  // Independent fresh context: disable WebGL contexts, then document the native 2D plan.
  {
    const { page, errors } = await newPage(390,844,true);
    await page.goto(seatUrl('III-3',35));
    await page.locator('.native-map canvas').first().waitFor({state:'visible',timeout:30000});
    assert.ok(await page.locator('.native-map canvas').count()>0,'native 2D plan canvas');
    assert.equal(await page.locator('.map-loading').count(),0,'map finishes loading');
    assert.equal(new URL(page.url()).searchParams.get('seat'),'III-3-23-35');
    await page.evaluate(()=>document.fonts.ready); await page.waitForTimeout(1000);
    await capture(page,'plan-2D-III3');
    const horizontalOverflow = await assertNoHorizontalOverflow(page); assert.deepEqual(errors,[]);
    results.scenarios.push({viewport:'mobile-390x844',sector:'III-3',mode:'native2D noWebGL',selectedSeat:'III-3-23-35',nativeCanvas:true,mapLoading:false,horizontalOverflow,errors}); await page.close();
  }
} catch (error) { results.failures.push(error.stack ?? String(error)); }
finally { await browser.close(); await writeFile(`${out}/results.json`,JSON.stringify(results,null,2)); }
console.log(JSON.stringify(results,null,2));
if (results.failures.length) process.exitCode = 1;
