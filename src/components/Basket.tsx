import {Eye,X,Ticket,ArrowRight} from 'lucide-react';
import type {Seat} from '../data/stadium';
import {resolveTicketType,ticketPriceMinor,type DemoEvent} from '../data/event';
import type {TicketTypeBySeat} from '../domain/ticketTypes';
import {useI18n} from './I18nProvider';
type Props={event:DemoEvent;seats:Seat[];ticketTypeBySeat:TicketTypeBySeat;message:string;onTicketType:(seatId:string,ticketTypeId:string)=>void;onRemove:(id:string)=>void;onClear:()=>void;onPreview:(seat:Seat)=>void;onReview:()=>void;locked?:boolean;live?:boolean};
type TranslationKey = Parameters<ReturnType<typeof useI18n>['t']>[0];
const seatKindKeys: Record<Seat['kind'], TranslationKey> = {
  seat: 'seatKind.seat',
  wheelchair_bay: 'seatKind.wheelchair_bay',
  companion_seat: 'seatKind.companion_seat',
};
export default function Basket({event,seats,ticketTypeBySeat,message,onTicketType,onRemove,onClear,onPreview,onReview,locked=false,live=false}:Props){
 const {t,money,count}=useI18n();
 const totalMinor=seats.reduce((sum,seat)=>sum+ticketPriceMinor(event,seat,ticketTypeBySeat[seat.id]),0);
 return <section className="basket" aria-label={t('basket.ariaLabel')}>
 <div className="basket-heading"><Ticket size={20}/><div><h2>{t('basket.heading')} <small>{count(seats.length)} / {count(event.selectionPolicy.maxSeats)}</small></h2><p>{t(live?'basket.liveDescription':'basket.demoDescription')}</p></div>{seats.length>0&&<button className="basket-clear" disabled={locked} onClick={onClear}>{t('basket.clear')}</button>}</div>
 <div className="basket-live" role="status">{message}</div>
 {seats.length?<ul className="basket-seats">{seats.map(seat=>{
  const ticketType=resolveTicketType(event,ticketTypeBySeat[seat.id]);
  const remove=()=>{onRemove(seat.id);if(event.selectionPolicy.companionPolicy==='requires_pair'&&seat.kind==='wheelchair_bay'&&seat.pairedSeatId&&seats.some(item=>item.id===seat.pairedSeatId))onRemove(seat.pairedSeatId);};
  return <li key={seat.id}><div><strong>{t('basket.location',{stand:seat.standId.replace(/^Trybuna /,''),sector:seat.sectorId})}</strong><span>{t('basket.seatDetails',{row:seat.row,seat:seat.number,kind:t(seatKindKeys[seat.kind])})}</span><label>{t('basket.ticketType')}<select aria-label={t('basket.ticketTypeForSeat',{seat:seat.number})} disabled={locked} value={ticketType.id} onChange={e=>onTicketType(seat.id,e.target.value)}>{event.ticketTypes.map(option=><option key={option.id} value={option.id}>{option.id==='standard'&&option.label==='Normalny'?t('ticket.standard'):option.id==='reduced'&&option.label==='Ulgowy'?t('ticket.reduced'):option.id==='child'&&option.label==='Dziecko'?t('ticket.child'):option.label}</option>)}</select></label></div><b>{money(ticketPriceMinor(event,seat,ticketType.id),event.currency)}</b><button onClick={()=>onPreview(seat)} aria-label={t('basket.previewSeat',{seat:seat.number,sector:seat.sectorId})}><Eye size={15}/></button><button disabled={locked} onClick={remove} aria-label={t('basket.removeSeat',{seat:seat.number,sector:seat.sectorId})}><X size={15}/></button></li>;
 })}</ul>:<p className="basket-empty">{t('basket.empty')}</p>}
 <div className="basket-bottom"><span>{t('basket.total')} <strong>{money(totalMinor,event.currency)}</strong></span><button disabled={!seats.length} onClick={onReview}>{t('basket.review')} <ArrowRight size={15}/></button></div>
 </section>}
