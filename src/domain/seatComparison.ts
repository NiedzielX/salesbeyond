import type {Seat} from '../data/stadium.ts';
import type {InventoryStatus, OverlaySeat} from './inventoryOverlay.ts';
import type {ClubPresentationId} from '../data/clubPresentation.ts';

export const COMPARISON_LIMIT = 3;
export const MAX_IMAGE_WIDTH = 640;
export const MAX_IMAGE_HEIGHT = 360;
export const MAX_IMAGE_BYTES = 250 * 1024;
export const COMPARISON_FRESH_MS = 30_000;

export type CapturePresentation = Readonly<{profile: ClubPresentationId; roof: boolean; crowd: boolean}>;
export type SeatCaptureContext = Readonly<{
  eventId: string;
  seatId: string;
  navigationGeneration: number;
  presentationKey: string;
  presentation: CapturePresentation;
}>;
export type SeatCapture = Readonly<{context: SeatCaptureContext; image: string}>;
export type ComparisonCard = Readonly<{eventId: string; seatId: string; capture: SeatCapture | null}>;
export type ComparisonState = Readonly<{
  eventId: string;
  cards: readonly ComparisonCard[];
  notice: 'added' | 'duplicate' | 'limit' | 'removed' | 'cleared' | 'refreshed' | null;
}>;
export type ComparisonAction =
  | {type: 'add'; card: ComparisonCard}
  | {type: 'image'; card: ComparisonCard; capture: SeatCapture | null; refresh: boolean}
  | {type: 'remove'; seatId: string}
  | {type: 'clear'};

export function capturePresentationKey({profile, roof, crowd}: CapturePresentation): string {
  return `${profile}:${roof}:${crowd}`;
}

export function matchingCapture(expected: SeatCaptureContext | null, actual: SeatCaptureContext): boolean {
  return expected !== null && expected.eventId === actual.eventId && expected.seatId === actual.seatId
    && expected.navigationGeneration === actual.navigationGeneration && expected.presentationKey === actual.presentationKey;
}

const IMAGE_PREFIX = /^data:image\/(jpeg|png);base64,/;

export function encodedImageBytes(image: string): number {
  const prefix = IMAGE_PREFIX.exec(image);
  if (!prefix) return Infinity;
  const length = image.length - prefix[0].length;
  if (length <= 0 || length % 4 !== 0) return Infinity;
  return length / 4 * 3 - (image.endsWith('==') ? 2 : Number(image.endsWith('=')));
}

export function thumbnailSize(width: number, height: number): {width: number; height: number} | null {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) return null;
  const scale = Math.min(1, MAX_IMAGE_WIDTH / width, MAX_IMAGE_HEIGHT / height);
  return {width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale))};
}

export function comparisonReducer(state: ComparisonState, action: ComparisonAction, resolve: (id: string) => Seat | null): ComparisonState {
  switch (action.type) {
    case 'add': {
      const {card} = action;
      if (card.capture || card.eventId !== state.eventId || resolve(card.seatId)?.id !== card.seatId) return state;
      if (state.cards.some(item => item.seatId === card.seatId)) return {...state, notice: 'duplicate'};
      if (state.cards.length >= COMPARISON_LIMIT) return {...state, notice: 'limit'};
      return {...state, cards: [...state.cards, card], notice: 'added'};
    }
    case 'image': {
      const {card, capture} = action;
      if (!state.cards.includes(card) || capture && (capture.context.eventId !== card.eventId || capture.context.seatId !== card.seatId
        || encodedImageBytes(capture.image) > MAX_IMAGE_BYTES)) return state;
      return {
        ...state,
        cards: state.cards.map(item => item === card ? {...card, capture} : item),
        notice: action.refresh && capture ? 'refreshed' : state.notice,
      };
    }
    case 'remove':
      return {...state, cards: state.cards.filter(card => card.seatId !== action.seatId), notice: 'removed'};
    case 'clear':
      return {...state, cards: [], notice: 'cleared'};
  }
}

export type SectionObservation = Readonly<{
  acceptedAt: number | null;
  failed: boolean;
  seats?: readonly OverlaySeat[];
}>;
export type InventoryObservations = Readonly<{
  eventId: string;
  bySection: Readonly<Record<string, SectionObservation>>;
}>;

export function comparisonSeatData(card: ComparisonCard, seat: Seat, observations: InventoryObservations, now: number): {
  priceMinor: number;
  inventoryStatus: InventoryStatus | null;
  acceptedAt: number | null;
  expiresAt: number | null;
} {
  const observation = observations.eventId === card.eventId ? observations.bySection[seat.sectorId] : undefined;
  const acceptedAt = observation?.acceptedAt ?? null;
  const age = acceptedAt === null ? Infinity : now - acceptedAt;
  const live = observation && !observation.failed && age >= 0 && age < COMPARISON_FRESH_MS
    ? observation.seats?.find(candidate => candidate.id === card.seatId) : undefined;
  return {
    priceMinor: live?.priceMinor ?? Math.round(seat.price * 100),
    inventoryStatus: live?.inventoryStatus ?? null,
    acceptedAt,
    expiresAt: live && acceptedAt !== null ? acceptedAt + COMPARISON_FRESH_MS : null,
  };
}
