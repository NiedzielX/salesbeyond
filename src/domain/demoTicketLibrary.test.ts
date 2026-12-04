import assert from 'node:assert/strict';
import test from 'node:test';
import {eventCatalog} from '../data/event.ts';
import {createLocalSimulatedPurchase, simulatedPurchaseHistoryStorageKey} from './simulatedPurchase.ts';
import {readDemoTicketLibrary} from './demoTicketLibrary.ts';
import type {Seat} from '../data/stadium.ts';

const seat = {id: '101-1-1', kind: 'seat'} as Seat;
const purchase = (eventIndex: number, createdAt: string) => createLocalSimulatedPurchase(
  eventCatalog[eventIndex], [{seatId: seat.id, ticketTypeId: eventCatalog[eventIndex].defaultTicketTypeId, priceMinor: 1234, kind: seat.kind}], Date.parse(createdAt),
);

test('combines other validated event receipts newest first with event-scoped keys', () => {
  const [active, other] = eventCatalog;
  const activeReceipt = purchase(0, '2026-12-03T10:00:00.000Z')!;
  const otherReceipt = purchase(1, '2026-12-03T11:00:00.000Z')!;
  const oldOther = purchase(1, '2026-12-02T10:00:00.000Z')!;
  const values = new Map([[simulatedPurchaseHistoryStorageKey(other.id), JSON.stringify({version: 1, purchases: [otherReceipt, oldOther]})]]);
  const reads: string[] = [];
  const result = readDemoTicketLibrary({getItem: key => {reads.push(key); return values.get(key) ?? null;}}, eventCatalog, active.id, [activeReceipt]);
  assert.deepEqual(result.map(item => [item.eventTitle, item.receipt.id]), [
    [other.title, otherReceipt.id], [active.title, activeReceipt.id], [other.title, oldOther.id],
  ]);
  assert.equal(new Set(result.map(item => item.key)).size, result.length);
  assert.ok(!reads.includes(simulatedPurchaseHistoryStorageKey(active.id)), 'active event history comes from live memory');
});

test('malformed other-event history fails closed', () => {
  const active = eventCatalog[0];
  const other = eventCatalog[1];
  const values = new Map([[simulatedPurchaseHistoryStorageKey(other.id), JSON.stringify({version: 1, purchases: [{eventId: active.id}]})]]);
  assert.deepEqual(readDemoTicketLibrary({getItem: key => values.get(key) ?? null}, eventCatalog, active.id, []), []);
});
