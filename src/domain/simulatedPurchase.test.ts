import assert from 'node:assert/strict';
import test from 'node:test';
import {eventCatalog, type DemoEvent} from '../data/event.ts';
import type {SeatHold} from '../integrations/seatHoldClient.ts';
import {
  createLocalSimulatedPurchase, createSimulatedPurchase, readSimulatedPurchase,
  readSimulatedPurchases, mergeSimulatedPurchases, saveSimulatedPurchase, simulatedPurchaseStorageKey,
  simulatedPurchaseHistoryStorageKey, simulatedPurchaseTicket, type SimulatedPurchase,
} from './simulatedPurchase.ts';
import {ticketToSvg} from './ticketFulfillment.ts';

const now = Date.parse('2026-12-02T12:00:00.000Z');
const event = eventCatalog[0];
const customType = {id: 'member_2026', label: 'Klub & <Gość>', adjustmentMinor: 123};
const customEvent: DemoEvent = {...event, ticketTypes: [...event.ticketTypes, customType]};

function hold(overrides: Partial<SeatHold> = {}): SeatHold {
  return {
    id: '36a073be-e2d9-4544-a8f7-d31ec34b8752', eventId: event.id, status: 'active',
    expiresAt: new Date(now + 1000).toISOString(), currency: event.currency, version: 1,
    subtotalMinor: 4321, items: [{seatId: '101-1-1', ticketTypeId: customType.id, priceMinor: 4321}],
    ...overrides,
  };
}

function storedReceipts() {
  const values = new Map<string, string>();
  return {getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => {values.set(key, value);}};
}

test('capture trusted live ticket labels and hold prices in an immutable snapshot', () => {
  const source = hold();
  const receipt = createSimulatedPurchase(customEvent, source, now);
  assert.ok(receipt);
  assert.equal(receipt.mode, 'simulation');
  assert.equal(receipt.version, 1);
  assert.equal(receipt.sourceHoldId, source.id);
  assert.equal(receipt.createdAt, new Date(now).toISOString());
  assert.equal(receipt.subtotalMinor, 4321);
  assert.deepEqual(receipt.items, [{
    seatId: '101-1-1', ticketTypeId: customType.id, ticketTypeLabel: customType.label,
    priceMinor: 4321, kind: 'seat',
  }]);
  assert.ok(Object.isFrozen(receipt) && Object.isFrozen(receipt.items) && Object.isFrozen(receipt.items[0]));
  source.status = 'released';
  source.items[0].priceMinor = 1;
  source.items.length = 0;
  assert.equal(receipt.items[0].priceMinor, 4321);

  const ticket = simulatedPurchaseTicket(receipt, 'en');
  assert.ok(ticket);
  assert.equal(ticket.items[0].ticketType, customType.label);
  assert.equal(ticket.items[0].place, 'Section 101 · Row 1 · Seat 1');
  const svg = ticketToSvg(ticket);
  assert.match(svg, /Klub &amp; &lt;Gość&gt;/);
  assert.match(svg, /DEMO — NOT VALID FOR ADMISSION/);
  assert.doesNotMatch(svg, new RegExp(`${receipt.id}|${receipt.sourceHoldId}`));
});

test('reject invalid, unrelated, inactive, or expired holds at creation', () => {
  for (const invalid of [
    hold({eventId: 'enea-demo-alt'}), hold({status: 'released'}), hold({status: 'expired'}),
    hold({expiresAt: new Date(now).toISOString()}), hold({expiresAt: 'bad-date'}), hold({currency: 'USD'}),
    hold({id: 'bad-id'}),
  ]) {
    assert.equal(createSimulatedPurchase(customEvent, invalid, now), null);
  }
  assert.equal(createSimulatedPurchase(customEvent, hold(), Number.NaN), null);
  assert.equal(createSimulatedPurchase({...customEvent, id: 'unknown'}, hold({eventId: 'unknown'}), now), null);
  assert.equal(createSimulatedPurchase({...customEvent, status: 'closed'}, hold(), now), null);
});

