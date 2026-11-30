import {createSeatHoldClient, SeatHoldClientError, validateHold, type SeatHold, type TicketSelection} from './seatHoldClient.ts';

export type CartRequest = Readonly<{
  eventId: string;
  items: readonly Readonly<TicketSelection>[];
  expectedCatalogVersion: number;
  expectedHoldId: string | null;
  idempotencyKey: string;
  avoidSingle?: boolean;
}>;

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const id = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
export const isCartHoldId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function isCartRequest(value: unknown): value is CartRequest {
  if (!record(value) || !id(value.eventId) || value.eventId.length > 80 ||
      !Array.isArray(value.items) || value.items.length > 10 ||
      !Number.isSafeInteger(value.expectedCatalogVersion) || Number(value.expectedCatalogVersion) < 1 ||
      value.expectedHoldId !== null && !isCartHoldId(value.expectedHoldId) ||
      typeof value.idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(value.idempotencyKey) ||
      value.avoidSingle !== undefined && typeof value.avoidSingle !== 'boolean') return false;
  return value.items.every(item => record(item) && Object.keys(item).length === 2 && id(item.seatId) && id(item.ticketTypeId)) &&
    new Set(value.items.map(item => item.seatId)).size === value.items.length &&
    Object.keys(value).length === (value.avoidSingle === undefined ? 5 : 6);
}

export function createCartClient(fetcher: typeof fetch = fetch) {
  const seats = createSeatHoldClient({fetcher});
  const invalid = () => new SeatHoldClientError('invalid_response', null);

  async function request(body?: string) {
    let response: Response;
    try {
      response = await fetcher(body === undefined ? '/api/cart?op=status' : '/api/cart', {
        method: body === undefined ? 'GET' : 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(12_000),
        ...(body === undefined ? {} : {headers: {'Content-Type': 'application/json'}, body}),
      });
    } catch {
      throw new SeatHoldClientError('network_error', null);
    }
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = record(payload) && record(payload.error) ? payload.error : {};
      const code = typeof error.code === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(error.code)
        ? error.code : 'backend_unavailable';
      if (code === 'session_required') seats.resetSession();
      throw new SeatHoldClientError(code, response.status, {
        seatIds: Array.isArray(error.seatIds) && error.seatIds.every(id) ? error.seatIds : undefined,
        holdId: isCartHoldId(error.holdId) ? error.holdId : undefined,
      });
    }
    if (!record(payload) || payload.ok !== true) throw invalid();
    return payload;
  }

  return {
    async status() {
      const payload = await request();
      if (payload.configured === true && payload.mode === 'service') return true;
      if (payload.configured === false && payload.mode === 'unavailable') return false;
      throw invalid();
    },
    async catalogVersion(eventId: string) {
      return (await seats.inventory(eventId)).version;
    },
    current: (eventId: string) => seats.currentV2(eventId, true),
    get: seats.getV2,
    ensureSession: seats.ensureSession,
    async sync(input: CartRequest): Promise<SeatHold | null> {
      if (!isCartRequest(input)) throw new SeatHoldClientError('invalid_request', null);
      const result = await request(JSON.stringify(input));
      if (input.items.length === 0) {
        if (result.hold !== null) throw invalid();
        return null;
      }
      const hold = validateHold(result.hold, true);
      const expectedTypes = new Map(input.items.map(item => [item.seatId, item.ticketTypeId]));
      if (hold.status !== 'active' || hold.eventId !== input.eventId || hold.version !== input.expectedCatalogVersion ||
          hold.id === input.expectedHoldId || hold.items.length !== expectedTypes.size ||
          hold.items.some(item => expectedTypes.get(item.seatId) !== item.ticketTypeId)) throw invalid();
      return hold;
    },
  };
}
