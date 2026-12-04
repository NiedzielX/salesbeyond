import {eventCatalog, isSeatInEvent, type DemoEvent} from '../data/event.ts';
import {resolveSeat, type Seat} from '../data/stadium.ts';
import {isCartHoldId} from '../integrations/cartClient.ts';
import type {HoldItem, SeatHold} from '../integrations/seatHoldClient.ts';
import {basketLimit} from './basket.ts';
import {isLocale, type Locale} from './locale.ts';
import {accessibleAddition} from './seatAccessibility.ts';
import {formatDemoTicketSnapshot, type DemoTicket} from './ticketFulfillment.ts';
import {selectionPolicyIssue} from './ticketTypes.ts';

type LocalPurchaseItem = Readonly<{
  seatId: string;
  ticketTypeId: string;
  priceMinor: number;
  kind: Seat['kind'];
}>;

type SimulatedPurchaseItem = LocalPurchaseItem & Readonly<{ticketTypeLabel: string}>;

export type SimulatedPurchase = Readonly<{
  version: 1;
  mode: 'simulation';
  id: string;
  sourceHoldId: string | null;
  eventId: string;
  createdAt: string;
  currency: DemoEvent['currency'];
  subtotalMinor: number;
  items: readonly SimulatedPurchaseItem[];
}>;

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const safeId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const amount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const label = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= 80;

export const simulatedPurchaseStorageKey = (eventId: string) => `salesbeyond:simulated-purchase:v1:${eventId}`;
export const simulatedPurchaseHistoryStorageKey = (eventId: string) => `salesbeyond:simulated-purchase-history:v1:${eventId}`;

const purchaseHistoryLimit = 20;
const maximumStoredPurchaseLength = 150_000;

/** A stored receipt can outlive its hold and the pricebook that produced it. */
function decodePurchase(value: unknown, expectedEventId: string): SimulatedPurchase | null {
  const event = eventCatalog.find(candidate => candidate.id === expectedEventId);
  if (!event || !record(value) || Object.keys(value).length !== 9 || value.version !== 1 || value.mode !== 'simulation' ||
    !isCartHoldId(value.id) || value.sourceHoldId !== null && !isCartHoldId(value.sourceHoldId) ||
    value.eventId !== event.id || value.currency !== event.currency || !amount(value.subtotalMinor) ||
    typeof value.createdAt !== 'string' || !Array.isArray(value.items) ||
    value.items.length < 1 || value.items.length > basketLimit) return null;

  const createdAt = new Date(value.createdAt);
  if (!Number.isFinite(createdAt.getTime()) || createdAt.toISOString() !== value.createdAt) return null;

  const items: SimulatedPurchaseItem[] = [];
  const seen = new Set<string>();
  let subtotalMinor = 0;
  for (const item of value.items) {
    if (!record(item) || Object.keys(item).length !== 5 || !safeId(item.seatId) || seen.has(item.seatId) ||
      !safeId(item.ticketTypeId) || !label(item.ticketTypeLabel) || !amount(item.priceMinor) ||
      !isSeatInEvent(event.id, item.seatId)) return null;
    const seat = resolveSeat(item.seatId);
    if (!seat || seat.kind !== item.kind) return null;
    subtotalMinor += item.priceMinor;
    if (!Number.isSafeInteger(subtotalMinor)) return null;
    seen.add(item.seatId);
    items.push(Object.freeze({
      seatId: seat.id, ticketTypeId: item.ticketTypeId, ticketTypeLabel: item.ticketTypeLabel,
      priceMinor: item.priceMinor, kind: seat.kind,
    }));
  }
  if (subtotalMinor !== value.subtotalMinor) return null;

  return Object.freeze({
    version: 1, mode: 'simulation', id: value.id, sourceHoldId: value.sourceHoldId,
    eventId: event.id, createdAt: value.createdAt, currency: event.currency, subtotalMinor, items: Object.freeze(items),
  });
}

