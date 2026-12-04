import {Check,Ticket} from 'lucide-react';
import type {Seat} from '../data/stadium';
import {useI18n} from './I18nProvider';
export type PreviewAvailability='own'|'held'|'availableLive'|'availableDemo'|'unavailable';
type Props={seat:Seat;surface:'map'|'3d';unavailable:boolean;live:boolean;currency:string;priceMinor:number;availability:PreviewAvailability;image:string|null;hidePrice?:boolean};
export default function SeatPreviewCard({seat,surface,unavailable,live,currency,priceMinor,availability,image,hidePrice=false}:Props){
 const {t,money}=useI18n();
 return <>
  <div className="panel-eyebrow">{t('preview.eyebrow')}</div>
  <h2>{t('preview.titleFirst')}{' '}<br/>{t('preview.titleSecond')}</h2>
  <p className="panel-description">{t(surface==='map'?'preview.mapDescription':unavailable?'preview.unavailableDescription':'preview.description')}</p>
  <div className="ticket">
   <div className="ticket-head"><Ticket size={20}/><span>{t('preview.yourSeat')} <small>{t('preview.demo')}</small></span><Check size={16}/></div>
   {image&&<figure className="ticket-preview"><img src={image} alt={t('preview.imageAlt',{sector:seat.sectorId,row:seat.row,seat:seat.number})}/><figcaption>{t('preview.imageCaption')}</figcaption></figure>}
   <strong>{t('browse.standName',{stand:seat.standId.replace(/^Trybuna /,'')})}</strong><div className="ticket-availability">{t(`preview.${availability}`)}</div>
   <div className="ticket-data"><div><small>{t('preview.sector')}</small><b>{seat.sectorId}</b></div><div><small>{t('preview.row')}</small><b>{String(seat.row).padStart(2,'0')}</b></div><div><small>{t('preview.seat')}</small><b>{String(seat.number).padStart(2,'0')}</b></div></div>
   {!hidePrice&&<div className="ticket-price"><span>{t(live?'preview.livePrice':'preview.demoPrice')}</span><strong>{money(priceMinor,currency)}</strong></div>}
  </div>
 </>;
}
