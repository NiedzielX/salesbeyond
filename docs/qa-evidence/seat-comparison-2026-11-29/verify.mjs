import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {seatsForEvent} from '../../../src/data/event.ts';
import {encodedImageBytes} from '../../../src/domain/seatComparison.ts';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const url = new URL(process.env.B6_PREVIEW ?? 'http://127.0.0.1:4188');
assert.equal(url.hostname, '127.0.0.1');
const out = process.env.B6_SCREENSHOTS ?? '/tmp/salesbeyond-b6';
await mkdir(out, {recursive: true});
const browser = await chromium.launch({headless: true, executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
const event = 'enea-demo';
const seatA = 'II-2-12-16', seatB = 'C1-54-125', bay = 'III-2-1-1', fourth = 'II-2-12-17';
const holdId = '10000000-0000-4000-8000-000000000006';
const expiry = new Date(Date.now() + 300_000).toISOString();
const hold = {id: holdId, eventId: event, status: 'active', expiresAt: expiry, version: 1, currency: 'PLN', subtotalMinor: 11345, items: [{seatId: seatA, ticketTypeId: 'reduced', priceMinor: 11345}]};
const seatCatalog = Object.fromEntries([event, 'enea-demo-alt'].map(id => [id, seatsForEvent(id)]));
for (const id of [seatA, seatB, bay, fourth]) assert.ok(seatCatalog[event].some(seat => seat.id === id));
assert.equal(seatCatalog[event].find(seat => seat.id === bay).kind, 'wheelchair_bay');

async function fixture(name, viewport, {webgl, activeHold}) {
  const page = await browser.newPage({viewport, hasTouch: viewport.width === 390, reducedMotion: 'reduce'});
  page.setDefaultTimeout(35_000);
  const errors = [], requests = [], holdReads = [];
  let failingSection = null;
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {if (message.type() === 'error' && !message.text().includes('503')) errors.push(message.text());});
  await page.addInitScript(({webgl, activeHold, seatA, holdId}) => {
    if (webgl) {
      // Keep software rendering from saturating Chromium's input and screenshot queue.
      const nativeFrame = window.requestAnimationFrame.bind(window);
      let frame = 0, scheduled = false;
      const callbacks = new Map();
      window.requestAnimationFrame = callback => {
        const id = ++frame;
        callbacks.set(id, callback);
        if (!scheduled) {
          scheduled = true;
          setTimeout(() => nativeFrame(time => {
            scheduled = false;
            const ready = [...callbacks];
            callbacks.clear();
            for (const [, callback] of ready) callback(time);
          }), 220);
        }
        return id;
      };
      window.cancelAnimationFrame = id => callbacks.delete(id);
    } else {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return ['webgl', 'webgl2', 'experimental-webgl'].includes(type) ? null : get.call(this, type, ...args);
      };
    }
    if (activeHold && !localStorage.getItem('salesbeyond:enea-demo:fan:v2:full')) {
      localStorage.setItem('salesbeyond:enea-demo:fan:v2:full', JSON.stringify({version: 1, scope: 'full', cart: [seatA], ticketTypeBySeat: {[seatA]: 'reduced'}}));
      localStorage.setItem('salesbeyond:seat-hold:enea-demo', holdId);
    }
  }, {webgl, activeHold, seatA, holdId});
  await page.route('**/api/seat-api?**', async route => {
    const request = new URL(route.request().url());
    const op = request.searchParams.get('op'), eventId = request.searchParams.get('eventId'), sectionId = request.searchParams.get('sectionId');
    requests.push({op, eventId, sectionId, method: route.request().method()});
    let json = {ok: true};
    if (op === 'status') json = {...json, configured: true, mode: 'service'};
    else if (op === 'current-v2' || op === 'current' || op === 'hold-v2' || op === 'hold') {
      const answer = activeHold && (eventId === event || request.searchParams.get('holdId') === holdId) ? hold : null;
      if (answer) holdReads.push({id: answer.id, expiresAt: answer.expiresAt});
      json = {...json, hold: answer};
    } else if (op === 'inventory') {
      if (failingSection !== null && sectionId === failingSection) {
        await route.fulfill({status: 503, json: {ok: false, error: {code: 'backend_unavailable'}}});
        return;
      }
      const catalog = seatCatalog[eventId];
      const seats = catalog.filter(seat => seat.sectorId === sectionId).map(seat => ({
        seatId: seat.id, sectionId, row: seat.row, number: seat.number,
        priceMinor: seat.id === seatA ? 12345 : seat.id === seatB ? 8279 : Math.round(seat.price * 100),
        status: activeHold && seat.id === seatA ? 'held' : 'available',
      }));
      json = {...json, eventId, status: 'open', version: 1, currency: 'PLN', maxSeats: 4, holdSeconds: 300, preventSingle: false, ...(sectionId ? {seats} : {sections: []})};
    } else if (op !== 'session') {
      await route.fulfill({status: 400, json: {ok: false, error: {code: 'invalid_request'}}});
      return;
    }
    await route.fulfill({json});
  });
  return {name, page, requests, errors, holdReads, fail(section) {failingSection = section;}};
}

