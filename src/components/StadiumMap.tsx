import {useEffect,useRef,useState} from 'react';
import {Plus,Minus,LocateFixed} from 'lucide-react';
import type {Seat,SectorId} from '../data/stadium';
import type {mountNativeMap} from '../integrations/nativeMap';
import {useI18n} from './I18nProvider';
import FallbackMap from './FallbackMap';
import {useClubPresentation} from './useClubPresentation';
type Props={sector:SectorId|null;seat:Seat|null;row:number;focusRequest?:number;chosenIds:readonly string[];inventory?:ReadonlyMap<string,Seat>;legacyOnly?:boolean;currency?:string;onSector:(id:SectorId)=>void;onSeat:(seat:Seat)=>void;onOverview:()=>void};
export default function StadiumMap(props:Props){
 const {locale,t,money}=useI18n();
 const profile=useClubPresentation(),latestProfile=useRef(profile);latestProfile.current=profile;
 const container=useRef<HTMLDivElement>(null),latest=useRef(props);latest.current=props;
 const latestLocale=useRef(locale);latestLocale.current=locale;
 const latestPriceLabel=useRef<(seat:Seat)=>string>(()=>'');
 latestPriceLabel.current=seat=>`${seat.kind==='seat'?'':t(`seatKind.${seat.kind}`)+' · '}${money(Math.round(seat.price*100),props.currency??'PLN')} · demo`;
 const map=useRef<ReturnType<typeof mountNativeMap>|null>(null);
 const [failed,setFailed]=useState(false),[loading,setLoading]=useState(true);
 useEffect(()=>{
 let cancelled=false;let current:ReturnType<typeof mountNativeMap>|null=null;
 const element=container.current!;
 void Promise.all([import('@seatlayer/core'),import('../data/fullChart'),import('../integrations/nativeMap')]).then(async([core,{createFullChart},{mountNativeMap}])=>{
  // Locale dictionaries are shipped with the package; no external API/event is involved.
  try{await core.loadLocale(latestLocale.current);}catch{/* Map interaction remains available with the built-in dictionary. */}
  if(cancelled)return;core.setLocale(latestLocale.current);
  const chart=createFullChart(props.legacyOnly,latestProfile.current.colors);
  current=mountNativeMap(element,chart,{onSeat:seat=>latest.current.onSeat(seat),onSector:id=>latest.current.onSector(id),onOverview:()=>latest.current.onOverview(),priceLabel:seat=>latestPriceLabel.current(seat)},core.createRenderer);
  map.current=current;current.setPresentation(latestProfile.current.colors);current.update(latest.current);setLoading(false);
 }).catch(reason=>{if(cancelled)return;cancelled=true;current?.dispose();map.current=null;element.replaceChildren();console.warn('Map could not initialize; using the simplified plan.',reason);setLoading(false);setFailed(true);});
 return()=>{cancelled=true;if(map.current===current)map.current=null;current?.dispose();element.replaceChildren();};
 },[props.legacyOnly]);
 const localeRequest=useRef(0);
 useEffect(()=>{
  const request=++localeRequest.current;
  void import('@seatlayer/core').then(async core=>{
   try{await core.loadLocale(locale);}catch{/* Keep the map interactive with its built-in dictionary. */}
   if(request===localeRequest.current)core.setLocale(locale);
  }).catch(()=>{/* Map initialization handles an unavailable core module. */});
  return ()=>{if(localeRequest.current===request)localeRequest.current++;};
 },[locale]);
 useEffect(()=>{map.current?.setPresentation(profile.colors);},[profile]);
 useEffect(()=>{map.current?.update(props);},[props.sector,props.seat,props.row,props.chosenIds,props.inventory,props.focusRequest]);
 if(failed)return <FallbackMap key={`${props.sector??'overview'}:${props.focusRequest??0}`} {...props}/>;
 return <div className="stadium-map">
  <div className="native-map" ref={container} aria-label={t('map.planLabel')}/>
  {loading&&<div className="scene-loading map-loading" role="status">{t('map.loading')}</div>}
  <div className="map-tools" aria-label={t('map.zoomTools')}><button aria-label={t('map.zoomIn')} disabled={loading} onClick={()=>map.current?.zoomIn()}><Plus size={16}/></button><button aria-label={t('map.zoomOut')} disabled={loading} onClick={()=>map.current?.zoomOut()}><Minus size={16}/></button><button aria-label={t('map.fit')} disabled={loading} onClick={()=>map.current?.fit()}><LocateFixed size={16}/></button></div>
  <div className="map-caption" role="status">{props.seat?t('map.captionSeat',{sector:props.seat.sectorId,row:props.seat.row,seat:props.seat.number}):props.sector?t('map.captionRow',{sector:props.sector,row:props.row}):t('map.captionOverview')}</div>
 </div>;
}
