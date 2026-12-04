import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createDemoTicketFlow} from './demoTicketFlow.ts';
import type {CheckoutOrder, CheckoutStatus} from './checkout.ts';
import type {BuyerTicketOrder} from './buyerOrders.ts';

const id = '10000000-0000-4000-8000-000000000001';
const order: CheckoutOrder = {
  id, holdId: '20000000-0000-4000-8000-000000000001', eventId: 'enea-demo',
  status: 'paid', currency: 'PLN', subtotalMinor: 6501,
  items: [{seatId: '101-1-1', ticketTypeId: 'standard', priceMinor: 6501}],
  expiresAt: '2026-11-30T15:00:00.000Z',
};
function fixture(get: (eventId: string, orderId: string, signal: AbortSignal) => Promise<BuyerTicketOrder>) {
  const outputs: string[] = [];
  const flow = createDemoTicketFlow({client: {get}, eventId: order.eventId, orderId: id, locale: 'pl',
    onDownload: ticket => {outputs.push('download:' + ticket.total);},
    onPrint: ticket => {outputs.push('print:' + ticket.total);},
  });
  return {flow, outputs};
}

test('every view, download and print re-reads session-owned order and uses snapshot cents', async () => {
  let reads = 0;
  const {flow, outputs} = fixture(async (eventId, orderId, signal) => {
    reads++; assert.equal(eventId, order.eventId); assert.equal(orderId, id); assert.equal(signal.aborted, false);
    return order;
  });
  await flow.open();
  assert.ok(flow.getState().ticket);
  await flow.download();
  await flow.print();
  assert.equal(reads, 3);
  assert.equal(outputs.length, 2);
  assert.match(outputs[0], /65,01/);
  flow.dispose();
});

test('all non-paid server statuses prevent document and outputs', async () => {
  const statuses: CheckoutStatus[] = ['creating_checkout', 'checkout_unknown', 'pending_payment',
    'failed', 'cancelled', 'expired', 'review_required'];
  for (const status of statuses) {
    const {flow, outputs} = fixture(async () => ({...order, status}));
    await flow.open(); await flow.download(); await flow.print();
    assert.deepEqual(flow.getState(), {ticket: null, busy: false, error: true}, status);
    assert.deepEqual(outputs, []);
    flow.dispose();
  }
});

test('foreign/no-session and network error revoke previously displayed ticket', async () => {
  let denied = false;
  const {flow, outputs} = fixture(async () => {
    if (denied) throw new Error('not_found');
    return order;
  });
  await flow.open(); assert.ok(flow.getState().ticket);
  denied = true;
  await flow.download();
  assert.deepEqual(flow.getState(), {ticket: null, busy: false, error: true});
  assert.deepEqual(outputs, []);
  flow.dispose();
});

test('a response for another order or event cannot be exported', async () => {
  for (const replacement of [{...order, id: '10000000-0000-4000-8000-000000000002'},
    {...order, eventId: 'enea-demo-alt'}]) {
    const {flow, outputs} = fixture(async () => replacement);
    await flow.download(); assert.equal(flow.getState().ticket, null); assert.deepEqual(outputs, []);
    flow.dispose();
  }
});

test('close aborts pending read and ignores even a late paid response; reopening works', async () => {
  const pending = Promise.withResolvers<CheckoutOrder>();
  let signal: AbortSignal | null = null;
  let reads = 0;
  const {flow, outputs} = fixture(async (_e, _i, s) => {signal = s; return ++reads === 1 ? pending.promise : order;});
  const operation = flow.download();
  await flow.print(); // A second concurrent action cannot duplicate output.
  assert.equal(reads, 1);
  flow.close();
  assert.equal((signal as AbortSignal | null)?.aborted, true);
  pending.resolve(order); await operation;
  assert.deepEqual(flow.getState(), {ticket: null, busy: false, error: false});
  assert.deepEqual(outputs, []);
  await flow.open(); assert.ok(flow.getState().ticket);
  flow.dispose();
});

test('disposing an old event flow cannot publish or export a late paid response', async () => {
  const pending = Promise.withResolvers<CheckoutOrder>();
  const {flow, outputs} = fixture(async () => pending.promise);
  let publications = 0;
  flow.subscribe(() => publications++);
  const operation = flow.print();
  flow.dispose(); const before = publications;
  pending.resolve(order); await operation;
  assert.equal(publications, before); assert.deepEqual(outputs, []);
});

test('missing order does not call API; output errors clear document and allow retry', async () => {
  let called = false;
  const missing = createDemoTicketFlow({eventId: order.eventId, orderId: null, locale: 'en',
    client: {get: async () => {called = true; return order;}}, onDownload() {}, onPrint() {}});
  await missing.open(); assert.equal(called, false); assert.equal(missing.getState().error, true); missing.dispose();
  const flow = createDemoTicketFlow({eventId: order.eventId, orderId: id, locale: 'en',
    client: {get: async () => order}, onDownload() {throw new Error('Download blocked');}, onPrint() {}});
  await flow.download(); assert.equal(flow.getState().ticket, null); assert.equal(flow.getState().error, true);
  await flow.open(); assert.ok(flow.getState().ticket); assert.equal(flow.getState().error, false); flow.dispose();
});


test('ticket reader needs only the private-field-free paid snapshot', async () => {
  const minimal: BuyerTicketOrder = {id:order.id,eventId:order.eventId,status:order.status,
    currency:order.currency,subtotalMinor:order.subtotalMinor,items:order.items};
  let reads=0;
  const {flow,outputs}=fixture(async()=>{reads++;return minimal;});
  await flow.open();
  await flow.download();
  await flow.print();
  assert.equal(reads,3);
  assert.ok(flow.getState().ticket);
  assert.equal(outputs.length,2);
});