const pathFor = (name, step) => `${out}/${name}-${step}.png`;
const controls = page => ({
  button: page.locator('button[aria-haspopup="dialog"]').filter({has: page.locator('.compare-count')}),
  count: page.locator('.compare-count'),
  dialog: page.locator('.compare-dialog'),
  add: page.getByRole('button', {name: /^(Dodaj do porównania|Add to comparison)$/}),
  refresh: page.getByRole('button', {name: /^(Odśwież widok|Refresh view)$/}),
  close: page.locator('.compare-close'),
  notice: page.locator('.compare-notice'),
  cards: page.locator('.compare-card'),
  card: id => page.locator(`.compare-card[data-seat-id="${id}"]`),
});
async function go(page, patch) {
  await page.evaluate(patch => {
    const next = new URL(location.href);
    for (const [key, value] of Object.entries(patch)) next.searchParams.set(key, value);
    history.pushState({}, '', next);
    dispatchEvent(new PopStateEvent('popstate'));
  }, patch);
  if (patch.seat) await page.waitForFunction(id => {
    const [section, row, number] = [...document.querySelectorAll('.ticket-data b')].map(el => el.textContent);
    return new URL(location.href).searchParams.get('seat') === id && `${section}-${Number(row)}-${Number(number)}` === id;
  }, patch.seat);
  if (patch.club) await page.locator(`.app[data-club="${patch.club}"]`).waitFor();
  if (patch.lang) await page.waitForFunction(lang => document.documentElement.lang === lang, patch.lang);
}
async function imageReady(page, id) {
  await page.waitForFunction(id => {
    const [section, row, number] = [...document.querySelectorAll('.ticket-data b')].map(el => el.textContent);
    return new URL(location.href).searchParams.get('seat') === id && `${section}-${Number(row)}-${Number(number)}` === id
      && !!document.querySelector('.seat-recenter-slot button:not(:disabled)')
      && !!document.querySelector('.ticket-preview img')?.naturalWidth;
  }, id);
}
async function saved(page, text) {
  await page.waitForFunction(text => document.querySelector('.compare-notice')?.textContent === text, text);
}
async function readingReady(page, section) {
  await page.waitForFunction(section => document.querySelector('.inventory-status')?.innerText.includes(section)
    && !document.querySelector('.inventory-status button')?.disabled, section);
}
async function assertLayout(page, dialog, mobile) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.equal(await dialog.evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  const cards = await dialog.locator('.compare-card').evaluateAll(items => items.map(el => ({x: el.offsetLeft, y: el.offsetTop})));
  if (cards.length > 1) assert.equal(mobile ? cards[0].x : cards[0].y, mobile ? cards[1].x : cards[1].y);
}
async function saveScreenshot(locator, name, step) {
  await locator.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
  const path = pathFor(name, step);
  await locator.screenshot({path, timeout: 35_000});
  return path;
}
const timer = async page => (await page.locator('.hold-clock strong').textContent()).split(':').reduce((a, b) => a * 60 + Number(b), 0);

