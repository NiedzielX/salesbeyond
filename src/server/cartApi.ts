import {holdRecord, readFanSessionHash, readJsonBody, readTicketSelections} from './holdApi.ts';
import type {CartStore, SyncCart} from './holdStore.ts';

const eventIdPattern = /^[A-Za-z0-9_-]{1,80}$/;
const keyPattern = /^[A-Za-z0-9_-]{8,128}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const badRequests = new Set(['invalid_request', 'seat_limit', 'invalid_ticket_type', 'invalid_price', 'companion_requires_bay']);
const conflicts = new Set(['cart_conflict', 'active_order_exists', 'catalog_changed', 'event_closed',
  'unavailable', 'held', 'single_seat_gap', 'idempotency_key_reused']);

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function cartRequest(body: unknown, sessionHash: string): SyncCart | null {
  if (!record(body) || typeof body.eventId !== 'string' || !eventIdPattern.test(body.eventId)
    || typeof body.expectedCatalogVersion !== 'number' || !Number.isSafeInteger(body.expectedCatalogVersion)
    || body.expectedCatalogVersion < 1 || typeof body.idempotencyKey !== 'string' || !keyPattern.test(body.idempotencyKey)
    || (body.expectedHoldId !== null && (typeof body.expectedHoldId !== 'string' || !uuidPattern.test(body.expectedHoldId)))
    || ('avoidSingle' in body && typeof body.avoidSingle !== 'boolean')
    || Object.keys(body).length !== ('avoidSingle' in body ? 6 : 5)) return null;
  const items = readTicketSelections(body.items, 0, 10);
  if (!items) return null;
  return {eventId: body.eventId, sessionHash, items, expectedVersion: body.expectedCatalogVersion,
    expectedHoldId: body.expectedHoldId, idempotencyKey: body.idempotencyKey, avoidSingle: body.avoidSingle === true};
}

function readCartHold(result: Record<string, unknown>, input: SyncCart) {
  if (input.items.length === 0) {
    if (result.hold !== null) throw new Error('Invalid cart clear result');
    return null;
  }
  const hold = holdRecord(result.hold, 2, true);
  const requested = new Map(input.items.map(({seatId, ticketTypeId}) => [seatId, ticketTypeId]));
  if (hold.status !== 'active' || hold.eventId !== input.eventId || hold.version !== input.expectedVersion
    || hold.items.length !== requested.size || hold.items.some(item =>
      !('ticketTypeId' in item) || requested.get(item.seatId) !== item.ticketTypeId)) {
    throw new Error('Invalid cart snapshot');
  }
  return hold;
}

export function createCartApi(config: {
  store: CartStore | null;
  origin: string;
  rateKey: (request: Request) => Promise<string>;
  log?: (code: string, requestId: string) => void;
}) {
  return async (request: Request): Promise<Response> => {
    const requestId = crypto.randomUUID();
    const headers = new Headers({'Cache-Control': 'no-store', Vary: 'Cookie, Origin', 'X-SalesBeyond-Request-Id': requestId});
    const respond = (body: unknown, status = 200) => Response.json(body, {status, headers});
    const fail = (code: string, status: number, details?: Record<string, unknown>) =>
      respond({ok: false, error: {code, requestId, ...details}}, status);
    const url = new URL(request.url);
    if (url.pathname !== '/api/cart') return fail('not_found', 404);
    const op = url.searchParams.get('op');
    if (op !== null && op !== 'status') return fail('not_found', 404);
    const method = op === 'status' ? 'GET' : 'POST';
    if (request.method !== method) {
      headers.set('Allow', method);
      return fail('method_not_allowed', 405);
    }
    const store = config.store;
    if (op === 'status') {
      const configured = await store?.cartAvailable().catch(() => false) ?? false;
      return respond({ok: true, configured, mode: configured ? 'service' : 'unavailable'});
    }
    if (!store) return fail('backend_not_configured', 503);
    if (request.headers.get('origin') !== config.origin) return fail('origin_not_allowed', 403);

    try {
      const owner = await readFanSessionHash(request);
      if (!owner) return fail('session_required', 401);
      let body: unknown;
      try {
        body = await readJsonBody(request);
      } catch (error) {
        const code = error instanceof Error ? error.message : '';
        if (code === 'too_large') return fail(code, 413);
        if (code === 'unsupported_media') return fail(code, 415);
        return fail('invalid_json', 400);
      }
      const input = cartRequest(body, owner);
      if (!input) return fail('invalid_request', 400);
      const key = await config.rateKey(request);
      if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('Invalid rate key');
      const quota = await store.consumeRate(key);
      if (!record(quota) || quota.ok !== true || typeof quota.allowed !== 'boolean') throw new Error('Invalid quota result');
      if (!quota.allowed) {
        headers.set('Retry-After', '60');
        return fail('rate_limited', 429);
      }
      const result = await store.syncCart(input);
      if (!record(result) || typeof result.ok !== 'boolean') throw new Error('Invalid cart result');
      if (!result.ok) {
        const code = result.code;
        if (typeof code !== 'string' || !(code === 'not_found' || badRequests.has(code) || conflicts.has(code))) {
          throw new Error('Invalid cart failure');
        }
        const details: Record<string, unknown> = {};
        if (Array.isArray(result.seatIds) && result.seatIds.every(id => typeof id === 'string' && idPattern.test(id))) {
          details.seatIds = result.seatIds;
        }
        if (code === 'cart_conflict' && typeof result.holdId === 'string' && uuidPattern.test(result.holdId)) {
          details.holdId = result.holdId;
        }
        if (code === 'seat_limit' && Number.isSafeInteger(result.maxSeats)) details.maxSeats = result.maxSeats;
        return fail(code, code === 'not_found' ? 404 : badRequests.has(code) ? 400 : 409, details);
      }
      return respond({ok: true, hold: readCartHold(result, input)});
    } catch {
      config.log?.('cart_backend_failure', requestId);
      return fail('backend_unavailable', 502);
    }
  };
}
