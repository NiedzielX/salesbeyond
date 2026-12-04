import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cartHoldStorageKey, cartIsLocked, createCartReservation, readCartAttempt} from './cartReservation.ts';
import {type CartRequest, type createCartClient} from '../integrations/cartClient.ts';
import {SeatHoldClientError, type SeatHold} from '../integrations/seatHoldClient.ts';

const eventId = 'enea-demo-alt';
const instant = Date.parse('2026-11-30T16:00:00Z');
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const selection = (seatId: string, ticketTypeId = 'standard') => ({seatId, ticketTypeId});
const reject = (code: string, status = 409) => new SeatHoldClientError(code, status);
const a = selection('A');
const b = selection('B');
const reduced = selection('A', 'reduced');

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

function fixture() {
  let now = instant;
  let owned: SeatHold | null = null;
  let keys = 0, holds = 0, reads = 0;
  const mutations: CartRequest[] = [];
  const holdStorage = storage(), attemptStorage = storage();
  const client: ReturnType<typeof createCartClient> = {
    status: async () => true,
    catalogVersion: async () => 4,
    ensureSession: async () => {},
    current: async () => { reads++; return owned; },
    get: async () => { throw reject('not_found', 404); },
    sync: async input => {
      mutations.push(input);
      if (input.expectedHoldId !== (owned?.id ?? null)) throw reject('cart_conflict');
      return commit(input);
    },
  };
  function commit(input: CartRequest) {
    const items = input.items.map(item => ({...item, priceMinor: item.ticketTypeId === 'reduced' ? 3500 : 5000}));
    owned = items.length ? {
      id: id(++holds), eventId, status: 'active', expiresAt: owned?.expiresAt ?? new Date(now + 600_000).toISOString(),
      version: input.expectedCatalogVersion, currency: 'PLN', subtotalMinor: items.reduce((sum, item) => sum + item.priceMinor, 0), items,
    } : null;
    return owned;
  }
  function controller(extra: Partial<Parameters<typeof createCartReservation>[0]> = {}) {
    return createCartReservation({
      client, eventId, hasSeat: seatId => ['A', 'B'].includes(seatId),
      holdStorage, attemptStorage, key: () => id(++keys), now: () => now, ...extra,
    });
  }
  return {client, controller, commit, mutations, holdStorage, attemptStorage, reads: () => reads, advance: (delta: number) => { now += delta; }};
}

test('first add waits for server acknowledgment; edits and clear use one full snapshot', async () => {
  const f = fixture();
  const cart = f.controller();
  await cart.restore();
  assert.equal(cartIsLocked(cart.getState()), false);
  const originalSync = f.client.sync;
  let acknowledge!: () => void;
  const gate = new Promise<void>(resolve => { acknowledge = resolve; });
  f.client.sync = async (input) => { await gate; return originalSync(input); };
  const adding = cart.edit('add', [a], false);
  assert.equal(cart.getState().operation, 'add');
  assert.equal(cart.getState().hold, null);
  assert.equal(await cart.edit('add', [b], false), false);
  acknowledge();
  assert.equal(await adding, true);
  const first = cart.getState().hold!;
  assert.equal(first.items.length, 1);
  assert.equal(f.holdStorage.getItem(cartHoldStorageKey(eventId)), first.id);
  assert.equal(cartIsLocked(cart.getState()), false);

  f.advance(60_000);
  assert.equal(await cart.edit('add', [a, b], true), true);
  const second = cart.getState().hold!;
  assert.notEqual(second.id, first.id);
  assert.equal(second.expiresAt, first.expiresAt);
  assert.equal(f.mutations[1].expectedHoldId, first.id);
  assert.deepEqual(f.mutations[1].items, [a, b]);

  assert.equal(await cart.edit('ticket', [reduced, b], true), true);
  assert.equal(cart.getState().hold?.subtotalMinor, 8500);
  assert.equal(cart.getState().hold?.items[0].ticketTypeId, 'reduced');
  assert.equal(await cart.edit('remove', [reduced], true), true);
  assert.deepEqual(cart.getState().hold?.items.map(item => item.seatId), ['A']);
  assert.equal(await cart.edit('clear', [], true), true);
  assert.equal(cart.getState().hold, null);
  assert.equal(f.mutations.length, 5);
  assert.equal(f.holdStorage.getItem(cartHoldStorageKey(eventId)), null);
});

test('another session claiming a seat keeps the prior hold; stale same-session edits recover current', async () => {
  const f = fixture();
  const cart = f.controller();
  await cart.restore();
  await cart.edit('add', [a], false);
  const first = cart.getState().hold;
  const sync = f.client.sync;
  f.client.sync = async () => { throw reject('held'); };
  assert.equal(await cart.edit('add', [a, b], false), false);
  assert.equal(cart.getState().hold, first);
  assert.equal(cart.getState().error, 'held');
  f.client.sync = sync;
  const concurrent = f.commit({...f.mutations[0], items: [reduced]});
  assert.equal(await cart.edit('add', [a, b], false), false);
  assert.deepEqual(cart.getState().hold, concurrent);
  assert.equal(cart.getState().error, 'cart_conflict');
  assert.equal(cartIsLocked(cart.getState()), false);
});

