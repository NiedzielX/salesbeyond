import {useEffect, useId, useRef, useState} from 'react';
import {ArrowRight, Clock3, CreditCard} from 'lucide-react';
import type {Seat} from '../data/stadium';
import type {DemoEvent} from '../data/event';
import type {useCheckout} from './useCheckout';
import type {useLiveHold} from './useLiveHold';
import {useI18n} from './I18nProvider';
import {saveCheckoutPresentation} from '../domain/checkoutPresentation';
import DemoTicketPanel from './DemoTicketPanel';
import './checkoutPanel.css';

type Props = {
  checkout: ReturnType<typeof useCheckout>;
  hold: ReturnType<typeof useLiveHold>;
  event: DemoEvent;
  orderHint: string | null;
  resolve: (id: string) => Seat | null;
  onPreview: (seat: Seat) => void;
};

export default function CheckoutPanel({checkout, hold, event, orderHint, resolve, onPreview}: Props) {
  const {t, money, count, locale} = useI18n();
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  const focusedReturn = useRef<string | null>(null);
  const {mode, order, locked, operation, error, canRetryStart} = checkout.state;
  const holdState = hold.state?.phase === 'active' ? hold.state : null;
  const activeHold = holdState && holdState.hold.id !== order?.holdId ? holdState.hold : null;
  const deadline = order?.status === 'pending_payment' && order.expiresAt ? Date.parse(order.expiresAt) : null;
  const holdDeadline = mode === 'sandbox' && activeHold ? Date.parse(activeHold.expiresAt) : null;
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (deadline === null && holdDeadline === null) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [deadline, holdDeadline]);

  useEffect(() => {
    if (!order || order.id !== orderHint || focusedReturn.current === order.id) return;
    focusedReturn.current = order.id;
    heading.current?.focus({preventScroll: true});
    panel.current?.scrollIntoView({block: 'start', behavior: 'auto'});
  }, [order?.id, orderHint]);

  const canStart = activeHold && !locked &&
    activeHold.items.length > 0 && activeHold.items.every(item => item.ticketTypeId) &&
    Date.parse(activeHold.expiresAt) > now;
  const showRecovery = mode === 'unavailable' && (locked || !!orderHint);
  if (mode === 'disabled' || mode === 'loading' && !orderHint ||
      mode === 'unavailable' && !showRecovery ||
      mode === 'sandbox' && !order && !activeHold && !locked && !error) return null;

  const remaining = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const checkoutUrl = remaining !== null && remaining > 0 ? order?.checkoutUrl : undefined;
  const message = operation === 'starting' ? t('checkout.starting')
    : operation === 'cancelling' ? t('checkout.cancelling')
    : mode === 'loading' || operation === 'restoring' ? t('checkout.restoring')
    : order ? t(`checkout.${order.status}`)
    : mode === 'sandbox' && !locked ? t('checkout.ready') : '';
  const errorMessage = showRecovery ? t('checkout.unavailable')
    : error ? t(canRetryStart ? 'checkout.unconfirmed' : !order && !locked ? 'checkout.rejected' : 'checkout.operationError') : '';

  function start() {
    const state = hold.getState();
    if (state?.phase !== 'active' || state.operation || checkout.isLocked()) return;
    heading.current?.focus({preventScroll: true});
    void checkout.start(state.hold);
  }
  function cancel() {
    heading.current?.focus({preventScroll: true});
    void checkout.cancel();
  }
  function retryStart() {
    heading.current?.focus({preventScroll: true});
    void checkout.retryStart();
  }
  function checkStatus() {
    heading.current?.focus({preventScroll: true});
    void checkout.refresh();
  }

  return <section className="hold-panel checkout-panel" aria-labelledby={titleId} ref={panel}>
    <div className="hold-heading">
      <CreditCard size={22} aria-hidden="true"/>
      <div>
        <span className="small-label">{t('checkout.label')}</span>
        <h2 ref={heading} tabIndex={-1} id={titleId}>{t('checkout.heading')}</h2>
      </div>
    </div>
    <div className="checkout-status" role="status" aria-live="polite" aria-atomic="true">
      {message && <p>{message}</p>}
      {errorMessage && <p className="checkout-error">{errorMessage}</p>}
    </div>
    {remaining !== null && <div className="hold-clock" aria-live="off">
      <Clock3 size={18} aria-hidden="true"/>
      {remaining > 0 ? <>{t('checkout.timer')} <strong>{count(Math.floor(remaining / 60))}:{String(count(remaining % 60)).padStart(2, '0')}</strong></>
        : t('checkout.deadlineReached')}
    </div>}
    {order && <>
      <ul className="hold-items">
        {order.items.map(item => {
          const seat = resolve(item.seatId);
          const type = event.ticketTypes.find(option => option.id === item.ticketTypeId);
          const ticket = type?.id === 'standard' && type.label === 'Normalny' ? t('ticket.standard')
            : type?.id === 'reduced' && type.label === 'Ulgowy' ? t('ticket.reduced')
            : type?.id === 'child' && type.label === 'Dziecko' ? t('ticket.child')
            : type?.label ?? item.ticketTypeId;
          const place = seat ? t('hold.seatDetails', {sector: seat.sectorId, row: seat.row, seat: seat.number}) : item.seatId;
          return <li key={item.seatId}>
            <span>{place} · {ticket}</span>
            <b>{money(item.priceMinor, order.currency)}</b>
            {seat && <button type="button" aria-label={t('hold.previewSeat', {sector: seat.sectorId, row: seat.row, seat: seat.number})}
              onClick={() => onPreview(seat)}>{t('hold.preview')}</button>}
          </li>;
        })}
      </ul>
      <div className="hold-total">{t('checkout.total')} <strong>{money(order.subtotalMinor, order.currency)}</strong></div>
      {order.status === 'paid' && <DemoTicketPanel key={`${event.id}:${order.id}:${locale}`} eventId={event.id} orderId={order.id}/>}
    </>}
    <div className="hold-actions checkout-actions">
      {canStart && <button type="button" className="primary-button" disabled={!!holdState?.operation}
        onClick={start}>{t('checkout.start')}<ArrowRight size={16} aria-hidden="true"/></button>}
      {checkoutUrl && operation !== 'cancelling' && <a className="primary-button" href={checkoutUrl} referrerPolicy="no-referrer" onClick={click => {
        const current = checkout.getState();
        if (current.operation === 'cancelling' || !current.order || current.order.checkoutUrl !== checkoutUrl ||
            deadline === null || deadline <= Date.now()) {
          click.preventDefault();
          return;
        }
        try { saveCheckoutPresentation(window.sessionStorage, current.order, locale, window.location.search); }
        catch { /* The test payment remains available when storage is unavailable. */ }
      }}>
        {t('checkout.open')}<ArrowRight size={16} aria-hidden="true"/>
      </a>}
      {canRetryStart && <button type="button" disabled={!!operation} onClick={retryStart}>{t('checkout.retryStart')}</button>}
      {(locked && mode !== 'loading' || showRecovery || order?.status === 'review_required') &&
        <button type="button" disabled={!!operation} onClick={checkStatus}>{t('checkout.check')}</button>}
      {order?.status === 'pending_payment' && <button type="button" disabled={!!operation} onClick={cancel}>{t('checkout.cancel')}</button>}
    </div>
  </section>;
}
