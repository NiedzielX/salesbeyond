import {useEffect,useId,useRef,useState} from 'react';
import {Clock3,ShieldCheck,RefreshCw} from 'lucide-react';
import type {Seat} from '../data/stadium';
import type {useLiveHold} from './useLiveHold';
import type {DemoEvent} from '../data/event';
import {ticketSelectionItems,type TicketTypeBySeat} from '../domain/ticketTypes';
import {useI18n} from './I18nProvider';
import {errorMessageKey} from '../domain/locale';
type Props={service:ReturnType<typeof useLiveHold>;event:DemoEvent;seats:readonly Seat[];ticketTypeBySeat:TicketTypeBySeat;avoidSingle:boolean;onPreview:(seat:Seat)=>void;resolve:(id:string)=>Seat|null;checkoutLocked:boolean;transferred:boolean};
type TranslationKey = Parameters<ReturnType<typeof useI18n>['t']>[0];
const errorMessages: Readonly<Record<string,TranslationKey>> = {
  backend_not_configured:'hold.error.backend_not_configured',backend_unavailable:'hold.error.backend_unavailable',session_required:'hold.error.session_required',
  invalid_request:'hold.error.invalid_request',not_found:'hold.error.not_found',event_closed:'hold.error.event_closed',catalog_changed:'hold.error.catalog_changed',
  seat_limit:'hold.error.seat_limit',active_hold_exists:'hold.error.active_hold_exists',held:'hold.error.held',unavailable:'hold.error.unavailable',
  single_seat_gap:'hold.error.single_seat_gap',idempotency_key_reused:'hold.error.idempotency_key_reused',rate_limited:'hold.error.rate_limited',
  origin_not_allowed:'hold.error.origin_not_allowed',invalid_response:'hold.error.invalid_response',network_error:'hold.error.network_error',
  quote_expired:'hold.error.quote_expired',quote_consumed:'hold.error.quote_consumed',below_minimum:'hold.error.below_minimum',invalid_ticket_type:'hold.error.invalid_ticket_type',invalid_price:'hold.error.invalid_price',companion_requires_bay:'hold.error.companion_requires_bay',
};
export default function LiveHoldPanel({service,event,seats,ticketTypeBySeat,avoidSingle,onPreview,resolve,checkoutLocked,transferred}:Props){
 const {t,money,count}=useI18n();
 const titleId=useId(),{mode,state}=service;
 const [now,setNow]=useState(Date.now);
 const refresh=useRef(service.refresh);refresh.current=service.refresh;
 const expires=state?.phase==='active'&&!transferred?state.hold.expiresAt:null;
 useEffect(()=>{if(!expires)return;let checked=false;const tick=()=>{const time=Date.now();setNow(time);if(!checked&&Date.parse(expires)<=time){checked=true;void refresh.current();}};tick();const timer=window.setInterval(tick,1000);return()=>clearInterval(timer);},[expires]);
 if(mode==='demo'||transferred)return null;
 if(mode!=='service')return <section className="hold-panel hold-neutral" aria-label={t('hold.neutralAria')}><p role="status">{mode==='loading'?t('hold.loadingService'):t('hold.serviceUnavailable')}</p></section>;
 if(!state)return null;
 const hold='hold' in state?state.hold:null;
 const quote='quote' in state?state.quote:null;
 const error='error' in state?state.error:null;
 const selection=ticketSelectionItems(event,seats,ticketTypeBySeat);
 const selectionKey=selection.map(item=>`${item.seatId}:${item.ticketTypeId}`).sort().join('|');
 const currentQuote=quote&&quote.items.map(s=>`${s.seatId}:${s.ticketTypeId??''}`).sort().join('|')===selectionKey&&!!quote.avoidSingle===avoidSingle;
 const remaining=hold?Math.max(0,Math.ceil((Date.parse(hold.expiresAt)-now)/1000)):0;
 const active=state.phase==='active'&&remaining>0;
 const pending=['quoting','creating','restoring'].includes(state.phase)||state.phase==='active'&&!!state.operation;
 const ambiguous=state.phase==='create-unknown'||state.phase==='restore-unknown';
 const terminalMessage=state.phase==='terminal'?state.hold.status==='released'?t('hold.released'):t('hold.expired'):'';
 const rows=hold?.items??(currentQuote?quote?.items:null);
 const currency=hold?.currency??quote?.currency??event.currency;
 return <section className={`hold-panel ${active?'hold-active':''}`} aria-labelledby={titleId}>
  <div className="hold-heading"><ShieldCheck size={22}/><div><span className="small-label">{t('hold.demoEventLabel')}</span><h2 id={titleId}>{active?(state.phase==='active'&&state.source==='recovered'?t('hold.headingRecovered'):t('hold.headingActive')):state.phase==='terminal'?t('hold.headingTerminal'):t('hold.headingConfirm')}</h2></div></div>
  <p>{t(active?'hold.descriptionActive':'hold.descriptionConfirm')}</p>
  {hold&&<div className="hold-clock" aria-live="off"><Clock3 size={18}/>{active?<>{t('hold.remaining')} <strong>{count(Math.floor(remaining/60))}:{String(count(remaining%60)).padStart(2,'0')}</strong></>:hold.status==='released'?t('hold.released'):t('hold.expired')}</div>}
  {rows&&<ul className="hold-items">{rows.map(item=>{
    const seat=resolve(item.seatId);
    const type=item.ticketTypeId?event.ticketTypes.find(ticketType=>ticketType.id===item.ticketTypeId)??null:null;
    const typeName=!item.ticketTypeId?t('hold.legacySeat'):item.ticketTypeId==='standard'&&type?.label==='Normalny'?t('ticket.standard'):item.ticketTypeId==='reduced'&&type?.label==='Ulgowy'?t('ticket.reduced'):item.ticketTypeId==='child'&&type?.label==='Dziecko'?t('ticket.child'):type?.label??item.ticketTypeId;
    const seatName=seat?t('hold.seatDetails',{sector:seat.sectorId,row:seat.row,seat:seat.number}):item.seatId;
    return <li key={item.seatId}><span>{seatName} · {typeName}</span><b>{money(item.priceMinor,currency)}</b>{seat&&<button aria-label={t('hold.previewSeat',{sector:seat.sectorId,row:seat.row,seat:seat.number})} onClick={()=>onPreview(seat)}>{t('hold.preview')}</button>}</li>;
  })}</ul>}
  {(hold||currentQuote)&&<div className="hold-total">{t('hold.totalLabel')} <strong>{money(hold?.subtotalMinor??quote!.subtotalMinor,currency)}</strong></div>}
  <div className="hold-status" role="status" aria-live="polite">{pending?(state.phase==='quoting'?t('hold.pendingQuote'):state.phase==='creating'?t('hold.pendingCreate'):state.phase==='active'&&state.operation==='releasing'?t('hold.pendingRelease'):t('hold.pendingRefresh')):ambiguous?t('hold.ambiguous'):error?t(errorMessageKey(errorMessages,error.code,'hold.error.generic')):state.phase==='quoted'&&currentQuote?t('hold.quotedReady'):terminalMessage}</div>
  {!checkoutLocked&&<div className="hold-actions">
   {ambiguous?<button className="primary-button" onClick={()=>void service.retry()}><RefreshCw size={16}/> {t('hold.retryOperation')}</button>:state.phase==='active'?<><button disabled={!!state.operation} onClick={()=>void service.refresh()}>{t('hold.refresh')}</button><button disabled={!!state.operation} onClick={()=>void service.release()}>{t('hold.release')}</button></>:<><button disabled={pending||!seats.length||seats.length<event.selectionPolicy.minSeats} onClick={()=>void service.quote(selection,avoidSingle)}>{currentQuote?t('hold.checkAgain'):t('hold.checkAvailability')}</button>{seats.length>0&&seats.length<event.selectionPolicy.minSeats&&<span className="hold-policy-note">{t('hold.policyMinimum',{count:event.selectionPolicy.minSeats})}</span>}{state.phase==='quoted'&&currentQuote&&<button className="primary-button" onClick={()=>void service.create()}>{t('hold.confirm')}</button>}</>}
  </div>}
  <small className="hold-disclaimer">{t('hold.disclaimer')}</small>
 </section>;
}
