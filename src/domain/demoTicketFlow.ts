import type {BuyerTicketOrder} from './buyerOrders.ts';
import type {Locale} from './locale.ts';
import {createDemoTicket, type DemoTicket} from './ticketFulfillment.ts';

type TicketState = Readonly<{ticket: DemoTicket | null; busy: boolean; error: boolean}>;
type Output = (ticket: DemoTicket, signal: AbortSignal) => void | Promise<void>;

/** Fetch through the session-owned API on every operation. This controller adds no payment authority. */
export function createDemoTicketFlow({client, eventId, orderId, locale, onDownload, onPrint}: {
  client: {get: (eventId: string, orderId: string, signal: AbortSignal) => Promise<BuyerTicketOrder>};
  eventId: string;
  orderId: string | null;
  locale: Locale;
  onDownload: Output;
  onPrint: Output;
}) {
  let state: TicketState = {ticket: null, busy: false, error: false};
  let request: AbortController | null = null;
  let disposed = false;
  const listeners = new Set<() => void>();
  function publish(change: Partial<TicketState>) {
    state = {...state, ...change};
    for (const listener of listeners) listener();
  }
  async function run(output?: Output) {
    if (disposed || request) return;
    const current = new AbortController();
    request = current;
    const timeout = setTimeout(() => current.abort(), 15_000);
    publish({ticket: null, busy: true, error: false});
    try {
      if (!orderId) throw new Error('No owned order');
      const order = await client.get(eventId, orderId, current.signal);
      current.signal.throwIfAborted();
      if (disposed || request !== current) return;
      if (order.id.toLowerCase() !== orderId.toLowerCase()) throw new Error('Wrong order');
      const ticket = createDemoTicket(order, eventId, locale);
      if (!ticket) throw new Error('Ticket unavailable');
      publish({ticket});
      if (output) await output(ticket, current.signal);
      current.signal.throwIfAborted();
    } catch {
      if (!disposed && request === current) publish({ticket: null, error: true});
    } finally {
      clearTimeout(timeout);
      if (!disposed && request === current) {
        request = null;
        publish({busy: false});
      }
    }
  }
  function close() {
    request?.abort();
    request = null;
    publish({ticket: null, busy: false, error: false});
  }
  return {
    getState: () => state,
    subscribe(listener: () => void) {listeners.add(listener); return () => {listeners.delete(listener);};},
    open: () => run(),
    download: () => run(onDownload),
    print: () => run(onPrint),
    close,
    dispose() {disposed = true; request?.abort(); request = null; listeners.clear();},
  };
}
