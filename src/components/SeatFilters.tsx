import {SlidersHorizontal,RotateCcw} from 'lucide-react';
import {defaultSeatFilters,type SeatFilters as Filters} from '../domain/seatSearch';
import {useI18n} from './I18nProvider';
type Props={liveScope?:boolean;filters:Filters;matching:number;total:number;scope:string;currency?:string;onChange:(filters:Filters)=>void;avoidSingles:boolean;onAvoidSingles:(value:boolean)=>void;selectionLocked?:boolean};
export default function SeatFilters({filters,matching,total,scope,currency='PLN',onChange,avoidSingles,onAvoidSingles,liveScope=false,selectionLocked=false}:Props){
 const {t,money,count}=useI18n();
 return <section className="seat-filters" aria-label={t('filters.ariaLabel')}>
  <div className="filter-heading"><SlidersHorizontal size={18}/><div><strong>{t('filters.heading')}</strong><span>{t(liveScope?'filters.scopeLive':'filters.scopeCatalog',{scope})}</span></div></div>
  <label className="price-filter">{t('filters.pricePerPerson')}<select value={filters.maxPrice} onChange={e=>onChange({...filters,maxPrice:Number(e.target.value)})}><option value={0}>{t('filters.anyPrice')}</option>{[65,75,85,95].map(price=><option key={price} value={price}>{t('filters.upTo',{amount:money(price*100,currency)})}</option>)}</select></label>
  <label className="available-filter"><input type="checkbox" checked={filters.availableOnly} onChange={e=>onChange({...filters,availableOnly:e.target.checked})}/>{t('filters.availableOnly')}</label>
  <label className="available-filter"><input type="checkbox" checked={filters.accessibleOnly} onChange={e=>onChange({...filters,accessibleOnly:e.target.checked})}/>{t('filters.accessibleOnly')}</label>
  <label className="available-filter" title={t('filters.avoidSinglesTitle')}><input type="checkbox" checked={avoidSingles} disabled={selectionLocked} onChange={e=>onAvoidSingles(e.target.checked)}/>{t('filters.avoidSingles')}</label>
  <div className="filter-count" role="status"><strong>{count(matching)}</strong><span>{t('filters.matchingDescription',{total:count(total)})}</span></div>
  <button className="filter-reset" aria-label={t('filters.resetAria')} disabled={filters.maxPrice===defaultSeatFilters.maxPrice&&filters.availableOnly===defaultSeatFilters.availableOnly&&filters.accessibleOnly===defaultSeatFilters.accessibleOnly} onClick={()=>onChange({...defaultSeatFilters})}><RotateCcw size={15}/><span>{t('filters.reset')}</span></button>
 </section>;
}
