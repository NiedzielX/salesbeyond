import {useEffect, useRef, useState} from 'react';
import {createCartClient} from '../integrations/cartClient';
import {createCartReservation, initialCartState} from '../domain/cartReservation';

export function useCartReservation(eventId: string, enabled: boolean, hasSeat: (seatId: string) => boolean) {
  const flow = useRef<ReturnType<typeof createCartReservation> | null>(null);
  const [state, setState] = useState(initialCartState);

  useEffect(() => {
    if (!enabled) return;
    let holdStorage: Storage | undefined, attemptStorage: Storage | undefined;
    try { holdStorage = window.localStorage; } catch { /* Ownership is verified by the server. */ }
    try { attemptStorage = window.sessionStorage; } catch { /* The request remains available in memory. */ }
    const cart = createCartReservation({client: createCartClient(), eventId, hasSeat, holdStorage, attemptStorage});
    flow.current = cart;
    const unsubscribe = cart.subscribe(() => setState(cart.getState()));
    void cart.restore();
    const refresh = () => { if (document.visibilityState !== 'hidden') void cart.refresh(); };
    const interval = window.setInterval(refresh, 15_000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
      unsubscribe();
      cart.dispose();
      flow.current = null;
    };
  }, [enabled, eventId, hasSeat]);

  const deadline = state.hold?.expiresAt;
  useEffect(() => {
    if (!enabled || !deadline) return;
    const timer = window.setTimeout(() => flow.current?.expire(), Math.max(0, Date.parse(deadline) - Date.now()));
    return () => clearTimeout(timer);
  }, [enabled, deadline]);

  return {
    state,
    getState: () => flow.current?.getState() ?? state,
    edit: (...args: Parameters<ReturnType<typeof createCartReservation>['edit']>) => flow.current?.edit(...args),
    retry: () => flow.current?.retry(),
    refresh: () => flow.current?.refresh(),
    orderResolved: () => flow.current?.orderResolved(),
  };
}
