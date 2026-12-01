import {useEffect,useState} from 'react';
import {ArrowRight,Clock3,Eye,Ticket,X} from 'lucide-react';
import type {Seat} from '../data/stadium';
import {ticketPriceMinor,type DemoEvent} from '../data/event';
import type {CartReservationState} from '../domain/cartReservation';
import {errorMessageKey} from '../domain/locale';
import type {TicketTypeBySeat} from '../domain/ticketTypes';
import type {SeatHold} from '../integrations/seatHoldClient';
import {useI18n} from './I18nProvider';
import './basket.css';

type Props={
 event:DemoEvent;seats:Seat[];ticketTypeBySeat:TicketTypeBySeat;message:string;demo:boolean;
 hold:SeatHold|null;state:CartReservationState;locked:boolean;checkoutLocked:boolean;checkoutHasOrder:boolean;
 checkoutAvailable:boolean;sandbox:boolean;onRetry:()=>void;
 onTicketType:(seatId:string,ticketTypeId:string)=>void;onRemove:(id:string)=>void;onClear:()=>void;
 onPreview:(seat:Seat)=>void;onReview:()=>void;
};
type TranslationKey=Parameters<ReturnType<typeof useI18n>['t']>[0];
const errors:Readonly<Record<string,TranslationKey>>={
 cart_conflict:'basket.conflict',
 storage_unavailable:'basket.storageUnavailable',
 held:'hold.error.held',
 unavailable:'hold.error.unavailable',
 catalog_changed:'hold.error.catalog_changed',
 event_closed:'hold.error.event_closed',
 single_seat_gap:'hold.error.single_seat_gap',
 seat_limit:'hold.error.seat_limit',
 invalid_ticket_type:'hold.error.invalid_ticket_type',
 invalid_price:'hold.error.invalid_price',
 companion_requires_bay:'hold.error.companion_requires_bay',
 rate_limited:'hold.error.rate_limited',
 network_error:'hold.error.network_error',
 session_required:'hold.error.session_required',
};
const operationMessages:Record<NonNullable<CartReservationState['operation']>,TranslationKey>={
 add:'basket.adding',remove:'basket.removing',ticket:'basket.changing',clear:'basket.clearing',checking:'basket.checking',
};

