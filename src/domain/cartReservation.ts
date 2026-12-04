import {isCartHoldId, isCartRequest, type CartRequest, type createCartClient} from '../integrations/cartClient.ts';
import {SeatHoldClientError, type SeatHold, type TicketSelection} from '../integrations/seatHoldClient.ts';

type CartClient = ReturnType<typeof createCartClient>;
type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type CartEdit = 'add' | 'remove' | 'ticket' | 'clear';
type Attempt = {edit: CartEdit; input: CartRequest};

export type CartReservationState = Readonly<{
  mode: 'loading' | 'service' | 'unavailable';
  hold: SeatHold | null;
  operation: CartEdit | 'checking' | null;
  recovery: 'mutation' | 'read' | null;
  orderBlocked: boolean;
  expired: boolean;
  error: string | null;
}>;

export const initialCartState: CartReservationState = {
  mode: 'loading', hold: null, operation: null, recovery: null, orderBlocked: false, expired: false, error: null,
};
export const cartHoldStorageKey = (eventId: string) => `salesbeyond:seat-hold:${eventId}`;
const attemptKey = (eventId: string) => `salesbeyond:cart-attempt:${eventId}`;
const edits = new Set<string>(['add', 'remove', 'ticket', 'clear']);

export function readCartAttempt(storage: Pick<Storage, 'getItem'> | undefined, eventId: string): Attempt | null {
  try {
    const raw = storage?.getItem(attemptKey(eventId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || !('input' in parsed) || !isCartRequest(parsed.input) ||
        parsed.input.eventId !== eventId || !('edit' in parsed) || typeof parsed.edit !== 'string' ||
        !edits.has(parsed.edit)) return null;
    return {edit: parsed.edit as CartEdit, input: parsed.input};
  } catch {
    return null;
  }
}

export function cartIsLocked(state: CartReservationState) {
  return state.mode !== 'service' || !!state.operation || !!state.recovery || state.orderBlocked;
}

const rejectedByStore = new Set([
  'held', 'unavailable', 'single_seat_gap', 'seat_limit', 'event_closed', 'catalog_changed',
  'invalid_ticket_type', 'invalid_price', 'companion_requires_bay', 'below_minimum',
]);
const rejectedBeforeStore = new Set([
  'invalid_request', 'origin_not_allowed', 'invalid_json', 'too_large', 'unsupported_media', 'rate_limited',
]);
const readAfterRejection = new Set(['cart_conflict', 'active_order_exists', 'session_required', 'idempotency_key_reused']);

function errorCode(error: unknown) {
  return error instanceof SeatHoldClientError ? error.code : 'network_error';
}

export function createCartReservation({
  client, eventId, hasSeat, holdStorage, attemptStorage, now = Date.now, key = () => crypto.randomUUID(),
}: {
  client: CartClient;
  eventId: string;
  hasSeat: (seatId: string) => boolean;
  holdStorage?: StorageAccess;
  attemptStorage?: StorageAccess;
  now?: () => number;
  key?: () => string;
}) {
  const storageKey = cartHoldStorageKey(eventId);
  let attempt = readCartAttempt(attemptStorage, eventId);
  let state = initialCartState;
  let disposed = false;
  let revision = 0;
  let reading = false;
  const listeners = new Set<() => void>();

  function publish(change: Partial<CartReservationState>) {
    if (disposed) return;
    state = {...state, ...change};
    for (const listener of listeners) listener();
  }

  function pointer() {
    try {
      const value = holdStorage?.getItem(storageKey);
      return isCartHoldId(value) ? value : null;
    } catch { return null; }
  }

  function remember(hold: SeatHold | null, previousId: string | null) {
    try {
      if (hold) holdStorage?.setItem(storageKey, hold.id);
      else if (previousId && pointer() === previousId) holdStorage?.removeItem(storageKey);
    } catch { /* The cookie and server determine ownership. */ }
  }

  function track(next: Attempt) {
    const storageKey = attemptKey(eventId);
    try {
      const serialized = JSON.stringify(next);
      attemptStorage?.setItem(storageKey, serialized);
      if (attemptStorage?.getItem(storageKey) !== serialized) throw new Error('Attempt was not stored');
    } catch {
      throw new SeatHoldClientError('storage_unavailable', null);
    }
    attempt = next;
  }

  function forgetAttempt() {
    attempt = null;
    try { attemptStorage?.removeItem(attemptKey(eventId)); }
    catch { /* A saved attempt can still be resolved as an exact replay. */ }
  }

  function verify(read: SeatHold | null) {
    if (read && (read.eventId !== eventId || read.status !== 'active' || !read.items.every(item => hasSeat(item.seatId)))) {
      throw new SeatHoldClientError('invalid_response', null);
    }
    return read;
  }

  function accept(read: SeatHold | null, previousId: string | null, change: Partial<CartReservationState> = {}) {
    const hold = read && Date.parse(read.expiresAt) > now() ? read : null;
    const previous = state.hold;
    remember(hold, previousId);
    publish({
      hold,
      expired: !hold && (state.expired || !!read || !!previous && Date.parse(previous.expiresAt) <= now()),
      ...change,
    });
  }

  async function restore() {
    if (disposed || state.operation) return;
    const operation = ++revision;
    const savedId = pointer();
    publish({operation: 'checking'});
    let service = state.mode === 'service';
    let statusError: string | null = null;
    if (!service) {
      try {
        service = await client.status();
        if (!service) statusError = 'backend_not_configured';
      } catch (error) {
        statusError = errorCode(error);
      }
    }
    const mode = service ? 'service' : 'unavailable';
    if (disposed || operation !== revision) return;
    try {
      const read = verify(await client.current(eventId));
      let expired = state.expired;
      if (!read && savedId && !state.hold) {
        // This read can explain an empty cart after reload. Only current establishes ownership.
        try {
          const previous = await client.get(savedId);
          expired ||= previous.eventId === eventId && previous.status === 'expired';
        } catch { /* The current endpoint already confirmed the empty cart. */ }
      }
      if (disposed || operation !== revision) return;
      accept(read, savedId, {
        mode, operation: null, recovery: attempt ? 'mutation' : null, error: statusError,
        ...(!read && expired ? {expired: true} : {}),
      });
    } catch (error) {
      if (!disposed && operation === revision) {
        const recovery = attempt ? 'mutation' : service || savedId || state.hold ? 'read' : null;
        publish({mode, operation: null, recovery, error: statusError ?? errorCode(error)});
      }
    }
  }

  async function reconcile(code: string, keepAttempt: boolean) {
    const operation = revision;
    const savedId = pointer();
    const orderBlocked = state.orderBlocked || code === 'active_order_exists';
    if (!keepAttempt) forgetAttempt();
    try {
      const read = verify(await client.current(eventId));
      if (disposed || operation !== revision) return;
      accept(read, savedId, {operation: null, recovery: keepAttempt ? 'mutation' : null, orderBlocked, error: code});
    } catch {
      if (disposed || operation !== revision) return;
      publish({operation: null, recovery: keepAttempt ? 'mutation' : 'read', orderBlocked, error: code});
    }
  }

  async function submit(next: Attempt, replay: boolean) {
    const operation = revision;
    try {
      const hold = verify(await client.sync(next.input));
      if (disposed || operation !== revision) return false;
      if ((!hold) !== (next.input.items.length === 0)) throw new SeatHoldClientError('invalid_response', null);
      forgetAttempt();
      accept(hold, next.input.expectedHoldId, {operation: null, recovery: null, error: null, expired: !!hold && Date.parse(hold.expiresAt) <= now()});
      return true;
    } catch (error) {
      if (disposed || operation !== revision) return false;
      const code = errorCode(error);
      if (readAfterRejection.has(code)) {
        await reconcile(code, replay && code === 'session_required');
      } else if (rejectedByStore.has(code) || !replay && rejectedBeforeStore.has(code)) {
        forgetAttempt();
        publish({operation: null, recovery: null, error: code});
      } else {
        await reconcile(code, true);
      }
      return false;
    }
  }

  async function edit(edit: CartEdit, items: readonly Readonly<TicketSelection>[], avoidSingle: boolean) {
    if (disposed || cartIsLocked(state)) return false;
    const selections = items.map(item => ({...item}));
    const expectedHoldId = state.hold?.id ?? null;
    const operation = ++revision;
    publish({operation: edit, error: null});
    try {
      const expectedCatalogVersion = await client.catalogVersion(eventId);
      await client.ensureSession();
      if (disposed || operation !== revision) return false;
      const input: CartRequest = {eventId, items: selections, expectedCatalogVersion, expectedHoldId, idempotencyKey: key(), avoidSingle};
      if (!isCartRequest(input) || !selections.every(item => hasSeat(item.seatId))) {
        throw new SeatHoldClientError('invalid_request', null);
      }
      const next = {edit, input};
      track(next);
      return await submit(next, false);
    } catch (error) {
      if (!disposed && operation === revision) publish({operation: null, error: errorCode(error)});
      return false;
    }
  }

  async function retry() {
    if (disposed || state.operation || state.orderBlocked) return;
    if (state.mode !== 'service' || !attempt) {
      await restore();
      return;
    }
    const next = attempt;
    const operation = ++revision;
    publish({operation: next.edit, error: null});
    try {
      await client.ensureSession();
      if (!disposed && operation === revision) await submit(next, true);
    } catch (error) {
      if (!disposed && operation === revision) publish({operation: null, recovery: 'mutation', error: errorCode(error)});
    }
  }

  function expire() {
    const hold = state.hold;
    if (!disposed && hold && Date.parse(hold.expiresAt) <= now()) accept(null, hold.id, {expired: true});
  }

  async function refresh() {
    if (disposed || state.operation || state.recovery || reading) return;
    if (state.mode !== 'service' && !state.hold) return;
    const operation = revision;
    const savedId = pointer();
    reading = true;
    try {
      const read = verify(await client.current(eventId));
      if (!disposed && operation === revision && read?.id !== state.hold?.id) accept(read, savedId);
    } catch (error) {
      if (!disposed && operation === revision) publish({recovery: 'read', error: errorCode(error)});
    } finally {
      reading = false;
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    restore, edit, retry, refresh, expire,
    async orderResolved() {
      if (disposed || !state.orderBlocked || state.operation) return;
      publish({orderBlocked: false, recovery: 'read'});
      await restore();
    },
    dispose() {
      disposed = true;
      revision++;
      listeners.clear();
    },
  };
}
