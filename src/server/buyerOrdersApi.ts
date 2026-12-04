import {eventCatalog} from '../data/event.ts';
import {decodeBuyerOrdersCursor, encodeBuyerOrdersCursor} from '../domain/buyerOrdersCursor.ts';
import {buyerOrdersPageSize, type BuyerOrdersStore} from './buyerOrdersStore.ts';
import {isUuid} from './checkoutStore.ts';
import {readFanSessionHash} from './holdApi.ts';

const eventIds = new Set(eventCatalog.map(event => event.id));
const maxQueryLength = 1024;

export function createBuyerOrdersApi({store, origin}: {store: BuyerOrdersStore | null; origin: string | null}) {
  return async (request: Request): Promise<Response> => {
    const headers = new Headers({'Cache-Control': 'no-store', Vary: 'Cookie, Origin'});
    const respond = (body: unknown, status = 200) => Response.json(body, {status, headers});
    const fail = (code: string, status: number) => respond({ok: false, error: {code}}, status);
    const url = new URL(request.url);
    if (url.pathname !== '/api/orders') return fail('not_found', 404);
    if (request.method !== 'GET') {
      headers.set('Allow', 'GET');
      return fail('method_not_allowed', 405);
    }
    if (request.headers.get('sec-fetch-site') === 'cross-site'
      || (request.headers.has('origin') && request.headers.get('origin') !== origin)) {
      return fail('origin_not_allowed', 403);
    }
    const contentLength = request.headers.get('content-length');
    if (url.search.length > maxQueryLength || request.body !== null || (contentLength !== null && contentLength !== '0')) {
      return fail('too_large', 413);
    }
    const params = url.searchParams;
    if (new Set(params.keys()).size !== params.size) return fail('invalid_request', 400);
    const op = params.get('op');
    if (op !== 'list' && op !== 'get') return fail('not_found', 404);
    const eventId = params.get('eventId');
    if (!eventId || !eventIds.has(eventId)) return fail('invalid_request', 400);
    const cursor = params.get('cursor');
    const orderId = params.get('orderId');
    if ((op === 'get' && cursor !== null) || (op === 'list' && orderId !== null)) return fail('invalid_request', 400);
    const before = cursor === null ? null : decodeBuyerOrdersCursor(cursor);
    if (cursor !== null && before === null) return fail('invalid_request', 400);
    if (op === 'get' && !isUuid(orderId)) return fail('not_found', 404);

    try {
      const owner = await readFanSessionHash(request);
      if (!owner) return op === 'list' ? respond({ok: true, orders: [], nextCursor: null}) : fail('not_found', 404);
      if (!store) return fail('backend_not_configured', 503);
      if (op === 'get' && orderId !== null) {
        const order = await store.get(eventId, owner, orderId.toLowerCase());
        return order ? respond({ok: true, order}) : fail('not_found', 404);
      }
      const rows = await store.list(eventId, owner, before);
      const orders = rows.slice(0, buyerOrdersPageSize);
      const last = orders.at(-1);
      const nextCursor = rows.length > buyerOrdersPageSize && last
        ? encodeBuyerOrdersCursor({at: last.createdAt, id: last.id}) : null;
      return respond({ok: true, orders, nextCursor});
    } catch {
      return fail('backend_unavailable', 503);
    }
  };
}
