import test from 'node:test';
import assert from 'node:assert/strict';
import {createBuyerOrdersFlow} from './buyerOrdersFlow.ts';

const row = (id: string, eventId = 'enea-demo') => ({id, eventId, status: 'paid' as const, createdAt: '2026-12-01T10:20:30.123456Z', currency: 'PLN', subtotalMinor: 1200, itemCount: 1});
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {resolve = done;});
  return {promise, resolve};
};

test('refresh and event changes reject old list responses', async () => {
  const old = deferred<{orders: ReturnType<typeof row>[]; nextCursor: string | null}>();
  const calls: {eventId: string; signal: AbortSignal}[] = [];
  const flow = createBuyerOrdersFlow({list(eventId, _cursor, signal) {calls.push({eventId, signal}); return old.promise;}}, 'enea-demo');
  flow.refresh();
  assert.equal(calls[0].eventId, 'enea-demo');
  flow.setEvent('enea-demo-alt');
  assert.equal(calls[0].signal.aborted, true);
  await Promise.resolve();
  old.resolve({orders: [row('old')], nextCursor: null});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(flow.getState().eventId, 'enea-demo-alt');
  assert.deepEqual(flow.getState().orders, []);
  assert.equal(flow.getState().loading, false);
  flow.dispose();
});

test('refresh replaces pages; load more appends without duplicates or mutations', async () => {
  const responses = [
    {orders: [row('one')], nextCursor: 'next'},
    {orders: [row('two')], nextCursor: null},
  ];
  let index = 0;
  const flow = createBuyerOrdersFlow({async list() {return responses[index++];}}, 'enea-demo');
  flow.refresh();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(flow.getState().orders.map(order => order.id), ['one']);
  flow.loadMore();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(flow.getState().orders.map(order => order.id), ['one', 'two']);
  assert.equal(flow.getState().nextCursor, null);
  flow.dispose();
});

test('failed reads expose retryable error without discarding the last page', async () => {
  let fail = false;
  const flow = createBuyerOrdersFlow({async list() {if (fail) throw new Error('offline'); return {orders: [row('one')], nextCursor: 'cursor'};}}, 'enea-demo');
  flow.refresh();
  await new Promise(resolve => setImmediate(resolve));
  fail = true;
  flow.refresh();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(flow.getState().error, true);
  assert.deepEqual(flow.getState().orders.map(order => order.id), ['one']);
  flow.dispose();
});