test('reject duplicate or unknown seats, mismatched kinds, unknown ticket types and invalid sums', () => {
  const original = hold().items[0];
  for (const invalid of [
    hold({items: [original, original], subtotalMinor: 8642}),
    hold({items: [{...original, seatId: 'unknown-seat'}]}),
    hold({items: [{...original, kind: 'companion_seat'}]}),
    hold({items: [{...original, seatId: 'I-3-23-35'}]}),
    hold({items: [{...original, ticketTypeId: 'unknown-type'}]}),
    hold({items: [{...original, ticketTypeId: undefined}]}),
    hold({items: [{...original, priceMinor: -1}], subtotalMinor: -1}),
    hold({items: [{...original, priceMinor: 4320}]}),
    hold({items: [{...original, priceMinor: Number.MAX_SAFE_INTEGER}, {...original, seatId: '101-1-2'}], subtotalMinor: Number.MAX_SAFE_INTEGER}),
  ]) {
    assert.equal(createSimulatedPurchase(customEvent, invalid, now), null);
  }
});

test('local purchases use current count and companion policy without creating a hold identifier', () => {
  const bay = {seatId: 'I-3-23-35', ticketTypeId: 'reduced', priceMinor: 3000, kind: 'wheelchair_bay'} as const;
  const companion = {seatId: 'I-3-23-36', ticketTypeId: 'standard', priceMinor: 1500, kind: 'companion_seat'} as const;
  const other = {seatId: '101-1-1', ticketTypeId: 'standard', priceMinor: 4300, kind: 'seat'} as const;
  assert.equal(createLocalSimulatedPurchase(event, [], now), null);
  assert.equal(createLocalSimulatedPurchase(event, [companion, other], now), null);
  const pairMinimumEvent={...eventCatalog[1],selectionPolicy:{...eventCatalog[1].selectionPolicy,minSeats:2}};
  assert.equal(createLocalSimulatedPurchase(pairMinimumEvent, [bay], now), null);
  assert.equal(createLocalSimulatedPurchase({...event, selectionPolicy: {...event.selectionPolicy, maxSeats: 1}}, [bay, companion], now), null);
  const receipt = createLocalSimulatedPurchase(event, [bay, companion], now);
  assert.ok(receipt);
  assert.equal(receipt.sourceHoldId, null);
  assert.equal(receipt.subtotalMinor, 4500);
  const ticket = simulatedPurchaseTicket(receipt, 'pl');
  assert.ok(ticket);
  assert.match(ticket.items[0].ticketType, /Ulgowy · Miejsce dla osoby na wózku/);
  assert.match(ticket.items[1].ticketType, /Normalny · Miejsce dla osoby towarzyszącej/);
  assert.equal(simulatedPurchaseTicket(receipt, 'en')?.items[0].ticketType, 'Reduced · Wheelchair space');
  assert.equal(simulatedPurchaseTicket(receipt, 'en')?.items[1].ticketType, 'Standard · Companion seat');
  assert.equal(receipt.items[1].ticketTypeLabel, 'Normalny');
  const renamedStandard = {...event, ticketTypes: [{id: 'standard', label: 'Klubowy', adjustmentMinor: 0}]};
  const custom = createLocalSimulatedPurchase(renamedStandard, [other], now);
  assert.ok(custom);
  assert.equal(simulatedPurchaseTicket(custom, 'en')?.items[0].ticketType, 'Klubowy');
  assert.ok(createLocalSimulatedPurchase(eventCatalog[1], [companion, other], now));
});