function ReservationClock({deadline}:{deadline:string}){
 const {t}=useI18n();
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  const tick=()=>setNow(Date.now());
  tick();
  const interval=window.setInterval(tick,1000);
  return()=>window.clearInterval(interval);
 },[deadline]);
 const remaining=Math.max(0,Math.ceil((Date.parse(deadline)-now)/1000));
 const clock=`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
 return <div className="basket-clock" aria-live="off"><Clock3 size={15} aria-hidden="true"/><span>{t('basket.reserved')}</span><strong>{clock}</strong></div>;
}

export default function Basket({
 event,seats,ticketTypeBySeat,message,demo,hold,state,locked,checkoutLocked,checkoutHasOrder,checkoutAvailable,sandbox,
 onTicketType,onRemove,onClear,onPreview,onReview,onRetry,
}:Props){
 const {t,money,count}=useI18n();
 const prices=new Map(hold?.items.map(item=>[item.seatId,item.priceMinor]));
 const currency=hold?.currency??event.currency;
 const totalMinor=hold?.subtotalMinor??seats.reduce((sum,seat)=>sum+ticketPriceMinor(event,seat,ticketTypeBySeat[seat.id]),0);
 const status=demo?message:state.operation?t(operationMessages[state.operation])
  :state.orderBlocked?t('checkout.locked')
  :state.recovery==='mutation'?t('basket.unconfirmed')
  :state.mode==='unavailable'?t('basket.unavailable')
  :state.recovery==='read'?t('basket.readError')
  :state.error?t(errorMessageKey(errors,state.error,'hold.error.generic'))
  :state.expired?t('basket.expired')
  :message;
 const canRetry=!demo&&!state.operation&&(!!state.recovery||state.mode==='unavailable'||state.orderBlocked)&&
  (!checkoutLocked||state.orderBlocked);
 const paymentMessage=!demo&&seats.length>0&&!checkoutLocked
  ?seats.length<event.selectionPolicy.minSeats?t('basket.minimum',{min:event.selectionPolicy.minSeats})
   :!sandbox?t('basket.paymentUnavailable'):null
  :null;
 function ticketLabel(option:DemoEvent['ticketTypes'][number]){
  if(option.id==='standard'&&option.label==='Normalny')return t('ticket.standard');
  if(option.id==='reduced'&&option.label==='Ulgowy')return t('ticket.reduced');
  if(option.id==='child'&&option.label==='Dziecko')return t('ticket.child');
  return option.label;
 }
 return <section id="basket" tabIndex={-1} className="basket" aria-label={t('basket.ariaLabel')}>
  <div className="basket-heading">
   <Ticket size={20} aria-hidden="true"/>
   <div><h2>{t('basket.heading')} <small>{count(seats.length)} / {count(event.selectionPolicy.maxSeats)}</small></h2>
    {demo&&<p>{t('basket.demoDescription')}</p>}
   </div>
   {hold&&<ReservationClock deadline={hold.expiresAt}/>}
   {seats.length>0&&<button type="button" className="basket-clear" disabled={locked} onClick={onClear}>{t(state.operation==='clear'?'basket.clearing':'basket.clear')}</button>}
  </div>
  <div className={status?"basket-live":"sr-only"} role="status" aria-atomic="true">{status||(!demo&&hold?t('basket.reserved'):'')}</div>
  {canRetry&&<button type="button" className="basket-retry" onClick={onRetry}>{t(state.recovery==='mutation'?'basket.retryEdit':'basket.retry')}</button>}
  {seats.length>0?<ul className="basket-seats">{seats.map(seat=>{
   const typeId=ticketTypeBySeat[seat.id]??event.defaultTicketTypeId;
   return <li key={seat.id}>
    <div>
     <strong>{t('basket.location',{stand:seat.standId.replace(/^Trybuna /,''),sector:seat.sectorId})}</strong>
     <span>{t('basket.seatDetails',{row:seat.row,seat:seat.number,kind:t(`seatKind.${seat.kind}`)})}</span>
     <label>{t('basket.ticketType')}
      <select aria-label={t('basket.ticketTypeForSeat',{seat:seat.number})} disabled={locked} value={typeId} onChange={e=>onTicketType(seat.id,e.target.value)}>
       {!event.ticketTypes.some(option=>option.id===typeId)&&<option value={typeId}>{typeId}</option>}
       {event.ticketTypes.map(option=><option key={option.id} value={option.id}>{ticketLabel(option)}</option>)}
      </select>
     </label>
    </div>
    <b>{money(prices.get(seat.id)??ticketPriceMinor(event,seat,typeId),currency)}</b>
    <button type="button" onClick={()=>onPreview(seat)} aria-label={t('basket.previewSeat',{seat:seat.number,sector:seat.sectorId})}><Eye size={15} aria-hidden="true"/></button>
    <button type="button" disabled={locked} onClick={()=>onRemove(seat.id)} aria-label={t('basket.removeSeat',{seat:seat.number,sector:seat.sectorId})}><X size={15} aria-hidden="true"/></button>
   </li>;
  })}</ul>:<p className="basket-empty">{t(checkoutLocked&&checkoutHasOrder?'basket.inCheckout':'basket.empty')}</p>}
  {seats.length>0&&<div className="basket-bottom">
   <span>{t('basket.total')} <strong>{money(totalMinor,currency)}</strong></span>
   {paymentMessage&&<p className="basket-payment">{paymentMessage}</p>}
   <button type="button" disabled={demo?locked:!checkoutAvailable} onClick={onReview}>
    {t(demo?'basket.review':'checkout.start')} <ArrowRight size={15} aria-hidden="true"/>
   </button>
  </div>}
 </section>;
}
