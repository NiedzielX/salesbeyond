import {checkoutLocksSelection, type CheckoutOrder} from './checkout.ts';
import {CheckoutClientError, isCheckoutId, type createCheckoutClient} from '../integrations/checkoutClient.ts';
import type {SeatHold} from '../integrations/seatHoldClient.ts';

type Client = ReturnType<typeof createCheckoutClient>;
type Operation = 'restoring' | 'starting' | 'checking' | 'cancelling';
type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type HoldSnapshot = Pick<SeatHold, 'id' | 'eventId' | 'status' | 'expiresAt' | 'currency' | 'subtotalMinor'> &
  {readonly items: CheckoutOrder['items']};

export type CheckoutState = Readonly<{
  mode: 'loading' | 'disabled' | 'sandbox' | 'unavailable';
  order: CheckoutOrder | null;
  operation: Operation | null;
  error: string | null;
  locked: boolean;
  canRetryStart: boolean;
}>;

const rejectedBeforeAttempt = new Set([
  'invalid_request', 'invalid_json', 'origin_not_allowed',
  'too_large', 'unsupported_media', 'rate_limited', 'backend_not_configured',
]);
// The server checks the stable key before rejecting these requests for an absent or ineligible hold.
const noOwnedAttempt = new Set([
  'session_required', 'not_found', 'event_closed', 'catalog_changed', 'below_minimum',
  'hold_inactive', 'seat_unavailable', 'invalid_hold_snapshot', 'active_order_exists',
]);

export function checkoutStorageKey(eventId: string) {
  return `salesbeyond:checkout-order:${eventId}`;
}

export function checkoutAttemptStorageKey(eventId: string) {
  return `salesbeyond:checkout-attempt:${eventId}`;
}

function errorCode(error: unknown): string {
  return error instanceof CheckoutClientError ? error.code : 'network_error';
}

function matchesSnapshot(order: CheckoutOrder, snapshot: Pick<CheckoutOrder, 'currency' | 'subtotalMinor' | 'items'>) {
  if (order.subtotalMinor !== snapshot.subtotalMinor || order.currency !== snapshot.currency ||
      order.items.length !== snapshot.items.length) return false;
  const byId = new Map(snapshot.items.map(item => [item.seatId, item]));
  return order.items.every(item => {
    const expected = byId.get(item.seatId);
    return expected && expected.ticketTypeId === item.ticketTypeId && expected.priceMinor === item.priceMinor &&
      (expected.kind ?? 'seat') === (item.kind ?? 'seat') &&
      expected.pairId === item.pairId && expected.pairedSeatId === item.pairedSeatId;
  });
}

