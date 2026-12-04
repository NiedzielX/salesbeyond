import {useCallback, useEffect, useMemo, useState} from 'react';
import {EventExperience} from '../App';
import {projectClubDraftPreview, resolveClubDraftPreviewRoute} from '../domain/clubDraftPreview';
import {readClubWorkspaceDraft} from '../domain/clubWorkspaceDraft';
import {useI18n} from './I18nProvider';
import './draftPreview.css';

const labels={
 pl:{title:'Podgląd szkicu — bez rezerwacji',hint:'Ceny i dostępność są poglądowe. Oglądanie szkicu nie zmienia koszyka ani opublikowanej oferty.',back:'Wróć do panelu klubu',missing:'Nie można otworzyć tego szkicu. Zapisz go w panelu klubu w tej przeglądarce.',tariff:'Podgląd taryfy',state:'Planowany stan sprzedaży',draft:'Szkic',open:'Otwarta',paused:'Wstrzymana',ended:'Zakończona'},
 en:{title:'Draft preview — no reservations',hint:'Illustrative prices and availability. Browsing this draft does not change your basket or the published offer.',back:'Back to club workspace',missing:'This draft cannot be opened. Save it in the club workspace in this browser first.',tariff:'Preview ticket type',state:'Planned sales state',draft:'Draft',open:'Open',paused:'Paused',ended:'Ended'},
} as const;
const noop=()=>{};

export default function DraftPreview(){
 const {locale,setLocale,money}=useI18n();const text=labels[locale];
 const [route,setRoute]=useState(()=>resolveClubDraftPreviewRoute(location.search));
 const [revision,setRevision]=useState(0);
 const draft=useMemo(()=>{
  if(!route)return null;
  try{return readClubWorkspaceDraft(window.localStorage,route.clubId,route.eventId);}catch{return null;}
 },[route?.clubId,route?.eventId,!!route]);
 const [ticketTypeId,setTicketTypeId]=useState<string|undefined>();
 const projection=useMemo(()=>draft?projectClubDraftPreview(draft,ticketTypeId):null,[draft,ticketTypeId]);
 const back=`/?${new URLSearchParams({workspace:'club',club:route?.clubId??'poznan-demo',event:route?.eventId??'enea-demo',lang:locale})}`;
 useEffect(()=>{
  const pop=()=>{setRoute(resolveClubDraftPreviewRoute(location.search));setTicketTypeId(undefined);setRevision(n=>n+1);};
  window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);
 },[]);
 useEffect(()=>{
  if(!route)return;
  const params=new URLSearchParams({workspace:'preview',club:route.clubId,event:route.eventId,lang:locale});
  if(route.seatId)params.set('seat',route.seatId);
  history.replaceState(null,'',`/?${params}`);
 },[route,locale]);
 const select=useCallback((seatId:string|null)=>setRoute(current=>current&&current.seatId!==seatId?{...current,seatId}:current),[]);
 if(!route||!draft||!projection)return <main className="draft-preview-error"><h1>{text.title}</h1><p role="alert">{text.missing}</p><a href={back}>{text.back}</a></main>;
 const selected=draft.ticketTypes.find(type=>type.id===projection.ticketTypeId)!;
 return <>
  <section className="draft-preview-banner" aria-label={text.title}>
   <div><strong>{text.title}</strong><p>{text.hint}</p><a href={back}>{text.back}</a></div>
   <label><span className="sr-only">Language</span><select aria-label="Language" value={locale} onChange={e=>setLocale(e.target.value==='en'?'en':'pl')}><option value="pl">PL</option><option value="en">EN</option></select></label>
  </section>
  <section className="draft-preview-summary"><div><h1>{draft.title}</h1><p>{draft.dateLabel}</p><p>{text.state}: <strong>{text[draft.salesState]}</strong></p></div>
   <label>{text.tariff}<select className="draft-preview-tariff" value={selected.id} onChange={e=>setTicketTypeId(e.target.value)}>{draft.ticketTypes.map(type=><option key={type.id} value={type.id}>{type.label} ({type.adjustmentMinor>=0?'+':'−'}{money(Math.abs(type.adjustmentMinor),projection.event.currency)})</option>)}</select></label>
  </section>
  <EventExperience key={`${route.clubId}:${route.eventId}`} previewInventory={projection.inventory} event={projection.event} routeSeatId={route.seatId} checkoutHint={null} routeRevision={revision} routeNotice="" onEventChange={noop} onHoldLock={noop} onRouteSeatChange={select}/>
 </>;
}