test('restore historical prices, types and policy from event-scoped storage', () => {
  const storage = storedReceipts();
  const laterPolicy = {...customEvent, selectionPolicy: {...event.selectionPolicy, companionPolicy: 'optional'}} as const;
  const source = hold({items: [{seatId: 'I-3-23-36', ticketTypeId: customType.id, kind: 'companion_seat', priceMinor: 4321}]});
  const receipt = createSimulatedPurchase(laterPolicy, source, now);
  assert.ok(receipt);
  assert.equal(createSimulatedPurchase(customEvent, source, now), null);
  assert.equal(saveSimulatedPurchase(storage, receipt), true);
  const restored = readSimulatedPurchase(storage, event.id);
  assert.deepEqual(restored, receipt);
  assert.ok(restored && Object.isFrozen(restored) && Object.isFrozen(restored.items[0]));
  assert.equal(simulatedPurchaseTicket(restored, 'pl')?.items[0].ticketType, 'Klub & <Gość> · Miejsce dla osoby towarzyszącej');
  const recent = createSimulatedPurchase(customEvent, hold({id: '36a073be-e2d9-4544-a8f7-d31ec34b8753'}), now + 1);
  assert.ok(recent);
  assert.equal(saveSimulatedPurchase(storage, recent), true);
  assert.deepEqual(readSimulatedPurchase(storage, event.id), recent);
  assert.deepEqual(readSimulatedPurchases(storage, event.id), [recent, receipt]);
  assert.equal(readSimulatedPurchase(storage, 'enea-demo-alt'), null);
  storage.setItem(simulatedPurchaseStorageKey('enea-demo-alt'), JSON.stringify(receipt));
  assert.equal(readSimulatedPurchase(storage, 'enea-demo-alt'), null);
});

test('migrates a legacy v1 receipt on save and keeps the legacy key intact', () => {
  const storage = storedReceipts();
  const older = createSimulatedPurchase(customEvent, hold(), now);
  const newer = createSimulatedPurchase(customEvent, hold({id: '36a073be-e2d9-4544-a8f7-d31ec34b8753'}), now + 1);
  assert.ok(older && newer);
  const legacyKey = simulatedPurchaseStorageKey(event.id);
  storage.setItem(legacyKey, JSON.stringify(older));
  assert.deepEqual(readSimulatedPurchases(storage, event.id), [older]);
  assert.equal(saveSimulatedPurchase(storage, newer), true);
  assert.equal(storage.getItem(legacyKey), JSON.stringify(older));
  assert.deepEqual(readSimulatedPurchases(storage, event.id), [newer, older]);
  const envelope = JSON.parse(storage.getItem(simulatedPurchaseHistoryStorageKey(event.id))!);
  assert.equal(envelope.version, 1);
  assert.deepEqual(envelope.purchases, [newer, older]);
});