async function webglDesktop() {
  const ctx = await fixture('desktop-webgl', {width: 1440, height: 900}, {webgl: true, activeHold: true});
  const {page, name, requests, errors, holdReads} = ctx;
  const ui = controls(page);
  await page.goto(`${url}?event=${event}&lang=pl&seat=${seatA}`);
  await imageReady(page, seatA);
  await page.locator('.hold-active').waitFor();
  await readingReady(page, 'II-2');
  const initialClock = await timer(page);
  const basket = () => page.evaluate(() => {
    const {cart, ticketTypeBySeat} = JSON.parse(localStorage.getItem('salesbeyond:enea-demo:fan:v2:full'));
    return {cart, ticketTypeBySeat};
  });
  const cartBefore = await basket();
  assert.deepEqual(cartBefore, {cart: [seatA], ticketTypeBySeat: {[seatA]: 'reduced'}});
  assert.equal(await page.locator('.basket-seats select').inputValue(), 'reduced');
  const canvas = await page.locator('.scene canvas').elementHandle();
  assert.ok(await canvas.evaluate(el => el.getContext('webgl2')));
  assert.equal(requests.filter(req => req.method !== 'GET').length, 0);
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('SeatComparisonDialog'))), false);
  await ui.add.click();
  await saved(page, 'Dodano miejsce do porównania.');
  console.log(name, 'saved', new URL(page.url()).searchParams.get('seat'));
  await ui.add.click();
  await saved(page, 'To miejsce jest już w porównaniu.');
  await go(page, {seat: seatB});
  await imageReady(page, seatB);
  await readingReady(page, 'C1');
  await page.getByRole('button', {name: 'Z kibicami', exact: true}).click();
  await imageReady(page, seatB);
  await ui.add.click();
  await saved(page, 'Dodano miejsce do porównania.');
  console.log(name, 'saved', new URL(page.url()).searchParams.get('seat'));
  await go(page, {seat: bay});
  await imageReady(page, bay);
  await readingReady(page, 'III-2');
  await ui.add.click();
  await saved(page, 'Dodano miejsce do porównania.');
  console.log(name, 'saved', new URL(page.url()).searchParams.get('seat'));
  await go(page, {seat: fourth});
  await imageReady(page, fourth);
  await readingReady(page, 'II-2');
  await ui.add.click();
  assert.match(await ui.notice.innerText(), /maksymalnie 3/);
  const requestsBeforeOpen = requests.length;
  await ui.button.focus();
  await page.keyboard.press('Enter');
  await ui.dialog.waitFor();
  await page.waitForFunction(() => document.activeElement?.classList.contains('compare-close'));
  assert.equal(requests.length, requestsBeforeOpen, 'opening does not request inventory or holds');
  assert.deepEqual(await ui.cards.evaluateAll(cards => cards.map(card => card.dataset.seatId)), [seatA, seatB, bay]);
  assert.match(await ui.card(seatA).innerText(), /123,45/);
  assert.match(await ui.card(seatA).innerText(), /Twoja czasowa blokada/);
  assert.match(await ui.card(seatB).innerText(), /82,79/);
  assert.match(await ui.card(seatA).innerText(), /Puste trybuny/);
  assert.match(await ui.card(seatB).innerText(), /Z kibicami/);
  assert.notEqual(await ui.card(seatA).locator('time').getAttribute('datetime'), await ui.card(seatB).locator('time').getAttribute('datetime'));
  const images = await ui.dialog.locator('img').evaluateAll(imgs => Promise.all(imgs.map(async img => {await img.decode(); return {src: img.src, width: img.naturalWidth, height: img.naturalHeight};})));
  assert.equal(images.length, 3);
  assert.equal(new Set(images.map(image => image.src)).size, 3);
  for (const image of images) assert.ok(image.width <= 640 && image.height <= 360 && encodedImageBytes(image.src) <= 250 * 1024);
  await assertLayout(page, ui.dialog, false);
  console.log(name, 'verified 3 images and local API isolation');
  const desktop = await saveScreenshot(ui.dialog, name, 'pl');
  await page.keyboard.press('Tab');
  assert.ok(await ui.dialog.evaluate(el => el.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await ui.dialog.waitFor({state: 'detached'});
  await page.waitForFunction(() => document.activeElement?.classList.contains('compare-button') && document.activeElement?.hasAttribute('aria-haspopup'));
  assert.equal(new URL(page.url()).searchParams.get('seat'), fourth);
  const scene = await saveScreenshot(page.locator('.viewport'), name, 'fourth');
  await go(page, {seat: seatA});
  await imageReady(page, seatA);
  const beforeProfile = await page.locator('.ticket-preview img').getAttribute('src');
  await go(page, {club: 'club-demo', lang: 'en'});
  await imageReady(page, seatA);
  assert.notEqual(await page.locator('.ticket-preview img').getAttribute('src'), beforeProfile);
  await page.getByRole('button', {name: 'Hide roof'}).click();
  await imageReady(page, seatA);
  await ui.button.click();
  await ui.dialog.waitFor();
  assert.match(await ui.card(seatA).innerText(), /previous club profile/);
  assert.match(await ui.card(seatA).innerText(), /Base price before ticket type selection/);
  assert.equal(await ui.card(seatA).locator('img').getAttribute('src'), images[0].src);
  const english = await saveScreenshot(ui.dialog, name, 'en-club');
  await ui.close.click();
  await ui.refresh.click();
  await saved(page, 'Saved view refreshed.');
  await ui.button.click();
  await ui.dialog.waitFor();
  assert.doesNotMatch(await ui.card(seatA).innerText(), /previous club profile/);
  assert.match(await ui.card(seatA).innerText(), /With fans · Roof hidden/);
  assert.notEqual(await ui.card(seatA).locator('img').getAttribute('src'), images[0].src);
  await ui.card(seatB).getByRole('button', {name: 'View in 3D'}).click();
  await imageReady(page, seatB);
  assert.equal(new URL(page.url()).searchParams.get('seat'), seatB);
  assert.ok(await canvas.evaluate(el => el === document.querySelector('.scene canvas')));
  assert.deepEqual(await basket(), cartBefore);
  assert.equal(await page.locator('.basket-seats select').inputValue(), 'reduced');
  assert.equal(await page.evaluate(() => localStorage.getItem('salesbeyond:seat-hold:enea-demo')), holdId);
  assert.ok(holdReads.length > 0 && holdReads.every(read => read.id === holdId && read.expiresAt === expiry));
  const finalClock = await timer(page);
  assert.ok(finalClock < initialClock && finalClock > 0);
  assert.ok(Math.abs(finalClock - (Date.parse(expiry) - Date.now()) / 1000) < 2);
  const writes = requests.filter(req => req.method !== 'GET' || /quote|create|release/.test(req.op));
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  const result = {name, desktop, english, scene, holdReads, initialClock, finalClock, writes, errors, images: images.map(({width,height,src}) => ({width,height,bytes: encodedImageBytes(src)}))};
  await page.close();
  return result;
}

async function mobileFallback() {
  const {page, name, requests, errors, fail} = await fixture('mobile-fallback', {width: 390, height: 844}, {webgl: false, activeHold: false});
  const ui = controls(page);
  await page.clock.install();
  await page.goto(`${url}?event=${event}&lang=en&seat=${seatA}`);
  await page.locator('.map-fallback').waitFor();
  await readingReady(page, 'II-2');
  await ui.add.tap();
  await saved(page, 'Place added to comparison.');
  await go(page, {seat: seatB});
  await readingReady(page, 'C1');
  await ui.add.tap();
  await saved(page, 'Place added to comparison.');
  await ui.button.tap();
  await ui.dialog.waitFor();
  assert.equal(await ui.dialog.getByText('3D preview unavailable', {exact: true}).count(), 2);
  const seatBTime = await ui.card(seatB).locator('time').getAttribute('datetime');
  const mobile = await saveScreenshot(ui.dialog, name, 'en');
  await assertLayout(page, ui.dialog, true);
  await ui.close.tap();
  fail('C1');
  await page.locator('.inventory-status button').tap();
  await page.waitForFunction(() => document.querySelector('.inventory-status')?.innerText.includes('Availability could not be updated'));
  await ui.button.tap();
  assert.match(await ui.card(seatB).innerText(), /availability unconfirmed/);
  assert.equal(await ui.card(seatB).locator('time').getAttribute('datetime'), seatBTime);
  assert.match(await ui.card(seatA).innerText(), /Available at last reading/);
  await ui.close.tap();
  await page.getByRole('button', {name: 'Reset stadium view'}).tap();
  await ui.button.tap();
  await ui.dialog.waitFor();
  const before = requests.length;
  await page.clock.fastForward(31_000);
  await page.waitForFunction(id => document.querySelector(`[data-seat-id="${id}"] .compare-reading`)?.innerText.includes('availability unconfirmed'), seatA);
  assert.equal(requests.length, before, 'freshness clock does not fetch, even from overview');
  await ui.card(seatB).getByRole('button', {name: /Remove from comparison/}).tap();
  assert.equal(await ui.cards.count(), 1);
  await ui.dialog.getByRole('button', {name: 'Clear comparison'}).tap();
  assert.equal(await ui.cards.count(), 0);
  await ui.close.tap();
  await go(page, {seat: bay});
  await ui.add.tap();
  await saved(page, 'Place added to comparison.');
  await page.getByRole('radio', {name: /Demo match B/}).tap();
  await page.waitForFunction(() => new URL(location.href).searchParams.get('event') === 'enea-demo-alt');
  await ui.button.tap();
  await ui.dialog.waitFor();
  assert.equal(await ui.cards.count(), 0);
  assert.equal(await ui.count.textContent(), '0/3');
  assert.deepEqual(errors, []);
  assert.deepEqual(requests.filter(req => req.method !== 'GET'), []);
  const result = {name, mobile, timedExpiry: true, failedRefresh: true, eventCleared: true, errors};
  await page.close();
  return result;
}

async function mobileWebgl() {
  const {page, name, errors} = await fixture('mobile-webgl', {width: 390, height: 844}, {webgl: true, activeHold: false});
  const ui = controls(page);
  await page.goto(`${url}?event=${event}&lang=pl&seat=${bay}`);
  await imageReady(page, bay);
  await ui.add.tap();
  await saved(page, 'Dodano miejsce do porównania.');
  await go(page, {seat: seatA});
  await imageReady(page, seatA);
  await ui.add.tap();
  await saved(page, 'Dodano miejsce do porównania.');
  await ui.button.tap();
  await ui.dialog.waitFor();
  await assertLayout(page, ui.dialog, true);
  assert.equal(await ui.dialog.locator('img').count(), 2);
  const mobile = await saveScreenshot(ui.dialog, name, 'pl');
  assert.deepEqual(errors, []);
  await page.close();
  return {name, mobile, errors};
}

const results = [];
try {
  const runs = [mobileFallback, webglDesktop, mobileWebgl].filter(run => !process.env.B6_RUN || run.name === process.env.B6_RUN);
  assert.ok(runs.length, 'Unknown B6_RUN');
  for (const run of runs) {
    try {
      const result = await run();
      results.push(result);
      console.log(result);
    } catch (error) {
      results.push({name: run.name, error: String(error)});
      console.error(error);
      for (const context of browser.contexts()) await context.close();
    }
  }
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2));
  assert.equal(results.some(result => result.error), false);
} finally {
  await browser.close();
}
