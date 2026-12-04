import {useCallback, useMemo} from 'react';
import {simulatedPurchaseTicket, type SimulatedPurchase} from '../domain/simulatedPurchase';
import {ticketToSvg} from '../domain/ticketFulfillment';
import TicketDocumentButton from './TicketDocumentButton';
import {useI18n} from './I18nProvider';

export default function SimulatedTicketButton({receipt}: {receipt: SimulatedPurchase}) {
  const {locale} = useI18n();
  const ticket = useMemo(() => simulatedPurchaseTicket(receipt, locale), [receipt, locale]);
  const close = useCallback(() => {}, []);
  const open = useCallback(async () => {}, []);
  const download = useCallback(async () => {
    if (!ticket) return;
    const url = URL.createObjectURL(new Blob([ticketToSvg(ticket)], {type: 'image/svg+xml;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = `beyond-demo-${receipt.id}-${locale}.svg`;
    document.body.append(link);
    try { link.click(); }
    finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }, [ticket, receipt.id, locale]);
  const print = useCallback(async () => {
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    await document.fonts.ready;
    if (document.querySelector('.demo-ticket-portal .demo-ticket-sheet')) window.print();
  }, []);
  if (!ticket) return null;
  return <TicketDocumentButton controller={{ticket, busy: false, error: false, open, download, print, close}}/>;
}
