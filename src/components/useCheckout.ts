import {useEffect, useRef, useState} from 'react';
import {createCheckoutFlow, type CheckoutState} from '../domain/checkoutFlow.ts';
import {createCheckoutClient} from '../integrations/checkoutClient.ts';

const POLL_INTERVAL_MS = 8_000;
const MAX_POLLS = 240;

export function useCheckout(eventId: string, enabled: boolean, orderHint: string | null) {
  const flow = useRef<ReturnType<typeof createCheckoutFlow> | null>(null);
  const [state, setState] = useState<CheckoutState>({
    mode: enabled ? 'loading' : 'disabled', order: null, operation: null,
    error: null, locked: enabled, canRetryStart: false,
  });

  useEffect(() => {
    if (!enabled) return;
    let storage: Storage | undefined;
    try { storage = window.localStorage; }
    catch { /* Same-origin session discovery does not require local persistence. */ }
    const checkout = createCheckoutFlow({
      client: createCheckoutClient(), eventId, orderHint, storage,
    });
    flow.current = checkout;
    const unsubscribe = checkout.subscribe(() => setState(checkout.getState()));
    void checkout.restore();
    return () => {
      unsubscribe();
      checkout.dispose();
      flow.current = null;
    };
  }, [enabled, eventId, orderHint]);

  const polling = enabled && state.mode === 'sandbox' && state.locked;
  useEffect(() => {
    if (!polling) return;
    let remaining = MAX_POLLS;
    const poll = () => {
      const checkout = flow.current;
      if (!checkout || checkout.getState().operation || remaining <= 0) return;
      remaining--;
      void checkout.refresh();
    };
    const interval = window.setInterval(() => {
      poll();
      if (remaining <= 0) window.clearInterval(interval);
    }, POLL_INTERVAL_MS);
    window.addEventListener('focus', poll);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', poll);
    };
  }, [polling, eventId, state.order?.id]);

  return {
    state,
    getState: () => flow.current?.getState() ?? state,
    isLocked: () => flow.current?.getState().locked ?? state.locked,
    start: (...args: Parameters<ReturnType<typeof createCheckoutFlow>['start']>) => flow.current?.start(...args),
    retryStart: () => flow.current?.retryStart(),
    refresh: () => flow.current?.refresh(),
    discoverCurrent: () => flow.current?.discoverCurrent(),
    refreshPendingOrder: (...args: Parameters<ReturnType<typeof createCheckoutFlow>['refreshPendingOrder']>) => flow.current?.refreshPendingOrder(...args),
    cancel: () => flow.current?.cancel(),
  };
}
