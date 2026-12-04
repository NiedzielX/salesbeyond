import {createPortal} from 'react-dom';
import {useCallback, useEffect, useId, useRef, useState} from 'react';
import {ArrowDownToLine, ArrowLeft, Printer, Ticket} from 'lucide-react';
import {useI18n} from './I18nProvider';
import type {DemoTicket} from '../domain/ticketFulfillment';
import './demoTicket.css';

export type TicketDocumentController = {ticket: DemoTicket | null; busy: boolean; error: boolean; open: () => Promise<void>; download: () => Promise<void>; print: () => Promise<void>; close: () => void};
type Props = {controller: TicketDocumentController};

export default function TicketDocumentButton({controller}: Props) {
  const {t} = useI18n();
  const {ticket, busy, error, open, download, print, close} = controller;
  const [shown, setShown] = useState(false);
  const titleId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const dismiss = useCallback(() => {
    close();
    setShown(false);
  }, [close]);

  useEffect(() => () => close(), [close]);

  useEffect(() => {
    if (!shown) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const background = Array.from(document.body.children)
      .filter((child): child is HTMLElement => child instanceof HTMLElement && !child.classList.contains('demo-ticket-portal'))
      .map(element => [element, element.inert] as const);
    document.body.style.overflow = 'hidden';
    for (const [element] of background) element.inert = true;
    return () => {
      document.body.style.overflow = previousOverflow;
      for (const [element, wasInert] of background) element.inert = wasInert;
      if (opener?.isConnected) opener.focus({preventScroll: true});
    };
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    heading.current?.focus({preventScroll: true});
    const trap = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismiss();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex="0"]',
      ) ?? []).filter(item => item.offsetParent !== null);
      const first = items[0];
      const last = items[items.length - 1];
      const unlistedFocus = !items.some(item => item === document.activeElement);
      if (event.shiftKey && (document.activeElement === first || unlistedFocus)) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || unlistedFocus)) {
        event.preventDefault(); first?.focus();
      }
    };
    document.addEventListener('keydown', trap);
    return () => document.removeEventListener('keydown', trap);
  }, [shown, dismiss]);

  async function showTicket() {
    setShown(true);
    await open();
  }

  return <>
    <button ref={trigger} type="button" className="demo-ticket-entry" onClick={() => void showTicket()}>
      <Ticket size={17} aria-hidden="true"/>{t('demoTicket.open')}
    </button>
    {shown && createPortal(<div className="demo-ticket-portal">
      <div className="demo-ticket-backdrop" aria-hidden="true"/>
      <section ref={dialog} className="demo-ticket-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="demo-ticket-dialog-header">
          <div>
            <span className="demo-ticket-eyebrow">SalesBeyond · {t('demoTicket.eyebrow')}</span>
            <h2 id={titleId} ref={heading} tabIndex={-1}>{t('demoTicket.title')}</h2>
          </div>
          <button className="demo-ticket-back" type="button" onClick={dismiss}>
            <ArrowLeft size={16} aria-hidden="true"/>{t('demoTicket.back')}
          </button>
        </header>

        {error && <div className="demo-ticket-error" role="alert">
          <p>{t('demoTicket.error')}</p>
          <button type="button" disabled={busy} onClick={() => void open()}>{t('demoTicket.retry')}</button>
        </div>}
        {!ticket && !error && !busy && <div className="demo-ticket-error">
          <p>{t('demoTicket.error')}</p>
          <button type="button" onClick={() => void open()}>{t('demoTicket.retry')}</button>
        </div>}

        {ticket && <>
          <article className="demo-ticket-sheet" aria-label={t('demoTicket.title')}>
            <div className="demo-ticket-brand">
              <span className="demo-ticket-brand-mark" aria-hidden="true">B</span>
              <span>BEYOND</span>
            </div>
            <p className="demo-ticket-warning">{ticket.warning}</p>
            <div className="demo-ticket-event">
              <p className="demo-ticket-eyebrow">{t('demoTicket.event')}</p>
              <h3>{ticket.title}</h3>
              <p>{ticket.dateLabel}</p>
            </div>
            <div className="demo-ticket-rule" aria-hidden="true"/>
            <ul className="demo-ticket-items">
              {ticket.items.map((item, index) => <li key={`${item.place}-${index}`}>
                <span className="demo-ticket-seat"><strong>{item.place}</strong><span>{item.ticketType}</span></span>
                <strong className="demo-ticket-amount">{item.amount}</strong>
              </li>)}
            </ul>
            <div className="demo-ticket-total"><span>{t('demoTicket.total')}</span><strong>{ticket.total}</strong></div>
            <footer className="demo-ticket-footnote">{t('demoTicket.footer')}</footer>
          </article>
          <div className="demo-ticket-actions">
            <button type="button" disabled={busy} onClick={() => void download()}>
              <ArrowDownToLine size={17} aria-hidden="true"/>{t('demoTicket.download')}
            </button>
            <button type="button" disabled={busy} onClick={() => void print()}>
              <Printer size={17} aria-hidden="true"/>{t('demoTicket.print')}
            </button>
          </div>
        </>}
        {busy && <p className="demo-ticket-loading" role="status">{t('demoTicket.loading')}</p>}
      </section>
    </div>, document.body)}
  </>;
}
