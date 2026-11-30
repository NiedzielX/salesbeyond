import { useEffect, useLayoutEffect, useRef, useState, useReducer, useCallback, useMemo, lazy, Suspense, type CSSProperties } from 'react';
import { ArrowUpRight, ArrowRight, ArrowLeft, ChevronRight, RotateCcw, Play, Pause, Maximize2, Layers3, MousePointer2, MoveUpRight, Check, X, Ticket, Eye, Orbit, ShieldCheck, Columns2 } from 'lucide-react';
import './rowCamera.css';
import './components/seatComparisonActions.css';
const Stadium=lazy(()=>import('./components/Stadium'));
const LocalVenue=lazy(()=>import('./components/LocalVenue'));
const SeatComparisonDialog=lazy(()=>import('./components/SeatComparisonDialog'));
const StadiumMap=lazy(()=>import('./components/StadiumMap'));
import {defaultEvent,eventCatalog,resolveEvent,isSeatInEvent,seatsForEvent,ticketPriceMinor,type DemoEvent} from './data/event';
import {canonicalEventSearch,parseEventRoute,presentationRoute} from './domain/eventRoute';
import {createSeatRuleCatalog} from './domain/seatRules';
import {uiMessage,renderUiMessage,ruleNotice,routeNotice,type UiMessage} from './i18n/uiMessage';
import ExperienceHeader from './components/ExperienceHeader';
import RowActions from './components/RowActions';
import AccessibleSeatNotice from './components/AccessibleSeatNotice';
import SeatPreviewCard from './components/SeatPreviewCard';
import {useI18n} from './components/I18nProvider';
import {useSeatComparison} from './components/useSeatComparison';
import {capturePresentationKey, COMPARISON_LIMIT, matchingCapture, type SeatCapture, type SeatCaptureContext} from './domain/seatComparison';
import {useClubPresentation} from './components/useClubPresentation';
const localRenderer=new URLSearchParams(window.location.search).get('renderer')==='local';
import Basket from './components/Basket';
import SeatFilters from './components/SeatFilters';
import GroupFinder from './components/GroupFinder';
import SeatShare from './components/SeatShare';
import {useFanSession} from './components/useFanSession';
import {useLiveHold} from './components/useLiveHold';
import {useCheckout} from './components/useCheckout';
import CheckoutPanel from './components/CheckoutPanel';
import {checkoutAttemptStorageKey,checkoutStorageKey} from './domain/checkoutFlow';
import {isCheckoutId} from './integrations/checkoutClient';
import {useSectionInventory} from './components/useSectionInventory';
import {useEventConfiguration} from './components/useEventConfiguration';
import LiveHoldPanel from './components/LiveHoldPanel';
import {selectionUrl} from './domain/fanSession';
import {searchSectors,summarizeSeats,groupSearchScope} from './domain/seatSearch';
import {basketReducer,reconcileBasket,type BasketAction} from './domain/basket';
import {toggleFullscreen} from './components/fullscreen';
import {scheduleTour} from './domain/tour';
import {selectionReducer} from './domain/selection';
import SeatBrowser from './components/SeatBrowser';
import CrowdControls from './components/CrowdControls';
import EventChooser from './components/EventChooser';
import {createSeatNavigationIndex} from './domain/seatNavigation';
import {sceneTouchControl,type SceneTouchMode} from './domain/sceneTouch';
import {serviceBackedSection} from './domain/inventorySource';
import {normalizeTicketTypeAssignments,selectionPolicyIssue,ticketSelectionItems} from './domain/ticketTypes';
import {accessibleAddition,pairedRemovalIds} from './domain/seatAccessibility';
import { allSectors, stands, seatsInRow, sectorSeats, sectorRows, rows, type SectorId, type Seat } from './data/stadium';
type ExperienceProps={event:DemoEvent;routeSeatId:string|null;checkoutHint:string|null;routeRevision:number;routeNotice:string;onEventChange:(eventId:string)=>void;onHoldLock:(locked:boolean)=>void;onRouteSeatChange:(seatId:string|null)=>void};
function EventExperience({event,routeSeatId,checkoutHint,routeRevision,routeNotice,onEventChange,onHoldLock,onRouteSeatChange}:ExperienceProps){
 const {t,money}=useI18n();
 const presentation=useClubPresentation();
 const inventory=useMemo(()=>seatsForEvent(event.id,localRenderer),[event.id]);
 const catalogById=useMemo(()=>new Map(inventory.map(seat=>[seat.id,seat] as const)),[inventory]);
 const resolveCatalog=useCallback((id:string)=>catalogById.get(id)??null,[catalogById]);
 const {initial,notice:sessionNotice,dismiss:dismissSessionNotice,save:saveSession}=useFanSession(event.id,localRenderer,resolveCatalog);
 const [{sector,seat:previewSeat,row,view,rowFocused},dispatch]=useReducer(selectionReducer,initial.selection);
 const appliedRouteRevision=useRef(routeRevision);
 const suppressRouteEcho=useRef(false);
 const [roof,setRoof]=useState(true);const [reset,setReset]=useState(0);const [tour,setTour]=useState(false);const [info,setInfo]=useState(false);const [full,setFull]=useState(false);const [flying,setFlying]=useState(initial.surface==='3d'&&initial.selection.view!=='overview');const container=useRef<HTMLDivElement>(null);const panel=useRef<HTMLDivElement>(null);const modal=useRef<HTMLElement>(null);const viewport=useRef<HTMLDivElement>(null);const seatHeading=useRef<HTMLHeadingElement>(null);const previousSeatButton=useRef<HTMLButtonElement>(null);const nextSeatButton=useRef<HTMLButtonElement>(null);const navigationIntent=useRef<'previous'|'next'|null>(null);
 const [controlNotice,setControlMessage]=useState<UiMessage|null>(null);const controlMessage=renderUiMessage(controlNotice,t);
 const [stand,setStand]=useState(initial.stand);
 const [filters,setFilters]=useState(initial.filters);
 const [avoidSingles,setAvoidSingles]=useState(initial.avoidSingles??false);
 const [surface,setSurface]=useState<'map'|'3d'>(initial.surface);
 const [sceneTouchMode,setSceneTouchMode]=useState<SceneTouchMode>('page');
 const [crowd,setCrowd]=useState(false);
 const seatNavigation=useMemo(()=>createSeatNavigationIndex(inventory),[inventory]);
 const checkout=useCheckout(event.id,!localRenderer,checkoutHint);
 const liveHold=useLiveHold(inventory,!localRenderer,undefined,event.id,checkout.isLocked);
 const liveHoldLocked=liveHold.state?.locked??false;
 const holdLocked=checkout.state.locked||liveHoldLocked;
 const eventSwitchLocked=holdLocked||liveHold.mode==='loading'||liveHold.mode==='service'&&!liveHold.state;
 useLayoutEffect(()=>onHoldLock(eventSwitchLocked),[eventSwitchLocked,onHoldLock]);
 const holdArea=useRef<HTMLDivElement>(null);
 const ownHold=liveHold.state?.phase==='active'?liveHold.state.hold:null;
 const order=checkout.state.order;
 const pendingOrder=order?.status==='pending_payment'?order:null;
 const sourceHoldTransferred=!!ownHold&&ownHold.id===order?.holdId&&order.expiresAt!==null;
 const ownedItems=pendingOrder?.items??(sourceHoldTransferred?null:ownHold?.items);
 const ownedIds=useMemo(()=>ownedItems?.map(item=>item.seatId)??[],[ownedItems]);
 useEffect(()=>{
  if(ownHold&&order?.holdId===ownHold.id&&(pendingOrder||!checkout.state.locked))void liveHold.refresh();
 },[checkout.state.locked,ownHold?.id,order?.id,order?.status]);
 const sectionInventory=useSectionInventory(inventory,liveHold.mode==='service',sector,ownedIds,`${liveHold.state?.phase??''}:${ownHold?.id??''}:${order?.id??''}:${order?.status??''}`,undefined,event.id);
 const overlays=useMemo(()=>new Map(Object.values(sectionInventory.snapshot.bySection).flatMap(seats=>seats.map(s=>[s.id,s] as const))),[sectionInventory.snapshot]);
 const resolveCurrent=useCallback((id:string)=>overlays.get(id)??resolveCatalog(id),[overlays,resolveCatalog]);
 const seat=useMemo(()=>previewSeat?(overlays.get(previewSeat.id)??previewSeat):null,[previewSeat,overlays]);
 const ruleInventory=useMemo(()=>inventory.map(s=>overlays.get(s.id)??s),[inventory,overlays]);
 const scopeLive=serviceBackedSection(sectionInventory.snapshot,sector);
 const [basket,cart]=useReducer((state:Seat[],action:BasketAction)=>basketReducer(state,action,resolveCurrent),initial.basket);
 const handledPaidOrders=useRef(new Set<string>());
 useEffect(()=>{
  if(order?.status!=='paid'||handledPaidOrders.current.has(order.id))return;
  handledPaidOrders.current.add(order.id);
  for(const item of order.items)cart({type:'remove',id:item.seatId});
 },[order]);
 const [ticketTypeDraft,setTicketTypeDraft]=useState(initial.ticketTypeBySeat);
 const ticketTypeBySeat=useMemo(()=>normalizeTicketTypeAssignments(event,basket,ticketTypeDraft),[event,basket,ticketTypeDraft]);
 const holdSelectionKey=useMemo(()=>`${avoidSingles}:${ticketSelectionItems(event,basket,ticketTypeBySeat).map(item=>`${item.seatId}:${item.ticketTypeId}`).sort().join('|')}`,[avoidSingles,event,basket,ticketTypeBySeat]);
 const previousHoldSelectionKey=useRef(holdSelectionKey);
 useEffect(()=>{if(previousHoldSelectionKey.current===holdSelectionKey)return;previousHoldSelectionKey.current=holdSelectionKey;liveHold.invalidateQuote();},[holdSelectionKey]);
 const chosenIds=useMemo(()=>[...new Set([...basket.map(s=>s.id),...ownedIds])],[basket,ownedIds]);
 const chosen=useMemo(()=>new Set(chosenIds),[chosenIds]);const [basketNotice,setBasketMessage]=useState<UiMessage|null>(null);const basketMessage=renderUiMessage(basketNotice,t);
 const [review,setReview]=useState(false);
 const [unavailable,setUnavailable]=useState(false);
 const [seatPreview,setSeatPreview]=useState<SeatCapture|null>(null);
 const [arrived,setArrived]=useState(false);
 const navigationGenerationRef=useRef(0);
 const [navigationGeneration,setNavigationGeneration]=useState(0);
 const capturePresentation=useMemo(()=>({profile:presentation.id,roof,crowd}),[presentation.id,roof,crowd]);
 const captureSeatId=view==='seat'&&surface==='3d'&&!unavailable?seat?.id:null;
 const captureContext=useMemo<SeatCaptureContext|null>(()=>captureSeatId?{
  eventId:event.id,seatId:captureSeatId,navigationGeneration,
  presentation:capturePresentation,presentationKey:capturePresentationKey(capturePresentation),
 }:null,[event.id,captureSeatId,navigationGeneration,capturePresentation]);
 const captureContextRef=useRef(captureContext);
 useLayoutEffect(()=>{captureContextRef.current=captureContext;},[captureContext]);
 const preview=useCallback((context:SeatCaptureContext,image:string|null)=>{
  if(context.navigationGeneration!==navigationGenerationRef.current||!matchingCapture(captureContextRef.current,context))return;
  setSeatPreview(image?{context,image}:null);
 },[]);
 const activeCapture=seatPreview&&!flying&&arrived&&matchingCapture(captureContext,seatPreview.context)?seatPreview:null;
 const comparison=useSeatComparison(event.id,resolveCatalog);
 const currentComparisonCard=comparison.cards.find(card=>card.seatId===seat?.id);
 const [comparisonOpen,setComparisonOpen]=useState(false);
 const comparisonOpener=useRef<HTMLButtonElement>(null);
 const closeComparison=useCallback(()=>{
  setComparisonOpen(false);
  requestAnimationFrame(()=>comparisonOpener.current?.focus({preventScroll:true}));
 },[]);
 const advanceNavigation=useCallback(()=>{const next=navigationGenerationRef.current+1;navigationGenerationRef.current=next;setNavigationGeneration(next);setSeatPreview(null);},[]);
 const [recenterRequest,setRecenterRequest]=useState<{token:number;seatId:string}|null>(null);
 const [previewRequest,setPreviewRequest]=useState(0);
 const lastFocus=useRef({view,unavailable,previewRequest});
 useEffect(()=>setSceneTouchMode('page'),[surface,view]);
 useEffect(()=>{
  if(appliedRouteRevision.current===routeRevision)return;
  appliedRouteRevision.current=routeRevision;
  const linked=routeSeatId?resolveCatalog(routeSeatId):null;
  const currentSeatId=view==='seat'&&previewSeat?previewSeat.id:null;
  if((linked?.id??null)===currentSeatId)return;
  suppressRouteEcho.current=true;
  advanceNavigation();setArrived(false);setFlying(surface==='3d');
  dispatch(linked?{type:'seat',seat:linked,canonical:linked}:{type:'reset'});
 },[routeRevision,routeSeatId,resolveCatalog,view,previewSeat,advanceNavigation,surface]);
 useEffect(()=>{
  if(suppressRouteEcho.current){suppressRouteEcho.current=false;return;}
  const next=selectionUrl(window.location.href,{sector,seat,row,view},event.id,resolveCatalog);
  if(next&&next!==window.location.href){try{window.history.replaceState(null,'',next);}catch{/* The saved local selection remains usable if navigation is restricted. */}}
  onRouteSeatChange(view==='seat'&&seat?seat.id:null);
 },[sector,seat,row,view,event.id,resolveCatalog,onRouteSeatChange]);
 useEffect(()=>saveSession({basket,ticketTypeBySeat,selection:{sector,seat,row,view},filters,stand,surface,avoidSingles}),[basket,ticketTypeBySeat,sector,seat,row,view,filters,stand,surface,avoidSingles,saveSession]);
 const failScene=useCallback(()=>{advanceNavigation();setUnavailable(true);setSurface('map');setFlying(false);setArrived(false);setTour(false)},[advanceNavigation]);
 const ready=useCallback((generation:number)=>{if(generation!==navigationGenerationRef.current)return;setFlying(false);setArrived(true)},[]);
 const localReady=useCallback((atSeat:boolean,context?:SeatCaptureContext)=>{if(context&&context.navigationGeneration!==navigationGenerationRef.current)return;setFlying(false);setArrived(atSeat)},[]);
 const selectSector=(id:SectorId,clickedRow?:number)=>{advanceNavigation();setControlMessage(null);setStand(allSectors.find(s=>s.id===id)?.side??0);setTour(false);setFlying(surface==='3d');dispatch({type:'sector',id,row:clickedRow});setReset(r=>r+1);};
 const focusRow=(nextRow:number,force=false)=>{if(nextRow===row&&rowFocused&&!force)return;advanceNavigation();setTour(false);if(surface==='3d'&&!localRenderer)setFlying(true);dispatch({type:'row',row:nextRow});if(force)setReset(value=>value+1);};
 const selectSeat=(s:Seat)=>{advanceNavigation();setControlMessage(null);setStand(s.side??0);setTour(false);setFlying(surface==='3d');setArrived(false);dispatch({type:'seat',seat:s,canonical:resolveCatalog(s.id)??undefined});};
 const navigateSeat=(direction:'previous'|'next')=>{if(!seat)return;const target=seatNavigation.neighborsOf(seat.id)[direction];if(!target)return;navigationIntent.current=direction;selectSeat(overlays.get(target.id)??target);};
 const previewFromList=(s:Seat)=>{selectSeat(s);setReset(r=>r+1);setPreviewRequest(r=>r+1);};
 const overview=()=>{advanceNavigation();setControlMessage(null);setTour(false);setFlying(surface==='3d');dispatch({type:'reset'});setReset(v=>v+1);};
 const backToRow=useCallback(()=>{advanceNavigation();setControlMessage(null);setTour(false);setArrived(false);setFlying(surface==='3d');dispatch({type:'back'});setPreviewRequest(v=>v+1);},[advanceNavigation,surface]);
 const neighbors=seat?seatNavigation.neighborsOf(seat.id):{previous:null,next:null};
 useEffect(()=>{
 const previous=lastFocus.current,explicitPreview=previous.previewRequest!==previewRequest;
 lastFocus.current={view,unavailable,previewRequest};
 if(previous.view===view&&previous.unavailable===unavailable&&!explicitPreview)return;
 if(modal.current||comparisonOpen)return; // Keep modal focus if the GPU context is lost behind it.
 panel.current?.focus({preventScroll:true});
 if(panel.current)panel.current.scrollTop=0;
 if(explicitPreview||window.matchMedia('(max-width: 700px)').matches&&(view==='seat'||unavailable)){
 (unavailable?panel.current:viewport.current)?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 }
 },[view,unavailable,previewRequest,comparisonOpen]);
 useLayoutEffect(()=>{
  const intent=navigationIntent.current;if(!intent||!seat)return;navigationIntent.current=null;
  const same=intent==='previous'?previousSeatButton:nextSeatButton;
  const opposite=intent==='previous'?nextSeatButton:previousSeatButton;
  const sameTarget=intent==='previous'?neighbors.previous:neighbors.next;
  const oppositeTarget=intent==='previous'?neighbors.next:neighbors.previous;
  if(sameTarget)same.current?.focus({preventScroll:true});
  else if(oppositeTarget)opposite.current?.focus({preventScroll:true});
  else seatHeading.current?.focus({preventScroll:true});
 },[seat?.id]);
 useEffect(()=>{if(!tour)return;advanceNavigation();dispatch({type:'reset'});setFlying(true);setReset(r=>r+1);return scheduleTour(action=>{advanceNavigation();dispatch(action);setFlying(true)},()=>setTour(false))},[tour,advanceNavigation]);
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(comparisonOpen){closeComparison();return;}if(!info&&!review&&view==='seat')backToRow();setTour(false);setInfo(false);setReview(false);}};const onFull=()=>setFull(!!document.fullscreenElement);window.addEventListener('keydown',onKey);document.addEventListener('fullscreenchange',onFull);return()=>{window.removeEventListener('keydown',onKey);document.removeEventListener('fullscreenchange',onFull)}},[backToRow,view,info,review,comparisonOpen,closeComparison]);
 useEffect(()=>{
 if(!info&&!review)return;
 const opener=document.activeElement instanceof HTMLElement?document.activeElement:null;
 const dialog=modal.current;
 const focusable=()=>Array.from(dialog?.querySelectorAll<HTMLElement>('button, a[href], input, [tabindex="0"]')||[]).filter(el=>!el.hasAttribute('disabled'));
 focusable()[0]?.focus();
 const trap=(event:KeyboardEvent)=>{
 if(event.key!=='Tab')return;
 const items=focusable();const first=items[0];const last=items[items.length-1];
 if(event.shiftKey&&(document.activeElement===first||!dialog?.contains(document.activeElement))){event.preventDefault();last?.focus()}
 else if(!event.shiftKey&&(document.activeElement===last||!dialog?.contains(document.activeElement))){event.preventDefault();first?.focus()}
 };
 document.addEventListener('keydown',trap);
 return()=>{document.removeEventListener('keydown',trap);if(opener?.isConnected)opener.focus()};
 },[info,review]);
 const eventStatus=sectionInventory.eventStatus&&sectionInventory.eventStatus!=='open'?'closed':event.status;
 const rulePolicy=useMemo(()=>({preventSingleSeats:event.preventSingleSeats||avoidSingles,eventStatus,limit:event.selectionPolicy.maxSeats}),[avoidSingles,eventStatus,event.preventSingleSeats,event.selectionPolicy.maxSeats]);

 const ruleCatalog=useMemo(()=>createSeatRuleCatalog(ruleInventory),[ruleInventory]);
 const checkAddition=useMemo(()=>ruleCatalog.forBasket(chosenIds,rulePolicy),[ruleCatalog,chosenIds,rulePolicy]);
 const eventMessage=renderUiMessage(eventStatus==='open'?null:ruleNotice(eventStatus,event.selectionPolicy.maxSeats),t);
 function reportRule(reason:Parameters<typeof ruleNotice>[0]){const message=ruleNotice(reason,event.selectionPolicy.maxSeats);setBasketMessage(message);setControlMessage(message);}
 function addSeat(){
 if(holdLocked||checkout.isLocked()){setBasketMessage(uiMessage(checkout.isLocked()?'checkout.locked':'notice.holdLocked'));return;}
 if(!seat)return;
 if(basket.some(s=>s.id===seat.id)){for(const id of pairedRemovalIds(seat,event.selectionPolicy.companionPolicy))cart({type:'remove',id});setBasketMessage(uiMessage('notice.removedPair'));setControlMessage(null);return;}
 const addition=accessibleAddition(seat,resolveCurrent,event.selectionPolicy.companionPolicy);
 if(!addition.length){setBasketMessage(uiMessage('notice.pairMissing'));return;}
 const result=checkAddition(addition.map(item=>item.id));if(!result.ok){reportRule(result.reason);return;}
 cart({type:'add',ids:addition.map(item=>item.id)});setControlMessage(null);setBasketMessage(addition.length===2?uiMessage('notice.addedPair',{sector:seat.sectorId}):uiMessage('notice.addedSeat',{seat:seat.number,sector:seat.sectorId}));
 }
 function addGroup(group:Seat[]){
 if(holdLocked||checkout.isLocked()){setBasketMessage(uiMessage(checkout.isLocked()?'checkout.locked':'notice.holdLocked'));return false;}
 const result=checkAddition(group.map(s=>s.id));if(!result.ok){reportRule(result.reason);return false;}
 const action={type:'add' as const,ids:group.map(s=>s.id)};
 if(basketReducer(basket,action,resolveCurrent)===basket)return false;
 cart(action);setControlMessage(null);setBasketMessage(uiMessage('notice.addedGroup',{count:group.length,sector:group[0].sectorId,row:group[0].row}));return true;
 }
 function reviewBasket(){
 if(holdLocked||checkout.isLocked()){holdArea.current?.scrollIntoView({block:'start',behavior:'auto'});return;}
 const checked=reconcileBasket(basket,resolveCurrent);
 if(checked.changed){cart({type:'replace',ids:checked.seats.map(s=>s.id)});setBasketMessage(checked.discarded?uiMessage('notice.catalogDiscarded'):uiMessage('notice.catalogPrice'));return;}
 const allowed=checkAddition([]);if(!allowed.ok){reportRule(allowed.reason);return;}
 const policyIssue=selectionPolicyIssue(event,basket.length);if(policyIssue==='below_minimum'){const message=uiMessage('notice.minimum',{min:event.selectionPolicy.minSeats});setBasketMessage(message);setControlMessage(message);return;}
 setTour(false);setInfo(false);setReview(true);
 }
 function enter3d(){if(unavailable||surface==='3d')return;advanceNavigation();setSurface('3d');setArrived(false);setFlying(true);setReset(v=>v+1);}
 async function fullscreen(){setTour(false);const success=await toggleFullscreen(document,container.current);setControlMessage(success?null:uiMessage('notice.fullscreen'));}
 const selectedSector=allSectors.find(s=>s.id===sector);
 const activeStand=selectedSector?.side??stand;
 const standName=activeStand===-1?t('browse.allStands'):t('browse.standName',{stand:(stands.find(s=>s.side===activeStand)?.name??'').replace(/^Trybuna /,'')});
 const visibleSectors=useMemo(()=>searchSectors(activeStand,localRenderer),[activeStand]);
 const summaries=useMemo(()=>summarizeSeats(visibleSectors.map(s=>s.id),filters,eventStatus==='open',id=>sectorSeats(id).map(s=>overlays.get(s.id)??resolveCatalog(s.id)??s)),[visibleSectors,filters,overlays,resolveCatalog,eventStatus]);
 const summaryById=new Map(summaries.map(s=>[s.id,s]));
 const totalMatches=summaries.reduce((sum,s)=>sum+s.matching,0);
 const searchScope=groupSearchScope(sector,visibleSectors);
 const filterSummaries=sector?summaries.filter(s=>s.id===sector):summaries;
 const filterTotals=filterSummaries.reduce((sum,s)=>({matching:sum.matching+s.matching,total:sum.total+s.total}),{matching:0,total:0});
 const availableRows=sector?sectorRows(sector):Array.from({length:rows},(_,i)=>i+1);
 const liveSeat=seat?overlays.get(seat.id):null;
 const seatAvailability=liveSeat?.ownedHold?'own':liveSeat?.inventoryStatus==='held'?'held':seat?.available?(liveSeat?'availableLive':'availableDemo'):'unavailable';
 const visibleSeats=sector?seatsInRow(sector,row).map(s=>overlays.get(s.id)??resolveCatalog(s.id)??s):[];
 const seatGridTabId=visibleSeats.some(candidate=>candidate.id===seat?.id)?seat!.id:visibleSeats[0]?.id;
 const touchControl=sceneTouchControl(sceneTouchMode);
 const demoTotalMinor=basket.reduce((sum,item)=>sum+ticketPriceMinor(event,item,ticketTypeBySeat[item.id]),0);
 const comparisonNotice=comparison.saving?t('compare.saving'):comparison.notice?t(`compare.${comparison.notice}`,{max:COMPARISON_LIMIT}):'';
 return <div className="app" data-club={presentation.id} ref={container} style={{'--club-primary':presentation.colors.primary,'--club-primary-contrast':presentation.colors.primaryContrast,'--club-focus':presentation.colors.focus,'--club-seat':presentation.colors.seat,'--club-selected':presentation.colors.selected,'--club-surface':presentation.colors.surface} as CSSProperties}>
 <ExperienceHeader onAbout={()=>{setTour(false);setInfo(true)}}/>
 <main>
 {(sessionNotice||routeNotice)&&<div className="session-notice" role="status"><span>{routeNotice||sessionNotice}</span>{sessionNotice&&!routeNotice&&<button aria-label={t('session.dismiss')} onClick={dismissSessionNotice}><X size={14}/></button>}</div>}
 <EventChooser event={event} status={eventStatus} locked={eventSwitchLocked} holdLocked={liveHoldLocked&&!checkout.state.locked} legacyOnly={localRenderer} onChange={onEventChange}/>
 {checkout.state.locked&&checkout.state.mode!=='loading'&&<p className="search-empty" role="status">{t('checkout.locked')}</p>}
 {eventMessage&&<p className="search-empty" role="status">{eventMessage}</p>}
 <SeatFilters liveScope={scopeLive} avoidSingles={avoidSingles} onAvoidSingles={value=>{if(!holdLocked&&!checkout.isLocked())setAvoidSingles(value);}} selectionLocked={holdLocked} filters={filters} matching={filterTotals.matching} total={filterTotals.total} scope={sector?t('browse.block',{sector}):standName} onChange={setFilters}/>
 {liveHold.mode==='service'&&sector&&<div className="inventory-status" role="status"><span>{sectionInventory.error?t('inventory.error'):sectionInventory.loading?t('inventory.loading'):sectionInventory.updatedAt?t('inventory.updated',{sector}):t('inventory.waiting')}</span><button disabled={sectionInventory.loading} onClick={sectionInventory.refresh}>{t('inventory.refresh')}</button></div>}
 <CrowdControls crowd={crowd} onChange={value=>{setTour(false);setCrowd(value)}} surface={surface} unavailable={unavailable} localRenderer={localRenderer}/>
 <section className="experience" aria-label={t('scene.region')}>
 <div className="viewport" ref={viewport}><div className="viewport-heading"><span className="live-dot"/>{surface==='map'?t('scene.planHeading'):view==='overview'?t('scene.overviewHeading'):view==='sector'?`${standName.toUpperCase()} / ${sector}`:unavailable?t('scene.unavailableHeading'):flying?t('scene.flightHeading'):localRenderer&&!arrived?t('scene.selectedHeading'):t('scene.viewHeading')}<span className="render-badge">{surface==='map'?t('scene.planBadge'):unavailable?t('scene.no3d'):t('scene.live3d')}</span></div>
 <div className={`scene ${touchControl.className}`} onPointerDown={()=>setTour(false)} onWheel={()=>setTour(false)}><>{surface==='map'?<Suspense fallback={<div className="scene-loading" role="status">{t('scene.loadingPlan')}</div>}><StadiumMap currency={event.currency} focusRequest={previewRequest} inventory={overlays} chosenIds={chosenIds} sector={sector} seat={seat} row={row} legacyOnly={localRenderer} onSector={selectSector} onSeat={selectSeat} onOverview={overview}/></Suspense>:unavailable?<div className="webgl-error" role="alert">{t('scene.unavailable')}</div>:<Suspense fallback={<div className="scene-loading" role="status">{t('scene.loadingView')}</div>}>{localRenderer?<LocalVenue sector={sector} seat={seat} row={row} view={view} roof={roof} reset={reset} onSector={selectSector} onSeat={selectSeat} onOverview={overview} onReady={localReady} onUnavailable={failScene} captureContext={captureContext} onPreview={preview}/>:<Stadium profile={presentation} captureContext={captureContext} currency={event.currency} crowd={crowd} inventory={overlays} rowFocused={rowFocused??false} chosenIds={chosenIds} sector={sector} seat={seat} row={row} flying={flying} navigationGeneration={navigationGeneration} view={view} roof={roof} reset={reset} recenterRequest={recenterRequest} onSector={selectSector} onSeat={selectSeat} onReady={ready} onUnavailable={failScene} onPreview={preview}/>}</Suspense>}</></div>
 <button className="mobile-touch-mode" aria-pressed={touchControl.pressed} onClick={()=>{const next=sceneTouchMode==='page'?'scene':'page';setSceneTouchMode(next);setControlMessage(next==='scene'?uiMessage('notice.sceneGestures'):uiMessage('notice.pageGestures'));}}>{t('scene.sceneControl')}</button>
 <div className="scene-top-right"><button title={roof?t('scene.hideRoof'):t('scene.showRoof')} aria-label={roof?t('scene.hideRoof'):t('scene.showRoof')} aria-pressed={roof} disabled={unavailable||surface==='map'} onClick={()=>{setTour(false);setRoof(v=>!v)}}><Layers3 size={17}/></button><button title={t('scene.fullscreen')} aria-pressed={full} onClick={fullscreen}><Maximize2 size={17}/></button></div>
 <div className="surface-switch" aria-label={t('scene.surface')}><button aria-pressed={surface==='map'} onClick={()=>{advanceNavigation();setTour(false);setFlying(false);setArrived(false);setSurface('map')}}>{t('scene.plan2d')}</button><button aria-pressed={surface==='3d'} disabled={unavailable} title={unavailable?t('scene.disabled3d'):t('scene.open3d')} onClick={()=>{setTour(false);enter3d()}}>{t('scene.stadium3d')}</button></div>{unavailable&&<div className="map-fallback" role="status">{t('scene.mapFallback')}</div>}
 <div className="control-message" role="status">{controlMessage||(roof&&view!=='overview'&&surface==='3d'&&!localRenderer?t('scene.cutaway'):'')}</div><div className="scene-bottom"><div className="scene-controls"><button onClick={overview} title={t('scene.reset')}><RotateCcw size={16}/></button><div className="controls-divider"/><MousePointer2 size={14}/><span>{surface==='map'?t('scene.dragPlan'):unavailable?t('preview.unavailable3d'):view==='seat'?t('scene.dragLook'):t('scene.dragRotate')}</span><span hidden={unavailable||surface==='map'} className="scroll-hint">{view==='seat'?t('scene.fixedPov'):view==='sector'&&!localRenderer?t('scene.panZoom'):t('scene.zoom')}</span></div><div className="compass"><span>{surface==='map'?'2D':'3D'}</span><MoveUpRight size={20}/></div></div>
 {view==='overview'&&surface==='3d'&&!unavailable&&<div className="scene-hint"><span className="hint-orbit"><Orbit size={16}/></span>{t('scene.chooseSector')}<ArrowUpRight size={14}/></div>}
 {tour&&<div className="tour-indicator"><span/> {t('scene.touring')} <button onClick={()=>setTour(false)}>{t('scene.stop')} <Pause size={12}/></button></div>}
 </div>
 <aside className="selection"><div className="steps">{[t('navigation.stadium'),t('navigation.sector'),t('navigation.place')].map((label,i)=><div key={label} className={(view==='overview'?0:view==='sector'?1:2)>=i?'done':''}><span>{(view==='overview'?0:view==='sector'?1:2)>i?<Check size={11}/>:i+1}</span>{label}{i<2&&<ChevronRight size={12}/>}</div>)}</div>
 <span className="sr-only" aria-live="polite" aria-atomic="true">{seat?t('browse.seatName',{sector:seat.sectorId,row:seat.row,seat:seat.number,kind:t(`seatKind.${seat.kind}`)}):''}</span>
 {view==='seat'&&seat&&<div className="seat-navigation-shell"><h3 className="sr-only" ref={seatHeading} tabIndex={-1}>{t('navigation.heading',{seat:seat.number})}</h3><div className="seat-navigation" role="group" aria-label={t('navigation.compare')}><button ref={previousSeatButton} type="button" disabled={!neighbors.previous} onClick={()=>navigateSeat('previous')}><ArrowLeft size={15}/><span>{t('navigation.previous')}</span></button><span className="seat-recenter-slot">{surface==='3d'&&!unavailable&&!localRenderer&&<button type="button" disabled={flying||!arrived} onClick={()=>setRecenterRequest(current=>({token:(current?.token??0)+1,seatId:seat.id}))}><RotateCcw size={15}/><span>{t('navigation.recenter')}</span></button>}</span><button ref={nextSeatButton} type="button" disabled={!neighbors.next} onClick={()=>navigateSeat('next')}><span>{t('navigation.next')}</span><ArrowRight size={15}/></button></div></div>}
 {sector&&<RowActions row={row} rows={availableRows} preview={view==='seat'} onRow={r=>focusRow(r,true)} onBack={backToRow}/>}
 <div className="compare-toolbar">
  <div className="compare-actions">
   <button className="compare-button" type="button" ref={comparisonOpener} aria-haspopup="dialog" onClick={()=>{setTour(false);setComparisonOpen(true)}}><Columns2 size={16}/>{t('compare.open')} <span className="compare-count">{comparison.cards.length}/{COMPARISON_LIMIT}</span></button>
   {view==='seat'&&seat&&<button className="compare-button" type="button" data-saved={!!currentComparisonCard} disabled={comparison.saving||flying} onClick={()=>comparison.add(seat.id,activeCapture)}>{t('compare.add')}</button>}
   {view==='seat'&&currentComparisonCard&&<button className="compare-button" type="button" disabled={comparison.saving||!activeCapture} onClick={()=>{if(activeCapture)comparison.refresh(currentComparisonCard,activeCapture)}}>{t('compare.refresh')}</button>}
  </div>
  <div className="compare-notice" role="status">{comparisonNotice}</div>
 </div>
 {view==='seat'&&seat&&<AccessibleSeatNotice kind={seat.kind}/>}
 <div className="panel-content" ref={panel} tabIndex={-1} aria-label={t('browse.summary')}>{view==='seat'&&seat?<><SeatPreviewCard seat={seat} surface={surface} unavailable={unavailable} live={!!liveSeat} currency={event.currency} priceMinor={liveSeat?.priceMinor??Math.round(seat.price*100)} availability={seatAvailability} image={activeCapture?.image??null}/><button className="primary-button add-to-basket" disabled={holdLocked||!seat.available||!!eventMessage&&!basket.some(s=>s.id===seat.id)||basket.length>=event.selectionPolicy.maxSeats&&!basket.some(s=>s.id===seat.id)} onClick={addSeat}><Ticket size={16}/>{!seat.available?t('preview.occupied'):basket.some(s=>s.id===seat.id)?t('preview.remove'):eventMessage?t(eventStatus==='sold-out'?'preview.eventSoldOut':eventStatus==='closed'?'preview.eventClosed':'preview.eventOpen'):basket.length>=event.selectionPolicy.maxSeats?t('preview.limit',{max:event.selectionPolicy.maxSeats}):t('preview.add')}</button><SeatShare key={`${event.id}:${seat.id}`} id={seat.id} legacyOnly={localRenderer} eventId={event.id} resolve={resolveCatalog}/>{surface==='map'&&!unavailable&&<button className="primary-button view-seat-3d" onClick={enter3d}><Eye size={16}/>{t('preview.view3d')}</button>}<button className="primary-button" onClick={backToRow}><ArrowLeft size={16}/>{t('row.back',{row})}</button><div className="seat-note" aria-live="polite"><Eye size={14}/>{surface==='map'?t('preview.mapSelected'):unavailable?t('preview.unavailable3d'):flying?t('preview.flying'):localRenderer&&!arrived?t('preview.interrupted'):t('preview.geometry')}</div>{localRenderer&&surface==='3d'&&!unavailable&&!flying&&!arrived&&<button className="retry-view" onClick={()=>{setTour(false);setFlying(true);setReset(value=>value+1)}}>{t('preview.retry')} <Eye size={13}/></button>}</>:<><SeatBrowser sector={sector} unavailable={unavailable} legacyOnly={localRenderer} surface={surface} currency={event.currency}
 activeStand={activeStand} visibleSectors={visibleSectors} totalMatches={totalMatches} summaryById={summaryById}
 row={row} availableRows={availableRows} visibleSeats={visibleSeats} chosen={chosen} tabSeatId={seatGridTabId}
 filters={filters} canSelect={eventStatus==='open'} startingPrice={visibleSeats[0]?.price??selectedSector?.price??0}
 onStand={next=>{overview();setStand(next)}} onSector={selectSector} onOverview={overview} onRow={focusRow} onSeat={selectSeat}/>
 </>}</div><div className="panel-footer"><ShieldCheck size={14}/><span>{t('browse.footer')}</span></div></aside>
 </section>
 <GroupFinder currency={event.currency} resolve={resolveCurrent} accept={candidate=>checkAddition(candidate.map(s=>s.id)).ok} ruleKey={`${rulePolicy.eventStatus}:${rulePolicy.preventSingleSeats}`} eventMessage={checkout.state.locked?t('checkout.locked'):holdLocked?t('notice.releaseFirst'):eventMessage} scope={searchScope} scopeLabel={sector?t('browse.block',{sector}):standName} maxPrice={filters.maxPrice} basket={basket} onPreview={previewFromList} onAdd={addGroup}/>
 <Basket event={event} live={liveHold.mode==='service'} locked={holdLocked} seats={basket} ticketTypeBySeat={ticketTypeBySeat} message={basketMessage} onTicketType={(seatId,ticketTypeId)=>{if(holdLocked||checkout.isLocked())return;setTicketTypeDraft(current=>({...current,[seatId]:ticketTypeId}));setBasketMessage(uiMessage('notice.ticketChanged'))}} onRemove={id=>{if(holdLocked||checkout.isLocked())return;cart({type:'remove',id});setBasketMessage(uiMessage('notice.removedSeat'))}} onClear={()=>{if(holdLocked||checkout.isLocked())return;cart({type:'clear'});setBasketMessage(uiMessage('notice.cleared'))}} onPreview={previewFromList} onReview={reviewBasket}/>
 <div ref={holdArea} tabIndex={-1}>
  <LiveHoldPanel service={liveHold} event={event} seats={basket} ticketTypeBySeat={ticketTypeBySeat} avoidSingle={avoidSingles} onPreview={previewFromList} resolve={resolveCurrent} checkoutLocked={checkout.state.locked} transferred={!!pendingOrder||sourceHoldTransferred}/>
  <CheckoutPanel checkout={checkout} hold={liveHold} event={event} orderHint={checkoutHint} resolve={resolveCurrent} onPreview={previewFromList}/>
 </div>
 <div className="bottom-bar"><div className="bottom-caption"><span className="mini-plus">+</span><div><b>{t('experience.tagline')}</b><span>{t('experience.taglineDescription')}</span></div></div><button disabled={unavailable} className={`tour-button ${tour?'playing':''}`} onClick={()=>{enter3d();setTour(v=>!v)}}>{tour?<Pause size={13}/>:<Play size={13} fill="currentColor"/>}{tour?t('experience.stopTour'):t('experience.startTour')}<span>24 S</span></button></div>
 </main><footer><span>© 2026 SALESBEYOND</span><span>{t('experience.footer')} <span className="footer-dot">·</span> {t('experience.footerEmotion')}</span><span>{t('experience.location')} <ArrowUpRight size={11}/></span></footer>
 {comparisonOpen&&<Suspense fallback={null}><SeatComparisonDialog cards={comparison.cards} resolve={resolveCatalog} observations={sectionInventory.observations} presentation={capturePresentation} currency={event.currency} ownedIds={ownedIds} unavailable={unavailable} onClose={closeComparison} onClear={comparison.clear} onRemove={comparison.remove} onView={target=>{setComparisonOpen(false);previewFromList(resolveCurrent(target.id)??target);enter3d();}}/></Suspense>}
 {(info||review)&&<div className="modal-backdrop" onClick={()=>{setInfo(false);setReview(false)}}><section className="modal" ref={modal} role="dialog" aria-modal="true" aria-labelledby="about-title" onClick={e=>e.stopPropagation()}><button className="close-modal" aria-label={t('modal.close')} onClick={()=>{setInfo(false);setReview(false)}}><X/></button>{review?<><div className="eyebrow">{t('modal.selectionEyebrow')}</div><h2 id="about-title">{t('modal.selectionTitle',{count:basket.length})}</h2><p>{basket.map(s=>t('hold.seatDetails',{sector:s.sectorId,row:s.row,seat:s.number})).join('; ')}</p><strong className="review-total">{t('modal.total',{price:money(demoTotalMinor,event.currency)})}</strong><p>{liveHold.mode==='service'?t('modal.liveSummary'):t('modal.demoSummary')}</p>{liveHold.mode==='service'&&<button className="primary-button" onClick={()=>{setReview(false);requestAnimationFrame(()=>{holdArea.current?.focus({preventScroll:true});holdArea.current?.scrollIntoView({block:'start',behavior:'auto'});});}}>{t('modal.checkHold')} <ArrowRight size={16}/></button>}<button className="primary-button" onClick={()=>setReview(false)}>{t('modal.back')} <ArrowRight size={16}/></button></>:<><div className="eyebrow">{t('modal.aboutEyebrow')}</div><h2 id="about-title">{t('modal.aboutTitle')}</h2><p>{t('modal.aboutDescription')}</p><p>{t('modal.aboutGeometry')}</p><button className="primary-button" onClick={()=>setInfo(false)}>{t('modal.explore')} <ArrowRight size={16}/></button></>}</section></div>}
 </div>
}


