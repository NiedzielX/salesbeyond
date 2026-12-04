import {clubPresentationIds, type ClubPresentationId} from '../data/clubPresentation.ts';
import {eventCatalog, seatsForEvent} from '../data/event.ts';

export type ClubWorkspaceDraft = Readonly<{
  version: 1;
  clubId: ClubPresentationId;
  eventId: string;
  title: string;
  dateLabel: string;
  salesState: 'open' | 'paused' | 'ended';
  ticketTypes: readonly Readonly<{id: string; label: string; adjustmentMinor: number}>[];
}>;

export interface ClubWorkspaceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const MAX_ADJUSTMENT_MINOR = 1_000_000;
const MAX_RAW_DRAFT_LENGTH = 20_000;
const clubIds = new Set<string>(clubPresentationIds);
const eventById = new Map(eventCatalog.map(event => [event.id, event]));
const minimumBasePriceMinorByEvent = new Map<string, number>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function boundedText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= maxLength;
}

function minimumBasePriceMinor(eventId: string): number | null {
  const cached = minimumBasePriceMinorByEvent.get(eventId);
  if (cached !== undefined) return cached;
  if (!eventById.has(eventId)) return null;
  const seats = seatsForEvent(eventId);
  if (!seats.length) return null;
  let minimum = Number.POSITIVE_INFINITY;
  for (const seat of seats) minimum = Math.min(minimum, Math.round(seat.price * 100));
  minimumBasePriceMinorByEvent.set(eventId, minimum);
  return minimum;
}

export function defaultClubWorkspaceDraft(clubId: string, eventId: string): ClubWorkspaceDraft | null {
  const event = eventById.get(eventId);
  if (!clubIds.has(clubId) || !event) return null;
  return freezeDraft({
    version: 1,
    clubId: clubId as ClubPresentationId,
    eventId,
    title: event.title,
    dateLabel: event.dateLabel,
    salesState: 'open',
    ticketTypes: event.ticketTypes.map(type => ({...type})),
  });
}

function freezeDraft(draft: ClubWorkspaceDraft): ClubWorkspaceDraft {
  const ticketTypes = Object.freeze(draft.ticketTypes.map(ticketType => Object.freeze({...ticketType})));
  return Object.freeze({...draft, ticketTypes});
}

export function validateClubWorkspaceDraft(
  value: unknown,
  expectedClubId: string,
  expectedEventId: string,
): ClubWorkspaceDraft | null {
  if (!clubIds.has(expectedClubId) || !eventById.has(expectedEventId) || !isRecord(value)) return null;
  if (!hasExactKeys(value, ['version', 'clubId', 'eventId', 'title', 'dateLabel', 'salesState', 'ticketTypes'])) return null;
  if (value.version !== 1 || value.clubId !== expectedClubId || value.eventId !== expectedEventId) return null;
  if (!boundedText(value.title, 120) || !boundedText(value.dateLabel, 120)) return null;
  if (value.salesState !== 'open' && value.salesState !== 'paused' && value.salesState !== 'ended') return null;

  const event = eventById.get(expectedEventId)!;
  const minimum = minimumBasePriceMinor(expectedEventId);
  if (minimum === null || !Array.isArray(value.ticketTypes) || value.ticketTypes.length !== event.ticketTypes.length) return null;
  const ticketById = new Map(event.ticketTypes.map(type => [type.id, type]));
  const seen = new Set<string>();
  const ticketTypes: {id: string; label: string; adjustmentMinor: number}[] = [];
  for (const candidate of value.ticketTypes) {
    if (!isRecord(candidate) || !hasExactKeys(candidate, ['id', 'label', 'adjustmentMinor'])) return null;
    if (typeof candidate.id !== 'string' || seen.has(candidate.id) || !ticketById.has(candidate.id)) return null;
    if (!boundedText(candidate.label, 80)) return null;
    if (typeof candidate.adjustmentMinor !== 'number' || !Number.isSafeInteger(candidate.adjustmentMinor)
      || Math.abs(candidate.adjustmentMinor) > MAX_ADJUSTMENT_MINOR
      || minimum + candidate.adjustmentMinor < 0) return null;
    seen.add(candidate.id);
    ticketTypes.push({id: candidate.id, label: candidate.label.trim(), adjustmentMinor: candidate.adjustmentMinor});
  }
  if (seen.size !== ticketById.size) return null;
  return freezeDraft({
    version: 1,
    clubId: expectedClubId as ClubPresentationId,
    eventId: expectedEventId,
    title: value.title.trim(),
    dateLabel: value.dateLabel.trim(),
    salesState: value.salesState,
    ticketTypes,
  });
}

function storageKey(clubId: string, eventId: string): string {
  return `salesbeyond:club-workspace-draft:v1:${clubId}:${eventId}`;
}

export function readClubWorkspaceDraft(
  storage: Pick<ClubWorkspaceStorage, 'getItem'>,
  clubId: string,
  eventId: string,
): ClubWorkspaceDraft | null {
  if (!clubIds.has(clubId) || !eventById.has(eventId)) return null;
  try {
    const raw = storage.getItem(storageKey(clubId, eventId));
    if (raw === null || raw.length > MAX_RAW_DRAFT_LENGTH) return null;
    return validateClubWorkspaceDraft(JSON.parse(raw) as unknown, clubId, eventId);
  } catch {
    return null;
  }
}

export function saveClubWorkspaceDraft(storage: ClubWorkspaceStorage, draft: unknown): boolean {
  if (!isRecord(draft) || typeof draft.clubId !== 'string' || typeof draft.eventId !== 'string') return false;
  const validated = validateClubWorkspaceDraft(draft, draft.clubId, draft.eventId);
  if (!validated) return false;
  const key = storageKey(validated.clubId, validated.eventId);
  try {
    const serialized = JSON.stringify(validated);
    if (serialized.length > MAX_RAW_DRAFT_LENGTH) return false;
    storage.setItem(key, serialized);
    const readback = readClubWorkspaceDraft(storage, validated.clubId, validated.eventId);
    return readback !== null && JSON.stringify(readback) === serialized;
  } catch {
    return false;
  }
}

export function parseWorkspaceAmount(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  const match = /^([+-]?)(\d+)(?:[.,](\d{1,2}))?$/.exec(raw);
  if (!match) return null;
  const whole = BigInt(match[2]);
  const fraction = BigInt((match[3] ?? '').padEnd(2, '0') || '0');
  const magnitude = whole * 100n + fraction;
  const signed = match[1] === '-' ? -magnitude : magnitude;
  if (signed < -BigInt(MAX_ADJUSTMENT_MINOR) || signed > BigInt(MAX_ADJUSTMENT_MINOR)) return null;
  return Number(signed);
}

export function formatWorkspaceAmount(minor: number): string {
  if (!Number.isSafeInteger(minor)) throw new RangeError('minor must be a safe integer');
  const amount = BigInt(minor);
  const magnitude = amount < 0n ? -amount : amount;
  const whole = magnitude / 100n;
  const fraction = String(magnitude % 100n).padStart(2, '0');
  return `${amount < 0n ? '-' : ''}${whole}.${fraction}`;
}
