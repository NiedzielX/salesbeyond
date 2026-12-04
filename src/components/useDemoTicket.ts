import {useCallback, useEffect, useRef, useState} from 'react';
import {createDemoTicketFlow} from '../domain/demoTicketFlow.ts';
import {ticketToSvg} from '../domain/ticketFulfillment.ts';
import type {Locale} from '../domain/locale.ts';
import {createBuyerOrdersClient} from '../integrations/buyerOrdersClient.ts';

export function useDemoTicket(eventId: string, orderId: string | null, locale: Locale) {
  const flow = useRef<ReturnType<typeof createDemoTicketFlow> | null>(null);
  const [snapshot, setSnapshot] = useState<{
    eventId: string; orderId: string | null; locale: Locale;
    state: ReturnType<ReturnType<typeof createDemoTicketFlow>['getState']>;
  } | null>(null);

  useEffect(() => {
    const controller = createDemoTicketFlow({
      client: createBuyerOrdersClient(), eventId, orderId, locale,
      onDownload(ticket, signal) {
        signal.throwIfAborted();
        const url = URL.createObjectURL(new Blob([ticketToSvg(ticket)], {type: 'image/svg+xml;charset=utf-8'}));
        const link = document.createElement('a');
        link.href = url;
        link.download = `beyond-demo-${ticket.locale}.svg`;
        document.body.append(link);
        try { link.click(); }
        finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
      },
      async onPrint(_ticket, signal) {
        // Let React commit the freshly authorized document before entering print media.
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        await document.fonts.ready;
        signal.throwIfAborted();
        window.print();
      },
    });
    flow.current = controller;
    const publish = () => setSnapshot({eventId, orderId, locale, state: controller.getState()});
    const unsubscribe = controller.subscribe(publish);
    publish();
    return () => {
      unsubscribe();
      controller.dispose();
      if (flow.current === controller) flow.current = null;
    };
  }, [eventId, orderId, locale]);

  const state = snapshot?.eventId === eventId && snapshot.orderId === orderId && snapshot.locale === locale
    ? snapshot.state : {ticket: null, busy: false, error: false};
  const open = useCallback(async () => { await flow.current?.open(); }, []);
  const download = useCallback(async () => { await flow.current?.download(); }, []);
  const print = useCallback(async () => { await flow.current?.print(); }, []);
  const close = useCallback(() => { flow.current?.close(); }, []);
  return {...state, open, download, print, close};
}