test('timeout with older current snapshot stays fenced across reload until exact replay', async () => {
  const f = fixture();
  let cart = f.controller();
  await cart.restore();
  await cart.edit('add', [a], false);
  const first = cart.getState().hold;
  const sync = f.client.sync;
  let uncertain!: CartRequest;
  f.client.sync = async input => { uncertain = input; throw reject('network_error'); };
  const desired = [a, b];
  assert.equal(await cart.edit('add', desired, true), false);
  assert.equal(cart.getState().hold, first);
  assert.equal(cart.getState().recovery, 'mutation');
  assert.equal(f.reads(), 2);
  assert.equal(await cart.edit('clear', [], false), false);
  desired.pop();
  assert.deepEqual(readCartAttempt(f.attemptStorage, eventId)?.input, uncertain);
  cart.dispose();

  cart = f.controller();
  await cart.restore();
  assert.equal(cart.getState().hold?.id, first?.id);
  assert.equal(cartIsLocked(cart.getState()), true);
  f.client.sync = sync;
  await cart.retry();
  assert.deepEqual(f.mutations.at(-1), uncertain);
  assert.equal(cart.getState().hold?.items.length, 2);
  assert.equal(cart.getState().recovery, null);
  assert.equal(readCartAttempt(f.attemptStorage, eventId), null);
});

test('timeout after commit and a lost clear acknowledgment both replay the same key', async () => {
  const f = fixture();
  const cart = f.controller();
  await cart.restore();
  for (const [action, items] of [['add', [a]], ['clear', []]] as const) {
    let calls = 0;
    let snapshot: SeatHold | null;
    let original: CartRequest;
    f.client.sync = async input => {
      if (++calls === 1) {
        original = input;
        snapshot = f.commit(input);
        throw reject('network_error');
      }
      assert.equal(input, original);
      return snapshot;
    };
    assert.equal(await cart.edit(action, items, false), false);
    assert.deepEqual(cart.getState().hold?.items.map(({seatId, ticketTypeId}) => ({seatId, ticketTypeId})) ?? [], items);
    assert.equal(cartIsLocked(cart.getState()), true);
    await cart.retry();
    assert.equal(calls, 2);
    assert.equal(cartIsLocked(cart.getState()), false);
  }
});

test('a failed strict current read cannot unlock an expected-hold conflict', async () => {
  const f = fixture();
  const cart = f.controller();
  await cart.restore();
  await cart.edit('add', [a], false);
  const first = cart.getState().hold;
  f.client.sync = async () => { throw reject('cart_conflict'); };
  f.client.current = async () => { throw reject('not_found', 404); };
  await cart.edit('add', [a, b], false);
  assert.equal(cart.getState().hold, first);
  assert.equal(cart.getState().recovery, 'read');
  assert.equal(cartIsLocked(cart.getState()), true);
  f.client.current = async () => null;
  await cart.retry();
  assert.equal(cart.getState().hold, null);
  assert.equal(cartIsLocked(cart.getState()), false);
});

test('missing or full session storage prevents POST and leaves the previous reservation intact', async () => {
  const f = fixture();
  let cart = f.controller();
  await cart.restore();
  await cart.edit('add', [a], false);
  const first = cart.getState().hold;
  cart.dispose();

  cart = f.controller({attemptStorage: undefined});
  await cart.restore();
  assert.equal(await cart.edit('add', [a, b], false), false);
  assert.equal(f.mutations.length, 1);
  assert.equal(cart.getState().hold, first);
  assert.equal(cart.getState().error, 'storage_unavailable');
  cart.dispose();

  let quotaExceeded = true;
  cart = f.controller({attemptStorage: {
    ...f.attemptStorage,
    setItem(key, value) {
      if (quotaExceeded) throw new DOMException('Storage is full', 'QuotaExceededError');
      f.attemptStorage.setItem(key, value);
    },
  }});
  await cart.restore();
  assert.equal(await cart.edit('clear', [], false), false);
  assert.equal(f.mutations.length, 1);
  assert.equal(cart.getState().hold, first);
  quotaExceeded = false;
  assert.equal(await cart.edit('clear', [], false), true);
  assert.equal(f.mutations.length, 2);
});

test('checkout fence requires order recovery and expiry never makes a write', async () => {
  const f = fixture();
  const cart = f.controller();
  await cart.restore();
  await cart.edit('add', [a], false);
  f.client.sync = async () => { throw reject('active_order_exists'); };
  assert.equal(await cart.edit('clear', [], false), false);
  assert.equal(cart.getState().orderBlocked, true);
  assert.equal(cartIsLocked(cart.getState()), true);
  await cart.retry();
  assert.equal(cart.getState().orderBlocked, true);
  await cart.orderResolved();
  assert.equal(cartIsLocked(cart.getState()), false);
  f.advance(600_001);
  cart.expire();
  assert.equal(cart.getState().hold, null);
  assert.equal(cart.getState().expired, true);
  assert.equal(f.mutations.length, 1);
});

test('unavailable service can browse but cannot create an unreserved cart', async () => {
  const f = fixture();
  f.client.status = async () => false;
  const cart = f.controller();
  await cart.restore();
  assert.equal(cart.getState().mode, 'unavailable');
  assert.equal(await cart.edit('add', [a], false), false);
  assert.equal(f.mutations.length, 0);
});
