import {eventCatalog,type DemoEvent} from '../data/event';
import type {EventStatus} from '../domain/seatRules';
import {useI18n} from './I18nProvider';

type Props={event:DemoEvent;status:EventStatus;locked:boolean;holdLocked:boolean;legacyOnly:boolean;onChange:(id:string)=>void};
export default function EventChooser({event,status,locked,holdLocked,legacyOnly,onChange}:Props){
 const {t}=useI18n();
 const title=(value:DemoEvent)=>value.title==='Spotkanie demonstracyjne A'?t('event.demoA'):value.title==='Spotkanie demonstracyjne B'?t('event.demoB'):value.title;
 const date=(value:DemoEvent)=>value.dateLabel==='Termin demo · jesień 2026'?t('event.autumn2026'):value.dateLabel==='Termin demo · wiosna 2027'?t('event.spring2027'):value.dateLabel;
 const label=(value:EventStatus)=>t(value==='open'?'preview.eventOpen':value==='sold-out'?'preview.eventSoldOut':'preview.eventClosed');
 return <>
  <section className="event-chooser" aria-labelledby="event-chooser-title">
   <div className="event-chooser-copy"><span id="event-chooser-title">{t('event.choose')}</span><strong>{title(event)}</strong><small>{date(event)} · {t('event.demoData')}</small></div>
   <div className="event-options" role="radiogroup" aria-label={t('event.ariaLabel')}>
    {eventCatalog.map(option=><button key={option.id} type="button" role="radio" tabIndex={option.id===event.id?0:-1} aria-checked={option.id===event.id} disabled={(locked||legacyOnly)&&option.id!==event.id} title={legacyOnly&&option.id!==event.id?t('event.legacyOnly'):undefined} onClick={()=>onChange(option.id)}>
     <span><i className={option.status==='open'?'open':'closed'}/>{label(option.status)}</span><b>{title(option)}</b><small>{date(option)}</small>
    </button>)}
   </div>
  </section>
  <div className="event-context"><span><i className={status==='open'?'open':'closed'}/>{label(status)}</span><strong>{title(event)}</strong><small>{t('event.catalogPrices')} · {event.currency}</small></div>
  {holdLocked&&<p className="search-empty" role="status">{t('event.releaseToSwitch')}</p>}
 </>;
}