function createPurchase(
  event: DemoEvent, items: readonly Readonly<HoldItem>[], sourceHoldId: string | null,
  holdSubtotalMinor: number | null, now: number,
): SimulatedPurchase | null {
  if (event.status !== 'open' || !Array.isArray(items) || items.length < 1 || items.length > basketLimit ||
    selectionPolicyIssue(event, items.length)) return null;
  const createdAt = new Date(now);
  if (!Number.isFinite(createdAt.getTime())) return null;

  const snapshot = [];
  let subtotalMinor = 0;
  for (const item of items) {
    if (!item || !amount(item.priceMinor)) return null;
    const type = event.ticketTypes.find(candidate => candidate.id === item.ticketTypeId);
    if (!type) return null;
    subtotalMinor += item.priceMinor;
    snapshot.push({seatId: item.seatId, ticketTypeId: type.id, ticketTypeLabel: type.label,
      priceMinor: item.priceMinor, kind: item.kind === undefined ? 'seat' : item.kind});
  }
  if (holdSubtotalMinor !== null && holdSubtotalMinor !== subtotalMinor) return null;
  const receipt = decodePurchase({
    version: 1, mode: 'simulation', id: crypto.randomUUID(), sourceHoldId, eventId: event.id,
    createdAt: createdAt.toISOString(), currency: event.currency, subtotalMinor, items: snapshot,
  }, event.id);
  if (!receipt) return null;

  if (event.selectionPolicy.companionPolicy === 'requires_pair') {
    const selected = new Set(receipt.items.map(item => item.seatId));
    const unpaired = receipt.items.some(item => {
      if (item.kind !== 'companion_seat') return false;
      const seat = resolveSeat(item.seatId);
      if (!seat) return true;
      const pair = accessibleAddition(seat, resolveSeat, event.selectionPolicy.companionPolicy);
      return pair.length !== 2 || !pair.every(member => selected.has(member.id));
    });
    if (unpaired) return null;
  }
  return receipt;
}

export function createSimulatedPurchase(event: DemoEvent, hold: SeatHold, now = Date.now()): SimulatedPurchase | null {
  if (!hold || hold.status !== 'active' || hold.eventId !== event.id || hold.currency !== event.currency ||
    !isCartHoldId(hold.id) || !amount(hold.subtotalMinor) || typeof hold.expiresAt !== 'string') return null;
  const deadline = Date.parse(hold.expiresAt);
  if (!Number.isFinite(deadline) || deadline <= now) return null;
  return createPurchase(event, hold.items, hold.id, hold.subtotalMinor, now);
}

export function createLocalSimulatedPurchase(
  event: DemoEvent, items: readonly LocalPurchaseItem[], now = Date.now(),
): SimulatedPurchase | null {
  return createPurchase(event, items, null, null, now);
}

function displayTicketType(item: SimulatedPurchaseItem, locale: Locale): string {
  if (locale === 'en') {
    if (item.ticketTypeId === 'standard' && item.ticketTypeLabel === 'Normalny') return 'Standard';
    if (item.ticketTypeId === 'reduced' && item.ticketTypeLabel === 'Ulgowy') return 'Reduced';
    if (item.ticketTypeId === 'child' && item.ticketTypeLabel === 'Dziecko') return 'Child';
  }
  return item.ticketTypeLabel;
}

export function simulatedPurchaseTicket(receipt: SimulatedPurchase, locale: Locale): DemoTicket | null {
  if (!isLocale(locale)) return null;
  const snapshot = receipt && decodePurchase(receipt, receipt.eventId);
  if (!snapshot) return null;
  const items = snapshot.items.map(item => ({
    seat: resolveSeat(item.seatId)!, ticketTypeLabel: displayTicketType(item, locale), priceMinor: item.priceMinor,
  }));
  return formatDemoTicketSnapshot(snapshot.eventId, locale, snapshot.currency, snapshot.subtotalMinor, items);
}

export function readSimulatedPurchase(
  storage: Pick<Storage, 'getItem'> | undefined, eventId: string,
): SimulatedPurchase | null {
  return readSimulatedPurchases(storage, eventId)[0] ?? null;
}

