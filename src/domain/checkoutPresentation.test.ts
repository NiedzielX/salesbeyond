import assert from 'node:assert/strict';
import {test} from 'node:test';
import {restoreCheckoutPresentation, saveCheckoutPresentation} from './checkoutPresentation.ts';

const id = '00000000-0000-4000-8000-000000000001';
const order = {eventId: 'enea-demo', id};

function storage() {
  const data = new Map<string, string>();
  return {getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => {data.set(key, value);}};
}

test('Stripe return recovers locale and club only for the same order and event', () => {
  const session = storage();
  saveCheckoutPresentation(session, order, 'en', '?event=enea-demo&lang=en&club=club-demo');
  const url = new URL(`https://stadium.test/?event=enea-demo&checkout=${id}`);
  const restored = restoreCheckoutPresentation(session, url);
  assert.equal(restored.search, `?event=enea-demo&checkout=${id}&lang=en&club=club-demo`);
  assert.equal(url.searchParams.has('lang'), false);
  url.searchParams.set('event', 'other-event');
  assert.equal(restoreCheckoutPresentation(session, url), url);
  url.searchParams.set('event', order.eventId);
  url.searchParams.set('checkout', '00000000-0000-4000-8000-000000000002');
  assert.equal(restoreCheckoutPresentation(session, url), url);
  url.searchParams.set('checkout', id);
  url.searchParams.set('lang', 'pl');
  url.searchParams.set('club', 'poznan-demo');
  assert.equal(restoreCheckoutPresentation(session, url).href, url.href);
});