export function createCheckoutFlow({
  client, eventId, orderHint = null, storage, now = Date.now,
}: {
  client: Client;
  eventId: string;
  orderHint?: string | null;
  storage?: StorageAccess;
  now?: () => number;
}) {
  let state: CheckoutState = {
    mode: 'loading', order: null, operation: null, error: null, locked: true, canRetryStart: false,
  };
  const key = checkoutStorageKey(eventId);
  const attemptKey = checkoutAttemptStorageKey(eventId);
  const returnId = isCheckoutId(orderHint) ? orderHint.toLowerCase() : null;
  const listeners = new Set<() => void>();
  let request: AbortController | null = null;
  let disposed = false;
  let attemptId = savedId(attemptKey);
  let attemptSnapshot: HoldSnapshot | null = null;
  let recoveryBlocked = false;

  function savedId(storageKey = key) {
    try {
      const value = storage?.getItem(storageKey);
      return isCheckoutId(value) ? value.toLowerCase() : null;
    } catch { return null; }
  }

  function trackAttempt(holdId: string | null) {
    try {
      if (holdId) storage?.setItem(attemptKey, holdId);
      else if (attemptId !== null && savedId(attemptKey) === attemptId) storage?.removeItem(attemptKey);
    } catch { /* The in-memory attempt remains usable when storage is unavailable. */ }
    attemptId = holdId;
    if (holdId === null) attemptSnapshot = null;
  }

  function remember(order: CheckoutOrder | null) {
    try {
      if (order && checkoutLocksSelection(order.status)) storage?.setItem(key, order.id);
      else if (!order || savedId() === order.id) storage?.removeItem(key);
    } catch { /* Persistence is optional and contains only an order ID. */ }
  }

  function publish(change: Partial<CheckoutState>) {
    state = {...state, ...change};
    state = {
      ...state,
      locked: recoveryBlocked || state.mode === 'loading' || state.operation === 'starting' ||
        attemptId !== null || !!state.order && checkoutLocksSelection(state.order.status),
      canRetryStart: state.mode === 'sandbox' && (!!attemptId || state.order?.status === 'creating_checkout' ||
        state.order?.status === 'checkout_unknown'),
    };
    for (const listener of listeners) listener();
  }

  function accept(order: CheckoutOrder | null) {
    if (attemptId && order && order.holdId !== attemptId && !checkoutLocksSelection(order.status)) order = null;
    const previous = state.order;
    if (order && order.holdId === attemptId && attemptSnapshot && !matchesSnapshot(order, attemptSnapshot)) {
      throw new CheckoutClientError('invalid_response');
    }
    if (order && previous?.id === order.id &&
        (order.holdId !== previous.holdId || !matchesSnapshot(order, previous))) {
      throw new CheckoutClientError('invalid_response');
    }
    if (attemptId && order && (order.holdId === attemptId || checkoutLocksSelection(order.status))) {
      trackAttempt(null);
    }
    recoveryBlocked = false;
    remember(order);
    publish({mode: 'sandbox', order, operation: null, error: attemptId ? 'start_unconfirmed' : null});
  }

  async function readOwnedOrder(signal: AbortSignal) {
    const order = await client.current(eventId, signal);
    if (order && (checkoutLocksSelection(order.status) || order.holdId === attemptId)) return order;
    const saved = savedId();
    const hints = new Set([saved, returnId]);
    for (const hint of hints) {
      if (!hint || order?.id === hint) continue;
      try {
        return await client.get(eventId, hint, signal);
      } catch (error) {
        const code = errorCode(error);
        if (code !== 'not_found' && code !== 'session_required' && !(hint !== saved && code === 'invalid_response')) throw error;
      }
    }
    return order;
  }

  async function run(operation: Operation, action: (signal: AbortSignal) => Promise<void>, onError: (code: string) => void) {
    if (disposed || request) return;
    const current = new AbortController();
    request = current;
    const timeout = setTimeout(() => current.abort(), 15_000);
    publish({operation, ...(operation === 'checking' ? {} : {error: null})});
    try {
      await action(current.signal);
    } catch (error) {
      if (!disposed) onError(current.signal.aborted ? 'network_error' : errorCode(error));
    } finally {
      clearTimeout(timeout);
      if (request === current) request = null;
    }
  }

  async function restore() {
    if (state.mode === 'disabled' || state.mode === 'sandbox') return;
    let configured = recoveryBlocked;
    await run('restoring', async signal => {
      const status = await client.status(signal);
      if (disposed) return;
      signal.throwIfAborted();
      if (!status.configured) {
        recoveryBlocked = recoveryBlocked || savedId() !== null || returnId !== null || attemptId !== null;
        publish({mode: recoveryBlocked ? 'unavailable' : 'disabled', operation: null,
          error: recoveryBlocked ? 'backend_not_configured' : null});
        return;
      }
      configured = true;
      const order = await readOwnedOrder(signal);
      signal.throwIfAborted();
      if (!disposed) accept(order);
    }, code => {
      recoveryBlocked = configured || savedId() !== null || returnId !== null || attemptId !== null;
      publish({mode: 'unavailable', operation: null, error: code});
    });
  }

  async function refresh() {
    if (state.mode !== 'sandbox') return restore();
    const previous = state.order;
    await run('checking', async signal => {
      let order;
      if (previous && !attemptId) {
        try { order = await client.get(eventId, previous.id, signal); }
        catch (error) {
          if (errorCode(error) !== 'not_found' && errorCode(error) !== 'session_required') throw error;
          order = await client.current(eventId, signal);
        }
      } else order = await readOwnedOrder(signal);
      signal.throwIfAborted();
      if (!disposed) accept(order);
    }, code => publish({operation: null, error: code}));
  }

  /** A history row cannot activate an order or treat a failed refresh as a live payment link. */
  async function refreshPendingOrder(expectedId: string, expectedHoldId: string): Promise<CheckoutOrder | null> {
    const previous = state.order;
    if (disposed || request || state.mode !== 'sandbox' || state.operation || attemptId || recoveryBlocked ||
        previous?.id !== expectedId || previous.holdId !== expectedHoldId || previous.eventId !== eventId ||
        previous.status !== 'pending_payment' || !previous.expiresAt || Date.parse(previous.expiresAt) <= now()) return null;
    let verified: CheckoutOrder | null = null;
    await run('checking', async signal => {
      const order = await client.get(eventId, expectedId, signal);
      signal.throwIfAborted();
      if (disposed || state.order?.id !== expectedId || state.order.holdId !== expectedHoldId) return;
      if (order.id !== expectedId || order.holdId !== expectedHoldId || order.eventId !== eventId) {
        throw new CheckoutClientError('invalid_response');
      }
      accept(order);
      if (order.status === 'pending_payment' && order.checkoutUrl && order.expiresAt &&
          Date.parse(order.expiresAt) > now()) verified = order;
    }, code => publish({operation: null, error: code}));
    return disposed ? null : verified;
  }

  async function discoverCurrent() {
    if (state.mode !== 'sandbox') await restore();
    if (state.mode !== 'sandbox') return false;
    let confirmed = false;
    await run('checking', async signal => {
      const order = await client.current(eventId, signal);
      signal.throwIfAborted();
      if (disposed) return;
      accept(order);
      confirmed = true;
    }, code => publish({operation: null, error: code}));
    return confirmed;
  }

  async function submit(holdId: string, hold?: HoldSnapshot) {
    if (disposed || request || state.mode !== 'sandbox') return;
    const wasUncertain = !!attemptId || !!state.order && checkoutLocksSelection(state.order.status);
    if (hold) attemptSnapshot = hold;
    trackAttempt(holdId);
    await run('starting', async signal => {
      // A session-owned hold has one checkout identity, even after a lost response or reload.
      const order = await client.start({eventId, holdId, idempotencyKey: holdId}, signal);
      signal.throwIfAborted();
      if (!disposed) accept(order);
    }, code => {
      if (code === 'idempotency_key_reused' || code === 'active_order_exists') recoveryBlocked = true;
      if (noOwnedAttempt.has(code) || !wasUncertain && rejectedBeforeAttempt.has(code)) trackAttempt(null);
      publish({operation: null, error: code});
    });
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    restore,
    refresh,
    discoverCurrent,
    refreshPendingOrder,
    async start(hold: HoldSnapshot) {
      if (state.locked || state.order?.holdId === hold.id || hold.eventId !== eventId ||
          hold.status !== 'active' || Date.parse(hold.expiresAt) <= now() ||
          !hold.items.length || hold.items.some(item => !item.ticketTypeId)) return;
      await submit(hold.id.toLowerCase(), hold);
    },
    async retryStart() {
      if (attemptId) await submit(attemptId);
      else if (state.order?.status === 'creating_checkout' || state.order?.status === 'checkout_unknown') await submit(state.order.holdId);
    },
    async cancel() {
      const previous = state.order;
      if (state.mode !== 'sandbox' || previous?.status !== 'pending_payment') return;
      await run('cancelling', async signal => {
        const order = await client.cancel(eventId, previous.id, signal);
        signal.throwIfAborted();
        if (!disposed) accept(order);
      }, code => publish({operation: null, error: code}));
    },
    dispose() {
      disposed = true;
      request?.abort();
      listeners.clear();
    },
  };
}