function uniquePurchases(purchases: readonly SimulatedPurchase[]): readonly SimulatedPurchase[] {
  const ids = new Set<string>();
  const holds = new Set<string>();
  const unique: SimulatedPurchase[] = [];
  for (const purchase of purchases) {
    if (ids.has(purchase.id) || purchase.sourceHoldId !== null && holds.has(purchase.sourceHoldId)) continue;
    ids.add(purchase.id);
    if (purchase.sourceHoldId !== null) holds.add(purchase.sourceHoldId);
    unique.push(purchase);
  }
  unique.sort((a,b)=>a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0);
  return Object.freeze(unique.slice(0,purchaseHistoryLimit));
}

function decodeHistory(raw: string, eventId: string): readonly SimulatedPurchase[] | null {
  if (raw.length > maximumStoredPurchaseLength) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!record(value) || Object.keys(value).length !== 2 || value.version !== 1 || !Array.isArray(value.purchases) ||
      value.purchases.length > purchaseHistoryLimit) return null;
    const purchases: SimulatedPurchase[] = [];
    for (const candidate of value.purchases) {
      const purchase = decodePurchase(candidate, eventId);
      if (purchase) purchases.push(purchase);
    }
    return uniquePurchases(purchases);
  } catch {
    return null;
  }
}

function readLegacyPurchase(storage: Pick<Storage, 'getItem'> | undefined, eventId: string): SimulatedPurchase | null {
  try {
    const raw = storage?.getItem(simulatedPurchaseStorageKey(eventId));
    return raw && raw.length <= maximumStoredPurchaseLength ? decodePurchase(JSON.parse(raw), eventId) : null;
  } catch {
    return null;
  }
}

export function readSimulatedPurchases(
  storage: Pick<Storage, 'getItem'> | undefined, eventId: string,
): readonly SimulatedPurchase[] {
  try {
    const raw = storage?.getItem(simulatedPurchaseHistoryStorageKey(eventId));
    if (raw !== null && raw !== undefined) {
      const history = decodeHistory(raw, eventId);
      if (history) return history;
    }
  } catch {
    // Fall back to the legacy key if the history entry is unavailable.
  }
  const legacy = readLegacyPurchase(storage, eventId);
  return Object.freeze(legacy ? [legacy] : []);
}

export function mergeSimulatedPurchases(
  existing: readonly SimulatedPurchase[], receipt: SimulatedPurchase,
): readonly SimulatedPurchase[] {
  const eventId = receipt?.eventId;
  const newPurchase = eventId && decodePurchase(receipt, eventId);
  if (!newPurchase) return uniquePurchases(existing.map(purchase => purchase && decodePurchase(purchase, purchase.eventId))
    .filter((purchase): purchase is SimulatedPurchase => purchase !== null));
  const canonical: SimulatedPurchase[] = [];
  const matching = existing.find(purchase => purchase.id === newPurchase.id ||
    newPurchase.sourceHoldId !== null && purchase.sourceHoldId === newPurchase.sourceHoldId);
  if (matching) canonical.push(...existing);
  else canonical.push(newPurchase, ...existing);
  return uniquePurchases(canonical.map(purchase => decodePurchase(purchase, eventId)).filter(
    (purchase): purchase is SimulatedPurchase => purchase !== null,
  ));
}

export function saveSimulatedPurchase(
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, receipt: SimulatedPurchase,
  inMemoryHistory: readonly SimulatedPurchase[] = [],
): boolean {
  try {
    const snapshot = receipt && decodePurchase(receipt, receipt.eventId);
    if (!storage || !snapshot) return false;
    const key = simulatedPurchaseHistoryStorageKey(snapshot.eventId);
    let purchases = readSimulatedPurchases(storage, snapshot.eventId);
    for (const purchase of [...inMemoryHistory].reverse()) {
      if(purchase.eventId!==snapshot.eventId)continue;
      purchases = mergeSimulatedPurchases(purchases, purchase);
    }
    purchases = mergeSimulatedPurchases(purchases, snapshot);
    const raw = JSON.stringify({version: 1, purchases});
    storage.setItem(key, raw);
    const verifiedRaw = storage.getItem(key);
    if (!verifiedRaw || verifiedRaw.length > maximumStoredPurchaseLength) return false;
    const verified = decodeHistory(verifiedRaw, snapshot.eventId);
    return verified !== null && JSON.stringify({version: 1, purchases: verified}) === raw;
  } catch {
    return false;
  }
}