function withCheckoutHint(search:string,orderId:string|null){
 if(!orderId)return search;
 const params=new URLSearchParams(search);
 params.set('checkout',orderId);
 return `?${params}`;
}

function readEventRoute(){
 const parsed=parseEventRoute(window.location.search,{
  defaultEventId:defaultEvent.id,
  isKnownEvent:id=>eventCatalog.some(event=>event.id===id),
  isValidSeat:isSeatInEvent,
 });
 const rawCheckout=new URLSearchParams(window.location.search).get('checkout');
 const checkoutHint=parsed.renderer!=='local'&&parsed.notice!=='unknown-event'&&isCheckoutId(rawCheckout)?rawCheckout.toLowerCase():null;
 const route={...parsed,checkoutHint,canonicalSearch:withCheckoutHint(parsed.canonicalSearch,checkoutHint),storedRedirect:null as 'checkout'|'hold'|null};
 if(parsed.renderer==='local')return route;
 try{
  const checkoutEvent=eventCatalog.find(event=>[checkoutStorageKey(event.id),checkoutAttemptStorageKey(event.id)]
   .some(key=>isCheckoutId(window.localStorage.getItem(key))));
  const holdEvent=eventCatalog.find(event=>isCheckoutId(window.localStorage.getItem(`salesbeyond:seat-hold:${event.id}`)));
  const ownedEvent=checkoutEvent??holdEvent;
  if(ownedEvent&&ownedEvent.id!==parsed.eventId){
   const canonicalSearch=canonicalEventSearch({...parsed,eventId:ownedEvent.id,seatId:null,renderer:'webgl'});
   return {...route,eventId:ownedEvent.id,seatId:null,checkoutHint:null,canonicalSearch,storedRedirect:checkoutEvent?'checkout' as const:'hold' as const};
  }
 }catch{/* A denied storage API cannot weaken server-side hold ownership or validation. */}
 return route;
}

