import {ArrowRight,ArrowUpRight,Check,Layers3,MousePointer2} from 'lucide-react';
import {stands,type Seat,type SectorDefinition} from '../data/stadium';
import {matchesSeat,type SeatFilters} from '../domain/seatSearch';
import {seatGridTarget} from '../domain/seatGridNavigation';
import {useI18n} from './I18nProvider';

type Props={
 sector:string|null;unavailable:boolean;legacyOnly:boolean;surface:'map'|'3d';currency:string;
 activeStand:number;visibleSectors:SectorDefinition[];totalMatches:number;
 summaryById:ReadonlyMap<string,{matching:number;minPrice:number|null}>;
 row:number;availableRows:number[];visibleSeats:Seat[];chosen:ReadonlySet<string>;tabSeatId:string|undefined;
 filters:SeatFilters;canSelect:boolean;startingPrice:number;
 onStand:(stand:number)=>void;onSector:(sector:string)=>void;onOverview:()=>void;
 onRow:(row:number,force?:boolean)=>void;onSeat:(seat:Seat)=>void;
};
export default function SeatBrowser(p:Props){
 const {t,count,money,locale}=useI18n();
 const price=(value:number)=>money(Math.round(value*100),p.currency);
 const standName=(name:string)=>t('browse.standName',{stand:name.replace(/^Trybuna /,'')});
 return <>
  <div className="panel-eyebrow">{t('browse.eyebrow')}</div>
  <h2>{t(p.sector?'browse.sectorTitle':'browse.overviewTitle')}</h2>
  <p className="panel-description">{t(p.unavailable?'browse.fallbackDescription':p.sector?'browse.sectorDescription':'browse.overviewDescription')}</p>
  <label className="field-label" htmlFor="stand">{t('browse.stand')} <span>{t('browse.standCount',{count:p.legacyOnly?1:4})}</span></label>
  <div className="stand-field"><span className="stand-icon"><Layers3 size={18}/></span><div>
   <select id="stand" value={p.activeStand} onChange={e=>p.onStand(Number(e.target.value))}>
    <option value={-1}>{t('browse.allStands')}</option>{stands.filter(s=>!p.legacyOnly||s.side===0).map(s=><option key={s.side} value={s.side}>{standName(s.name)}</option>)}
   </select><small>{t('browse.blocksMatches',{blocks:count(p.visibleSectors.length),count:count(p.totalMatches)})}</small>
  </div><Check size={15}/></div>
  {!p.sector?<>
   <div className="field-label sector-field-label">{t('browse.chooseSector')} <span>{t('browse.blocks',{count:count(p.visibleSectors.length)})}</span></div>
   {p.totalMatches===0&&<p className="search-empty" role="status">{t('browse.noResults')}</p>}
   <div className="sector-list">{p.visibleSectors.map(s=>{
    const summary=p.summaryById.get(s.id);
    return <button key={s.id} className={summary?.matching===0?'no-matches':''} onClick={()=>p.onSector(s.id)}>
     <span className="sector-number">{s.id}</span><span className="sector-copy"><b>{locale==='pl'?s.name:t('browse.block',{sector:s.id})}</b><small>{summary?.matching?t('browse.matchesFrom',{count:count(summary.matching),price:price(summary.minPrice!)}):t('browse.noMatches')}</small></span><ArrowUpRight size={17}/>
    </button>;
   })}</div>
   {!p.unavailable&&<div className="panel-tip"><MousePointer2 size={16}/><span>{t('browse.sectorTip')}</span></div>}
  </>:<>
   <div className="sector-selected"><span>{t('browse.sector')} <b>{p.sector}</b></span><button onClick={p.onOverview}>{t('browse.change')} <ArrowUpRight size={12}/></button></div>
   <label className="field-label" htmlFor="row">{t('browse.row')} <span>{String(p.row).padStart(2,'0')} / {p.availableRows.at(-1)}</span></label>
   <input id="row" aria-label={t('browse.chooseRow')} type="range" min={p.availableRows[0]} max={p.availableRows.at(-1)} value={p.row} onChange={e=>p.onRow(Number(e.target.value))}/>
   {p.surface==='3d'&&!p.legacyOnly&&!p.unavailable&&<div className="row-camera-controls"><button type="button" onClick={()=>p.onRow(p.row,true)}>{t('browse.showRow',{row:String(p.row).padStart(2,'0')})}</button><span>{t('browse.moveHint')}</span></div>}
   <div className="seat-grid" role="group" aria-label={t('browse.seatsInRow',{row:p.row})}>{p.visibleSeats.map((s,index)=><button key={s.id} tabIndex={s.id===p.tabSeatId?0:-1} className={`${!s.available?'occupied':''} ${matchesSeat(s,p.filters,p.canSelect)?'':'outside-filter'} ${p.chosen.has(s.id)?'in-basket':''} ${s.kind!=='seat'?'accessible-seat':''}`} onKeyDown={event=>{
    const target=seatGridTarget(p.visibleSeats.length,index,event.key);if(target===null)return;
    event.preventDefault();event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[target]?.focus();
   }} onClick={()=>p.onSeat(s)} aria-label={`${t('browse.seatName',{sector:s.sectorId,row:s.row,seat:s.number,kind:t(`seatKind.${s.kind}`)})}, ${s.available?price(s.price):t('browse.unavailable')}${p.chosen.has(s.id)?t('browse.inBasket'):''}`}>
    {s.kind==='wheelchair_bay'?'♿':s.kind==='companion_seat'?t('browse.companionNumber',{seat:s.number}):s.number}
   </button>)}</div>
   <p className="row-results" role="status">{t('browse.rowResults',{count:count(p.visibleSeats.filter(s=>matchesSeat(s,p.filters,p.canSelect)).length),total:count(p.visibleSeats.length)})}</p>
   <div className="seat-legend"><span><i/>{t('browse.available')}</span><span><i/>{t('browse.occupied')}</span><span className="basket-legend"><i/>{t('browse.yourSelection')}</span><span className="accessible-legend"><i/>{t('browse.accessible')}</span><b>{t('browse.from',{price:price(p.startingPrice)})}</b></div>
   <p className="select-seat-tip">{t(p.unavailable?'browse.clickData':'browse.clickView')} <ArrowRight size={13}/></p>
  </>}
 </>;
}
