import type {BuyerOrderPage, BuyerOrderSummary} from './buyerOrders.ts';

export type BuyerOrdersState = Readonly<{
  eventId: string;
  orders: readonly BuyerOrderSummary[];
  nextCursor: string | null;
  loading: boolean;
  loadingMore: boolean;
  error: boolean;
}>;
type Client = {list(eventId: string, cursor: string | null, signal: AbortSignal): Promise<BuyerOrderPage>};

/** Read-only page controller; event changes and newer reads invalidate all older responses. */
export function createBuyerOrdersFlow(client: Client, initialEventId: string) {
  let state: BuyerOrdersState = {eventId: initialEventId, orders: [], nextCursor: null, loading: false, loadingMore: false, error: false};
  let active: AbortController | null = null;
  let generation = 0;
  let disposed = false;
  const listeners = new Set<() => void>();
  const publish = (next: BuyerOrdersState) => { state = next; for (const listener of listeners) listener(); };

  function invalidate(eventId = state.eventId) {
    generation += 1;
    active?.abort();
    active = null;
    publish({eventId, orders: [], nextCursor: null, loading: false, loadingMore: false, error: false});
  }

  async function fetchPage(cursor: string | null, append: boolean) {
    if (disposed || active || (append && state.nextCursor === null)) return;
    const request = new AbortController();
    const ownGeneration = generation;
    const ownEvent = state.eventId;
    active = request;
    publish({...state, loading: !append, loadingMore: append, error: false});
    try {
      const page = await client.list(ownEvent, cursor, request.signal);
      if (disposed || request.signal.aborted || generation !== ownGeneration || state.eventId !== ownEvent) return;
      const combined = append ? [...state.orders, ...page.orders] : [...page.orders];
      const unique = new Set<string>();
      for (const order of combined) {
        if (unique.has(order.id)) throw new Error('Duplicate order page');
        unique.add(order.id);
      }
      publish({...state, orders: combined, nextCursor: page.nextCursor, error: false});
    } catch {
      if (!disposed && !request.signal.aborted && generation === ownGeneration && state.eventId === ownEvent) publish({...state, error: true});
    } finally {
      if (!disposed && active === request) {
        active = null;
        publish({...state, loading: false, loadingMore: false});
      }
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) { disposed = false; listeners.add(listener); return () => {listeners.delete(listener);}; },
    setEvent(eventId: string) { if (eventId !== state.eventId) invalidate(eventId); },
    refresh() { generation += 1; active?.abort(); active = null; void fetchPage(null, false); },
    loadMore() { if (state.nextCursor !== null) void fetchPage(state.nextCursor, true); },
    dispose() { disposed = true; active?.abort(); active = null; listeners.clear(); generation += 1; },
  };
}