test('bounds history to twenty newest records while retaining list-first compatibility', () => {
  const storage = storedReceipts();
  const purchases = Array.from({length: 21}, (_, index) => {
    const receipt = createLocalSimulatedPurchase(event, [{seatId: '101-1-1', ticketTypeId: 'standard', priceMinor: 4000}], now + index);
    assert.ok(receipt);
    return {...receipt, id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`} as SimulatedPurchase;
  });
  for (const purchase of purchases) assert.equal(saveSimulatedPurchase(storage, purchase), true);
  const history = readSimulatedPurchases(storage, event.id);
  assert.equal(history.length, 20);
  assert.equal(history[0].id, '00000000-0000-4000-8000-000000000020');
  assert.equal(history[19].id, '00000000-0000-4000-8000-000000000001');
  assert.equal(readSimulatedPurchase(storage, event.id)?.id, history[0].id);
  assert.ok(Object.isFrozen(history) && Object.isFrozen(history[0].items));
});

test('deduplicates IDs and non-null source holds while preserving independent local purchases', () => {
  const heldA = createSimulatedPurchase(customEvent, hold(), now);
  const heldConflict = createSimulatedPurchase(customEvent, hold({items: [{seatId: '101-1-2', ticketTypeId: customType.id, priceMinor: 5000}], subtotalMinor: 5000}), now + 1);
  const localA = createLocalSimulatedPurchase(event, [{seatId: '101-1-1', ticketTypeId: 'standard', priceMinor: 4000}], now);
  const localB = createLocalSimulatedPurchase(event, [{seatId: '101-1-2', ticketTypeId: 'standard', priceMinor: 4000}], now + 1);
  assert.ok(heldA && heldConflict && localA && localB);
  const sameId = {...localB, id: localA.id} as SimulatedPurchase;
  assert.deepEqual(mergeSimulatedPurchases([heldA], heldConflict), [heldA]);
  assert.deepEqual(mergeSimulatedPurchases([localA], sameId), [localA]);
  assert.deepEqual(mergeSimulatedPurchases([localA], localB), [localB, localA]);
  assert.deepEqual(mergeSimulatedPurchases([localA, localB], heldA), [localB, heldA, localA]);
});

test('history filters corrupt entries, falls back from invalid envelopes and isolates events', () => {
  const storage = storedReceipts();
  const receipt = createSimulatedPurchase(customEvent, hold(), now);
  assert.ok(receipt);
  const historyKey = simulatedPurchaseHistoryStorageKey(event.id);
  const legacyKey = simulatedPurchaseStorageKey(event.id);
  storage.setItem(legacyKey, JSON.stringify(receipt));
  storage.setItem(historyKey, JSON.stringify({version: 1, purchases: [receipt, {...receipt, subtotalMinor: 99}, null]}));
  assert.deepEqual(readSimulatedPurchases(storage, event.id), [receipt]);
  storage.setItem(historyKey, JSON.stringify({version: 2, purchases: []}));
  assert.deepEqual(readSimulatedPurchases(storage, event.id), [receipt]);
  storage.setItem(historyKey, JSON.stringify({version: 1, purchases: []}));
  assert.deepEqual(readSimulatedPurchases(storage, event.id), []);
  assert.deepEqual(readSimulatedPurchases(storage, 'enea-demo-alt'), []);
});

test('caps input length and handles read, write, and verification failures', () => {
  const receipt = createSimulatedPurchase(customEvent, hold(), now);
  assert.ok(receipt);
  const storage = storedReceipts();
  storage.setItem(simulatedPurchaseHistoryStorageKey(event.id), ' '.repeat(150_001));
  assert.deepEqual(readSimulatedPurchases(storage, event.id), []);
  storage.setItem(simulatedPurchaseStorageKey(event.id), ' '.repeat(150_001));
  assert.equal(readSimulatedPurchase(storage, event.id), null);
  assert.equal(saveSimulatedPurchase({getItem: () => null, setItem: () => {}}, receipt), false);
  const mismatch = {getItem: () => null, setItem: () => {}};
  assert.equal(saveSimulatedPurchase(mismatch, receipt), false);
  const wrongReadback = {getItem: (key: string) => key === simulatedPurchaseHistoryStorageKey(event.id) ? '{"version":1,"purchases":[]}' : null, setItem: () => {}};
  assert.equal(saveSimulatedPurchase(wrongReadback, receipt), false);
  const throwingWrite = {getItem: () => null, setItem: () => {throw new Error('quota exceeded');}};
  assert.equal(saveSimulatedPurchase(throwingWrite, receipt), false);
});

test('persists prior in-memory purchases on the next successful save', () => {
  const first = createLocalSimulatedPurchase(event, [{seatId: '101-1-1', ticketTypeId: 'standard', priceMinor: 4000}], now);
  const second = createLocalSimulatedPurchase(event, [{seatId: '101-1-2', ticketTypeId: 'standard', priceMinor: 4100}], now + 1);
  const third = createLocalSimulatedPurchase(event, [{seatId: '101-1-3', ticketTypeId: 'standard', priceMinor: 4200}], now + 2);
  assert.ok(first && second && third);
  const memory = [second, first];
  let canWrite = false;
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {if (!canWrite) throw new Error('quota exceeded'); data.set(key, value);},
  };
  assert.equal(saveSimulatedPurchase(storage, second, memory), false);
  canWrite = true;
  assert.equal(saveSimulatedPurchase(storage, third, memory), true);
  assert.deepEqual(readSimulatedPurchases(storage, event.id).map(purchase => purchase.id), [third.id, second.id, first.id]);
});

test('malformed storage returns no receipt, and unavailable storage reports failure', () => {
  const storage = storedReceipts();
  const receipt = createSimulatedPurchase(customEvent, hold(), now);
  assert.ok(receipt);
  const item = receipt.items[0];
  for (const invalid of [
    '[', 'null', '{}',
    ...[
      {...receipt, version: 2}, {...receipt, mode: 'paid'}, {...receipt, status: 'paid'},
      {...receipt, createdAt: '2026-12-02'}, {...receipt, createdAt: '2026-02-31T12:00:00.000Z'},
      {...receipt, id: 'wrong'}, {...receipt, sourceHoldId: 'wrong'}, {...receipt, currency: 'USD'},
      {...receipt, items: []}, {...receipt, items: [item, item], subtotalMinor: 8642},
      {...receipt, items: [{...item, seatId: 'unknown-seat'}]},
      {...receipt, items: [{...item, kind: 'wheelchair_bay'}]},
      {...receipt, items: [{...item, ticketTypeLabel: 2}]},
      {...receipt, items: [{...item, ticketTypeLabel: 'x'.repeat(81)}]},
      {...receipt, items: [{...item, priceMinor: 2.5}]}, {...receipt, subtotalMinor: 4356},
      {...receipt, items: [{...item, priceMinor: Number.MAX_SAFE_INTEGER}, {...item, seatId: '101-1-2'}], subtotalMinor: Number.MAX_SAFE_INTEGER},
    ].map(value => JSON.stringify(value)),
  ]) {
    storage.setItem(simulatedPurchaseStorageKey(event.id), invalid);
    assert.equal(readSimulatedPurchase(storage, event.id), null, invalid);
  }
  const unavailable = {
    getItem: () => {throw new Error('inaccessible');},
    setItem: () => {throw new Error('quota exceeded');},
  };
  assert.equal(readSimulatedPurchase(unavailable, event.id), null);
  assert.equal(saveSimulatedPurchase(unavailable, receipt), false);
  assert.equal(saveSimulatedPurchase(undefined, receipt), false);
  assert.equal(saveSimulatedPurchase({getItem: () => null, setItem: () => {}}, receipt), false);
  assert.equal(simulatedPurchaseTicket({...receipt, mode: 'paid'} as unknown as SimulatedPurchase, 'en'), null);
});

test('merging older unsaved memory preserves chronological history and ignores other events', () => {
  const storage = storedReceipts();
  const make = (at: number) => createLocalSimulatedPurchase(event, [{seatId:'101-1-1',ticketTypeId:'standard',priceMinor:4000,kind:'seat'}], at)!;
  const older=make(now), persisted=make(now+100), newest=make(now+200);
  assert.equal(saveSimulatedPurchase(storage,persisted),true);
  assert.equal(saveSimulatedPurchase(storage,newest,[older]),true);
  assert.deepEqual(readSimulatedPurchases(storage,event.id).map(x=>x.id),[newest.id,persisted.id,older.id]);
  const foreign=createLocalSimulatedPurchase(eventCatalog[1],[{seatId:'101-1-2',ticketTypeId:'standard',priceMinor:4000,kind:'seat'},{seatId:'101-1-3',ticketTypeId:'standard',priceMinor:4000,kind:'seat'}],now+250)!;
  const latest=make(now+300);
  assert.equal(saveSimulatedPurchase(storage,latest,[foreign]),true);
  assert.deepEqual(readSimulatedPurchases(storage,event.id).map(x=>x.id),[latest.id,newest.id,persisted.id,older.id]);
});
