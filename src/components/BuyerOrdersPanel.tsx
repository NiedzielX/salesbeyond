import {useEffect, useRef, useState} from 'react';
import {ChevronDown, ChevronUp, Clock3, RefreshCw} from 'lucide-react';
import type {BuyerOrderSummary} from '../domain/buyerOrders.ts';
import {createBuyerOrdersFlow} from '../domain/buyerOrdersFlow.ts';
import type {DemoEvent} from '../data/event.ts';
import {createBuyerOrdersClient} from '../integrations/buyerOrdersClient.ts';
import {useI18n} from './I18nProvider.tsx';
import DemoTicketPanel from './DemoTicketPanel.tsx';
import './buyerOrders.css';

type Props = {
  event: DemoEvent;
  canResumeOrderId: string | null;
  resumeBusy: boolean;
  onResume: (orderId: string) => Promise<boolean>;
};

function formattedDate(createdAt: string, locale: string) {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? createdAt : new Intl.DateTimeFormat(locale, {dateStyle: 'medium', timeStyle: 'short'}).format(date);
}

function OrderCard({order, eventId, canResume, resumeBusy, onResume}: {order: BuyerOrderSummary; eventId: string; canResume: boolean; resumeBusy: boolean; onResume: (id: string) => Promise<boolean>}) {
  const {t, locale, money, count} = useI18n();
  const [resuming, setResuming] = useState(false);
  const [resumeFailed, setResumeFailed] = useState(false);
  async function resume() {
    if (resuming || resumeBusy || !canResume || order.status !== 'pending_payment') return;
    setResuming(true); setResumeFailed(false);
    try { if (!await onResume(order.id)) setResumeFailed(true); }
    catch { setResumeFailed(true); }
    finally { setResuming(false); }
  }
  return <li className="buyer-orders-card">
    <div className="buyer-orders-card-main">
      <div className="buyer-orders-card-heading">
        <strong>{money(order.subtotalMinor, order.currency)}</strong>
        <span className={`buyer-orders-status buyer-orders-status-${order.status}`}>{t(`buyerOrders.status.${order.status}`)}</span>
      </div>
      <p className="buyer-orders-meta"><Clock3 size={14} aria-hidden="true"/><span>{t('buyerOrders.created')}: <time dateTime={order.createdAt}>{formattedDate(order.createdAt, locale)}</time></span></p>
      <p className="buyer-orders-read-status"><span>{t('buyerOrders.lastReadStatus')}:</span> {t(`buyerOrders.status.${order.status}`)}</p>
      <p className="buyer-orders-count">{t('buyerOrders.items', {count: count(order.itemCount)})}</p>
    </div>
    <div className="buyer-orders-card-actions">
      {order.status === 'paid' && <DemoTicketPanel key={`${eventId}:${order.id}`} eventId={eventId} orderId={order.id}/>}
      {canResume && order.status === 'pending_payment' && <button className="buyer-orders-action" type="button" aria-disabled={resuming || resumeBusy} onClick={() => void resume()}>
        <RefreshCw size={15} aria-hidden="true"/>{resuming || resumeBusy ? t('buyerOrders.resumeWorking') : t('buyerOrders.resume')}
      </button>}
    </div>
    {resumeFailed && <p className="buyer-orders-resume-error" role="status">{t('buyerOrders.resumeFailed')}</p>}
  </li>;
}

export default function BuyerOrdersPanel({event, canResumeOrderId, resumeBusy, onResume}: Props) {
  const {t} = useI18n();
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [flow] = useState(() => createBuyerOrdersFlow(createBuyerOrdersClient(), event.id));
  const [snapshot, setSnapshot] = useState(() => ({eventId: flow.getState().eventId, state: flow.getState()}));
  const state = snapshot.eventId === event.id ? snapshot.state : {eventId: event.id, orders: [], nextCursor: null, loading: false, loadingMore: false, error: false};

  useEffect(() => {
    const publish = () => setSnapshot({eventId: flow.getState().eventId, state: flow.getState()});
    const unsubscribe = flow.subscribe(publish);
    publish();
    return () => {unsubscribe(); flow.dispose();};
  }, [flow]);

  useEffect(() => {
    flow.setEvent(event.id);
    if (expanded) flow.refresh();
  }, [event.id, expanded, flow]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target;
      if (!(target instanceof Element) || !target.closest('.buyer-orders-panel')) return;
      event.preventDefault();
      setExpanded(false);
      trigger.current?.focus({preventScroll: true});
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  function toggle() {
    const next = !expanded;
    setExpanded(next);
  }

  return <section className="buyer-orders-panel" aria-label={t('buyerOrders.title')}>
    <button ref={trigger} className="buyer-orders-trigger" type="button" aria-expanded={expanded} aria-controls="buyer-orders-content" onClick={toggle}>
      <span>{t('buyerOrders.trigger')}</span>{expanded ? <ChevronUp size={18} aria-hidden="true"/> : <ChevronDown size={18} aria-hidden="true"/>}
    </button>
    {expanded && <div id="buyer-orders-content" className="buyer-orders-content">
      <div className="buyer-orders-content-heading">
        <div><h2>{t('buyerOrders.title')}</h2><p>{t('buyerOrders.browserHint')}</p></div>
        <button className="buyer-orders-refresh" type="button" disabled={state.loading || state.loadingMore} onClick={() => flow.refresh()}>
          <RefreshCw size={15} aria-hidden="true"/>{t('buyerOrders.refresh')}
        </button>
      </div>
      {state.loading && <p className="buyer-orders-message" role="status">{t('buyerOrders.loading')}</p>}
      {state.error && <div className="buyer-orders-message buyer-orders-error" role="alert"><p>{t('buyerOrders.error')}</p><button className="buyer-orders-action" type="button" onClick={() => flow.refresh()}>{t('buyerOrders.retry')}</button></div>}
      {!state.loading && !state.error && state.orders.length === 0 && <p className="buyer-orders-message">{t('buyerOrders.empty')}</p>}
      {state.orders.length > 0 && <ol className="buyer-orders-list">
        {state.orders.map(order => <OrderCard key={order.id} order={order} eventId={event.id} canResume={canResumeOrderId === order.id} resumeBusy={resumeBusy} onResume={onResume}/ >)}
      </ol>}
      {state.loadingMore && <p className="buyer-orders-message" role="status">{t('buyerOrders.loadingMore')}</p>}
      {state.nextCursor && !state.error && <button className="buyer-orders-more" type="button" disabled={state.loading || state.loadingMore} onClick={() => flow.loadMore()}>
        {state.loadingMore ? t('buyerOrders.loadingMore') : t('buyerOrders.more')}
      </button>}
    </div>}
  </section>;
}