export default function App(){
 const {t}=useI18n();
 const [route,setRoute]=useState(readEventRoute);
 const [routeRevision,setRouteRevision]=useState(0);
 const [notice,setNotice]=useState<UiMessage|null>(()=>route.storedRedirect==='checkout'?uiMessage('checkout.routeRestored'):route.storedRedirect==='hold'?uiMessage('route.storedHold'):routeNotice(route.notice));
 const [switchLocked,setSwitchLocked]=useState(false);
 const acceptedSeatRef=useRef(route.seatId);
 const catalogEvent=resolveEvent(route.eventId);
 const event=useEventConfiguration(catalogEvent,!localRenderer);
 const canonicalFor=(eventId:string,seatId:string|null=null)=>canonicalEventSearch({eventId,seatId,renderer:localRenderer?'local':'webgl',...presentationRoute(window.location.search)});

 useEffect(()=>{
  if(window.location.search!==route.canonicalSearch)window.history.replaceState(null,'',route.canonicalSearch);
 },[]);

 const changeEvent=useCallback((eventId:string)=>{
  if(eventId===route.eventId)return;
  if(localRenderer){setNotice(uiMessage('route.legacyOnly'));return;}
  if(switchLocked){setNotice(uiMessage('route.releaseFirst'));return;}
  const next=readEventRoute();
  const nextSearch=canonicalFor(eventId);
  window.history.pushState(null,'',nextSearch);
  acceptedSeatRef.current=null;
  setRoute({...next,eventId,seatId:null,checkoutHint:null,notice:null,canonicalSearch:nextSearch});
  setNotice(null);
 },[route.eventId,switchLocked]);

 useEffect(()=>{
  const onPopState=()=>{
   const next=readEventRoute();
   if(switchLocked&&next.eventId!==route.eventId){
    const restored=withCheckoutHint(canonicalFor(route.eventId,acceptedSeatRef.current),route.checkoutHint);
    window.history.replaceState(null,'',restored);
    setNotice(uiMessage('route.holdStayed'));
    return;
   }
   if(next.canonicalSearch!==window.location.search)window.history.replaceState(null,'',next.canonicalSearch);
   acceptedSeatRef.current=next.seatId;
   setRoute(next);setRouteRevision(value=>value+1);setNotice(routeNotice(next.notice));
  };
  window.addEventListener('popstate',onPopState);
  return()=>window.removeEventListener('popstate',onPopState);
 },[route.eventId,route.checkoutHint,switchLocked]);

 const updateHoldLock=useCallback((locked:boolean)=>setSwitchLocked(locked),[]);
 const updateAcceptedSeat=useCallback((seatId:string|null)=>{acceptedSeatRef.current=seatId;},[]);
 return <EventExperience key={event.id} event={event} routeSeatId={route.seatId} checkoutHint={route.checkoutHint} routeRevision={routeRevision} routeNotice={renderUiMessage(notice,t)} onEventChange={changeEvent} onHoldLock={updateHoldLock} onRouteSeatChange={updateAcceptedSeat}/>;
}
