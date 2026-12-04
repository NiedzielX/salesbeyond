import {clubPresentationIds, type ClubPresentationId} from '../data/clubPresentation.ts';
import {eventCatalog, isSeatInEvent, seatsForEvent, type DemoEvent} from '../data/event.ts';
import type {Seat} from '../data/stadium.ts';
import {validateClubWorkspaceDraft, type ClubWorkspaceDraft} from './clubWorkspaceDraft.ts';

export type PreviewSeat = Seat & {priceMinor: number; inventoryStatus?: undefined};

export type ClubDraftPreview = {
  event: DemoEvent;
  inventory: PreviewSeat[];
  ticketTypeId: string;
  salesState: ClubWorkspaceDraft['salesState'];
};

const knownClubIds = new Set<string>(clubPresentationIds);
const knownEvents = new Map(eventCatalog.map(event => [event.id, event]));

/** Projects a validated local draft onto the canonical, display-only stadium catalogue. */
export function projectClubDraftPreview(
  draft: ClubWorkspaceDraft,
  ticketTypeId?: string,
): ClubDraftPreview | null {
  if (!draft || typeof draft !== 'object') return null;
  const validated = validateClubWorkspaceDraft(draft, draft.clubId, draft.eventId);
  if (!validated) return null;

  const sourceEvent = knownEvents.get(validated.eventId);
  if (!sourceEvent) return null;
  const selectedTicketTypeId = ticketTypeId ?? sourceEvent.defaultTicketTypeId;
  const selectedTicketType = validated.ticketTypes.find(ticket => ticket.id === selectedTicketTypeId);
  if (!selectedTicketType) return null;

  const inventory: PreviewSeat[] = [];
  for (const seat of seatsForEvent(sourceEvent.id)) {
    const baseMinor = Math.round(seat.price * 100);
    if (!Number.isSafeInteger(baseMinor) || baseMinor < 0) return null;
    const priceMinor = baseMinor + selectedTicketType.adjustmentMinor;
    if (!Number.isSafeInteger(priceMinor) || priceMinor < 0) return null;
    inventory.push({...seat, price: priceMinor / 100, priceMinor, inventoryStatus: undefined});
  }

  const event: DemoEvent = {
    ...sourceEvent,
    title: validated.title,
    dateLabel: validated.dateLabel,
    status: 'open',
    defaultTicketTypeId: selectedTicketTypeId,
    ticketTypes: validated.ticketTypes.map(({id, label}) => ({id, label, adjustmentMinor: 0})),
  };
  return {event, inventory, ticketTypeId: selectedTicketTypeId, salesState: validated.salesState};
}

export type ClubDraftPreviewRoute = {
  clubId: ClubPresentationId;
  eventId: string;
  seatId: string | null;
  canonicalSearch: string;
};

/** Resolves only explicit, unambiguous draft-preview context. Unknown query keys are discarded. */
export function resolveClubDraftPreviewRoute(search: string): ClubDraftPreviewRoute | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const single = (key: string, required = false): string | null | undefined => {
    const values = params.getAll(key);
    if (values.length > 1 || (required && values.length !== 1)) return undefined;
    return values[0] ?? null;
  };

  const workspace = single('workspace', true);
  const rawClubId = single('club', true);
  const eventId = single('event', true);
  const rawSeatId = single('seat');
  const rawLang = single('lang');
  const renderer = single('renderer');
  if (workspace !== 'preview' || renderer !== null || rawClubId === null || rawClubId === undefined
    || !knownClubIds.has(rawClubId) || eventId === null || eventId === undefined || !knownEvents.has(eventId)
    || rawSeatId === undefined || rawLang === undefined) return null;

  if (rawLang !== null && rawLang !== 'pl' && rawLang !== 'en') return null;
  if (rawSeatId !== null && !isSeatInEvent(eventId, rawSeatId)) return null;

  const seatId = rawSeatId;
  const paramsCanonical = new URLSearchParams();
  paramsCanonical.set('workspace', 'preview');
  paramsCanonical.set('club', rawClubId);
  paramsCanonical.set('event', eventId);
  if (rawLang !== null) paramsCanonical.set('lang', rawLang);
  if (seatId !== null) paramsCanonical.set('seat', seatId);
  return {
    clubId: rawClubId as ClubPresentationId,
    eventId,
    seatId,
    canonicalSearch: `?${paramsCanonical.toString()}`,
  };
}
