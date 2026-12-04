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
import SeatPurchaseBar from './components/SeatPurchaseBar';
import {useI18n} from './components/I18nProvider';
import {useSeatComparison} from './components/useSeatComparison';
import {capturePresentationKey, COMPARISON_LIMIT, matchingCapture, type SeatCapture, type SeatCaptureContext} from './domain/seatComparison';
import {useClubPresentation} from './components/useClubPresentation';
const localRenderer=new URLSearchParams(window.location.search).get('renderer')==='local';
import Basket from './components/Basket';
import SimulatedPurchasePanel from './components/SimulatedPurchasePanel';
import SimulatedPurchaseHistory from './components/SimulatedPurchaseHistory';
import {createSimulatedPurchase,createLocalSimulatedPurchase,readSimulatedPurchases,mergeSimulatedPurchases,saveSimulatedPurchase,type SimulatedPurchase} from './domain/simulatedPurchase';
import {readDemoTicketLibrary} from './domain/demoTicketLibrary';
import SeatFilters from './components/SeatFilters';
import GroupFinder from './components/GroupFinder';
import SeatShare from './components/SeatShare';
import {useFanSession} from './components/useFanSession';
import {useCartReservation} from './components/useCartReservation';
import {cartHoldStorageKey,cartIsLocked,readCartAttempt,type CartEdit} from './domain/cartReservation';
import {useCheckout} from './components/useCheckout';
import CheckoutPanel from './components/CheckoutPanel';
import BuyerOrdersPanel from './components/BuyerOrdersPanel';
import {checkoutAttemptStorageKey,checkoutStorageKey} from './domain/checkoutFlow';
import {isCheckoutId} from './integrations/checkoutClient';
import {useSectionInventory} from './components/useSectionInventory';
import {useEventConfiguration} from './components/useEventConfiguration';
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
import {normalizeTicketTypeAssignments,selectionPolicyIssue} from './domain/ticketTypes';
import {accessibleAddition,pairedRemovalIds} from './domain/seatAccessibility';
import { allSectors, stands, seatsInRow, sectorSeats, sectorRows, rows, type SectorId, type Seat } from './data/stadium';
type ExperienceProps={previewInventory?:readonly Seat[];event:DemoEvent;routeSeatId:string|null;checkoutHint:string|null;routeRevision:number;routeNotice:string;onEventChange:(eventId:string)=>void;onHoldLock:(locked:boolean)=>void;onRouteSeatChange:(seatId:string|null)=>void};
export function EventExperience({previewInventory,event,routeSeatId,checkoutHint,routeRevision,routeNotice,onEventChange,onHoldLock,onRouteSeatChange}:ExperienceProps){
 const previewMode=previewInventory!==undefined;
 const {t,money,locale}=useI18n();
 const presentation=useClubPresentation();
 const inventory=useMemo(()=>previewInventory??seatsForEvent(event.id,localRenderer),[previewInventory,event.id]);
 const catalogById=useMemo(()=>new Map(inventory.map(seat=>[seat.id,seat] as const)),[inventory]);
 const resolveCatalog=useCallback((id:string)=>catalogById.get(id)??null,[catalogById]);
 const {initial,notice:sessionNotice,dismiss:dismissSessionNotice,save:saveSession}=useFanSession(event.id,localRenderer,resolveCatalog,previewMode);
 const [{sector,seat:previewSeat,row,view,rowFocused},dispatch]=useReducer(selectionReducer,initial.selection);
 const appliedRouteRevision=useRef(previewMode?-1:routeRevision);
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
 const [purchaseHistory,setPurchaseHistory]=useState<readonly SimulatedPurchase[]>(()=>{if(previewMode)return [];try{return readSimulatedPurchases(window.localStorage,event.id);}catch{return [];}});
 const libraryReceipts=useMemo(()=>{
  if(previewMode)return [];
  try{return readDemoTicketLibrary(window.localStorage,eventCatalog,event.id,purchaseHistory);}
  catch{return purchaseHistory.map(receipt=>({key:`${event.id}:${receipt.id}`,eventTitle:event.title,receipt}));}
 },[previewMode,event.id,event.title,purchaseHistory]);
 const [purchase,setPurchase]=useState<SimulatedPurchase|null>(()=>purchaseHistory[0]??null);
 const [purchaseSaved,setPurchaseSaved]=useState(true);
 const [purchaseFocus,setPurchaseFocus]=useState(0);
 const [purchaseBusy,setPurchaseBusy]=useState(false);
 const purchaseGuard=useRef(false);
 const checkout=useCheckout(event.id,!localRenderer&&!previewMode,checkoutHint);
 const hasSeat=useCallback((id:string)=>catalogById.has(id),[catalogById]);
 const reservation=useCartReservation(event.id,!localRenderer&&!previewMode,hasSeat);
 const reservationState=reservation.state;
 const order=checkout.state.order;
 const pendingOrder=order?.status==='pending_payment'?order:null;
 const checkoutLocked=checkout.state.locked||order?.status==='review_required';
 const canResumeOrderId=!localRenderer&&checkout.state.mode==='sandbox'&&pendingOrder&&
  !reservationState.operation&&!reservationState.recovery?pendingOrder.id:null;
 async function resumeOrder(id:string):Promise<boolean>{
  const before=checkout.getState(),cartBefore=reservation.getState();
  const current=before.order;
  if(localRenderer||before.mode!=='sandbox'||before.operation||cartBefore.operation||cartBefore.recovery||
   current?.id!==id||current.eventId!==event.id||current.status!=='pending_payment')return false;
  const verified=await checkout.refreshPendingOrder(id,current.holdId);
  const after=checkout.getState(),cartAfter=reservation.getState();
  if(!verified||after.order!==verified||after.operation||after.error||cartAfter.operation||cartAfter.recovery||
   verified.eventId!==event.id||verified.id!==id||verified.holdId!==current.holdId||
   verified.status!=='pending_payment'||!verified.checkoutUrl||!verified.expiresAt||
   Date.parse(verified.expiresAt)<=Date.now())return false;
  window.location.assign(verified.checkoutUrl);
  return true;
 }
 const cartLocked=!previewMode&&!localRenderer&&cartIsLocked(reservationState);
 const editsLocked=checkoutLocked||cartLocked||purchaseBusy;
 const serverHold=reservationState.hold;
 const sourceHoldTransferred=!!serverHold&&serverHold.id===order?.holdId&&order.expiresAt!==null;
 const ownHold=sourceHoldTransferred?null:serverHold;
 const eventSwitchLocked=checkoutLocked||!localRenderer&&(
  !!serverHold||reservationState.mode==='loading'||!!reservationState.operation||
  !!reservationState.recovery||reservationState.orderBlocked
 );
 useLayoutEffect(()=>onHoldLock(eventSwitchLocked),[eventSwitchLocked,onHoldLock]);
 useEffect(()=>{
  if(sourceHoldTransferred||checkout.state.error==='hold_inactive'||checkout.state.error==='catalog_changed')void reservation.refresh();
 },[sourceHoldTransferred,checkout.state.error]);
 async function recoverOrder(){
  if(!await checkout.discoverCurrent())return;
  const current=checkout.getState();
  if(current.mode==='sandbox'&&!current.locked&&!current.error&&current.order?.status!=='review_required'){
   await reservation.orderResolved();
  }
 }
 useEffect(()=>{
  if(reservationState.orderBlocked)void recoverOrder();
 },[reservationState.orderBlocked]);
 const ownedItems=pendingOrder?.items??ownHold?.items;
 const ownedIds=useMemo(()=>ownedItems?.map(item=>item.seatId)??[],[ownedItems]);
 const ownedSet=useMemo(()=>new Set(ownedIds),[ownedIds]);
 const liveInventory=!previewMode&&!localRenderer&&(reservationState.mode==='service'||!!serverHold);
 const sectionInventory=useSectionInventory(inventory,liveInventory,sector,ownedIds,
  `${serverHold?.id??''}:${order?.id??''}:${order?.status??''}:${reservationState.error??''}`,undefined,event.id);
 const liveOverlays=useMemo(()=>new Map(Object.values(sectionInventory.snapshot.bySection).flatMap(seats=>seats.map(s=>[s.id,s] as const))),[sectionInventory.snapshot]);
 const overlays=useMemo(()=>previewMode?new Map(inventory.map(s=>[s.id,s] as const)):liveOverlays,[previewMode,inventory,liveOverlays]);
 const resolveCurrent=useCallback((id:string)=>overlays.get(id)??resolveCatalog(id),[overlays,resolveCatalog]);
 const seat=useMemo(()=>previewSeat?(overlays.get(previewSeat.id)??previewSeat):null,[previewSeat,overlays]);
 const ruleInventory=useMemo(()=>inventory.map(s=>{
  const current=overlays.get(s.id)??s;
  return ownedSet.has(s.id)?{...current,available:true}:current;
 }),[inventory,overlays,ownedSet]);
 const scopeLive=serviceBackedSection(sectionInventory.snapshot,sector);
 const [demoBasket,demoCart]=useReducer((state:Seat[],action:BasketAction)=>basketReducer(state,action,resolveCurrent),initial.basket);
 const [ticketTypeDraft,setTicketTypeDraft]=useState(initial.ticketTypeBySeat);
 const confirmedSeats=useMemo(()=>ownHold?.items.flatMap(item=>{
  const canonical=resolveCatalog(item.seatId);
  return canonical?[canonical]:[];
 })??[],[ownHold,resolveCatalog]);
 const basket=localRenderer?demoBasket:confirmedSeats;
 const ticketTypeBySeat=useMemo(()=>localRenderer
  ?normalizeTicketTypeAssignments(event,demoBasket,ticketTypeDraft)
  :Object.fromEntries(ownHold?.items.map(item=>[item.seatId,item.ticketTypeId??event.defaultTicketTypeId])??[]),
 [event,demoBasket,ticketTypeDraft,ownHold]);
 const chosenIds=useMemo(()=>localRenderer?demoBasket.map(s=>s.id):ownedIds,[demoBasket,ownedIds]);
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
 useEffect(()=>saveSession({basket:demoBasket,ticketTypeBySeat:localRenderer?ticketTypeBySeat:{},selection:{sector,seat,row,view},filters,stand,surface,avoidSingles}),[demoBasket,ticketTypeBySeat,sector,seat,row,view,filters,stand,surface,avoidSingles,saveSession]);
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
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.defaultPrevented)return;if(e.key==='Escape'){if(comparisonOpen){closeComparison();return;}if(!info&&!review&&view==='seat')backToRow();setTour(false);setInfo(false);setReview(false);}};const onFull=()=>setFull(!!document.fullscreenElement);window.addEventListener('keydown',onKey);document.addEventListener('fullscreenchange',onFull);return()=>{window.removeEventListener('keydown',onKey);document.removeEventListener('fullscreenchange',onFull)}},[backToRow,view,info,review,comparisonOpen,closeComparison]);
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
 const basketIds=useMemo(()=>basket.map(s=>s.id),[basket]);
 const checkAddition=useMemo(()=>ruleCatalog.forBasket(basketIds,rulePolicy),[ruleCatalog,basketIds,rulePolicy]);
 const eventMessage=renderUiMessage(eventStatus==='open'?null:ruleNotice(eventStatus,event.selectionPolicy.maxSeats),t);
 function reportRule(reason:Parameters<typeof ruleNotice>[0]){const message=ruleNotice(reason,event.selectionPolicy.maxSeats);setBasketMessage(message);setControlMessage(message);}
 async function updateBasket(edit:CartEdit,ids:readonly string[],message:UiMessage,types=ticketTypeBySeat){
  if(checkout.isLocked()||checkoutLocked||!localRenderer&&cartIsLocked(reservation.getState()))return false;
  setBasketMessage(null);setControlMessage(null);
  if(localRenderer){
   if(edit==='ticket')setTicketTypeDraft(types);
   else demoCart({type:'replace',ids:[...ids]});
  }else if(!await reservation.edit(edit,ids.map(seatId=>({seatId,ticketTypeId:types[seatId]??event.defaultTicketTypeId})),avoidSingles)){
   return false;
  }
  setBasketMessage(message);
  return true;
 }
 function removeSeat(id:string){
  const item=basket.find(candidate=>candidate.id===id);
  if(!item)return;
  const remove=new Set(pairedRemovalIds(item,event.selectionPolicy.companionPolicy));
  const target=basketIds.filter(candidate=>!remove.has(candidate));
  void updateBasket('remove',target,uiMessage(basketIds.length-target.length>1?'notice.removedPair':'notice.removedSeat'));
 }
 function addSeat(){
  if(previewMode)return;
  if(!seat||editsLocked)return;
  if(basketIds.includes(seat.id)){removeSeat(seat.id);return;}
  const addition=accessibleAddition(seat,resolveCurrent,event.selectionPolicy.companionPolicy);
  if(!addition.length){setBasketMessage(uiMessage('notice.pairMissing'));return;}
  const result=checkAddition(addition.map(item=>item.id));
  if(!result.ok){reportRule(result.reason);return;}
  void updateBasket('add',result.ids,addition.length===2
   ?uiMessage('notice.addedPair',{sector:seat.sectorId})
   :uiMessage('notice.addedSeat',{seat:seat.number,sector:seat.sectorId}));
 }
 function addGroup(group:Seat[]){
  if(editsLocked)return Promise.resolve(false);
  const result=checkAddition(group.map(s=>s.id));
  if(!result.ok){reportRule(result.reason);return Promise.resolve(false);}
  if(result.ids.length===basket.length)return Promise.resolve(false);
  return updateBasket('add',result.ids,uiMessage('notice.addedGroup',{count:group.length,sector:group[0].sectorId,row:group[0].row}));
 }
 const policyIssue=selectionPolicyIssue(event,basket.length);
 const unresolvedDemoClear=useMemo(()=>{
  if(!purchase?.sourceHoldId||reservationState.recovery!=='mutation')return false;
  try{const attempt=readCartAttempt(window.sessionStorage,event.id);return attempt?.edit==='clear'&&attempt.input.expectedHoldId===purchase.sourceHoldId;}catch{return false;}
 },[purchase,reservationState.recovery,reservationState.operation,event.id]);
 const samePurchaseHold=!!purchase?.sourceHoldId&&purchase.sourceHoldId===ownHold?.id;
 const validCheckout=!!ownHold&&eventStatus==='open'&&ownHold.status==='active'&&
  Number.isFinite(Date.parse(ownHold.expiresAt))&&Date.parse(ownHold.expiresAt)>Date.now()&&
  !checkout.state.operation&&!editsLocked&&!policyIssue&&!samePurchaseHold;
 async function releaseDemoHold(receipt:SimulatedPurchase){
  if(localRenderer||!receipt.sourceHoldId||purchaseGuard.current)return;
  purchaseGuard.current=true;setPurchaseBusy(true);
  try{
   let current=reservation.getState();
   // Only replay this receipt's exact clear. A newer/unknown edit belongs to the cart.
   let attempt:ReturnType<typeof readCartAttempt>=null;
   try{attempt=readCartAttempt(window.sessionStorage,event.id);}catch{/* Existing cart recovery remains visible. */}
   if(current.recovery==='mutation'&&attempt?.edit==='clear'&&attempt.input.expectedHoldId===receipt.sourceHoldId){
    await reservation.retry();current=reservation.getState();
   }else if(!current.operation&&current.recovery!=='mutation'){
    if(current.recovery==='read'||current.mode==='unavailable'){
     if(attempt&&(attempt.edit!=='clear'||attempt.input.expectedHoldId!==receipt.sourceHoldId))return;
     await reservation.retry();
    }else await reservation.refresh();
    current=reservation.getState();
   }
   if(current.hold?.id!==receipt.sourceHoldId||cartIsLocked(current)||checkout.getState().operation||checkout.isLocked())return;
   await reservation.edit('clear',[],false);
  }finally{purchaseGuard.current=false;setPurchaseBusy(false);}
 }
 async function reviewBasket(){
  if(purchaseGuard.current||editsLocked||checkout.isLocked()||checkout.getState().operation)return;
  let receipt:SimulatedPurchase|null=null;
  if(!localRenderer){
   const current=reservation.getState(),hold=current.hold;
   if(cartIsLocked(current)||eventStatus!=='open'||!hold||hold.id!==ownHold?.id)return;
   const previous=purchaseHistory.find(receipt=>receipt.sourceHoldId===hold.id);
   if(previous){setPurchase(previous);setPurchaseFocus(v=>v+1);return;}
   receipt=createSimulatedPurchase(event,hold);
  }else{
   const checked=reconcileBasket(basket,resolveCurrent);
   if(checked.changed){demoCart({type:'replace',ids:checked.seats.map(s=>s.id)});setBasketMessage(checked.discarded?uiMessage('notice.catalogDiscarded'):uiMessage('notice.catalogPrice'));return;}
   const allowed=checkAddition([]);if(!allowed.ok){reportRule(allowed.reason);return;}
   receipt=createLocalSimulatedPurchase(event,basket.map(item=>({seatId:item.id,ticketTypeId:ticketTypeBySeat[item.id]??event.defaultTicketTypeId,priceMinor:ticketPriceMinor(event,item,ticketTypeBySeat[item.id]),kind:item.kind})));
  }
  if(!receipt){setBasketMessage(uiMessage('simulation.invalid'));return;}
  // Persist the immutable demo receipt before releasing any server hold.
  let saved=false;
  try{saved=saveSimulatedPurchase(window.localStorage,receipt,purchaseHistory);}catch{/* Still downloadable for this session. */}
  let history=mergeSimulatedPurchases(purchaseHistory,receipt);
  if(saved){try{history=readSimulatedPurchases(window.localStorage,event.id);}catch{saved=false;}}
  const confirmed=history.find(item=>item.id===receipt.id||receipt.sourceHoldId!==null&&item.sourceHoldId===receipt.sourceHoldId)??receipt;
  setPurchaseHistory(history);setPurchase(confirmed);setPurchaseSaved(saved);setPurchaseFocus(v=>v+1);setBasketMessage(null);
  setTour(false);setInfo(false);setReview(false);
  if(localRenderer){
   purchaseGuard.current=true;
   try{demoCart({type:'replace',ids:[]});await Promise.resolve();}
   finally{purchaseGuard.current=false;}
  }else await releaseDemoHold(confirmed);
 }
 async function retryBasket(){
  if(reservation.getState().orderBlocked){await recoverOrder();return;}
  if(!checkout.isLocked()&&!checkoutLocked)await reservation.retry();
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
 const liveSeat=!previewMode&&seat?liveOverlays.get(seat.id):null;
 const seatAvailability=seat&&ownedSet.has(seat.id)?'own':liveSeat?.inventoryStatus==='held'?'held':seat?.available?(liveSeat?'availableLive':'availableDemo'):'unavailable';
 const visibleSeats=sector?seatsInRow(sector,row).map(s=>overlays.get(s.id)??resolveCatalog(s.id)??s):[];
 const seatGridTabId=visibleSeats.some(candidate=>candidate.id===seat?.id)?seat!.id:visibleSeats[0]?.id;
 const touchControl=sceneTouchControl(sceneTouchMode);
 const previewInBasket=!!seat&&basketIds.includes(seat.id);
 const selectedPriceMinor=liveSeat?.priceMinor??Math.round((seat?.price??0)*100);
 const demoTotalMinor=demoBasket.reduce((sum,item)=>sum+ticketPriceMinor(event,item,ticketTypeBySeat[item.id]),0);
 const comparisonNotice=comparison.saving?t('compare.saving'):comparison.notice?t(`compare.${comparison.notice}`,{max:COMPARISON_LIMIT}):'';
 return <div className="app" data-club={presentation.id} ref={container} style={{'--club-primary':presentation.colors.primary,'--club-primary-contrast':presentation.colors.primaryContrast,'--club-focus':presentation.colors.focus,'--club-seat':presentation.colors.seat,'--club-selected':presentation.colors.selected,'--club-surface':presentation.colors.surface} as CSSProperties}>
 <ExperienceHeader onAbout={()=>{setTour(false);setInfo(true)}}/>
 <main>
 {(sessionNotice||routeNotice)&&<div className="session-notice" role="status"><span>{routeNotice||sessionNotice}</span>{sessionNotice&&!routeNotice&&<button aria-label={t('session.dismiss')} onClick={dismissSessionNotice}><X size={14}/></button>}</div>}
 <div className="club-workspace-entry"><a href={`/?${new URLSearchParams({workspace:'club',club:presentation.id,event:event.id,lang:locale})}`}>{t('workspace.nav')} <ArrowUpRight size={14} aria-hidden="true"/></a></div>
 {!previewMode&&<EventChooser event={event} status={eventStatus} locked={eventSwitchLocked} holdLocked={!!serverHold&&!checkoutLocked} legacyOnly={localRenderer} onChange={onEventChange}/>}
 {!previewMode&&<SimulatedPurchaseHistory receipts={libraryReceipts} saved={purchaseSaved}/>}
 {!previewMode&&!localRenderer&&checkout.state.mode==='sandbox'&&<BuyerOrdersPanel event={event} canResumeOrderId={canResumeOrderId} resumeBusy={!!checkout.state.operation} onResume={resumeOrder}/>}
 {checkoutLocked&&checkout.state.mode!=='loading'&&<p className="search-empty" role="status">{t('checkout.locked')}</p>}
 {eventMessage&&<p className="search-empty" role="status">{eventMessage}</p>}
 <SeatFilters liveScope={scopeLive} avoidSingles={avoidSingles} onAvoidSingles={value=>{if(!editsLocked&&!checkout.isLocked())setAvoidSingles(value);}} selectionLocked={editsLocked} filters={filters} matching={filterTotals.matching} total={filterTotals.total} scope={sector?t('browse.block',{sector}):standName} onChange={setFilters}/>
 {liveInventory&&sector&&<div className="inventory-status" role="status"><span>{sectionInventory.error?t('inventory.error'):sectionInventory.loading?t('inventory.loading'):sectionInventory.updatedAt?t('inventory.updated',{sector}):t('inventory.waiting')}</span><button disabled={sectionInventory.loading} onClick={sectionInventory.refresh}>{t('inventory.refresh')}</button></div>}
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
 <div className="panel-content" ref={panel} tabIndex={-1} aria-label={t('browse.summary')}>{view==='seat'&&seat?<><SeatPreviewCard seat={seat} surface={surface} unavailable={unavailable} live={!!liveSeat} currency={event.currency} priceMinor={selectedPriceMinor} availability={seatAvailability} image={activeCapture?.image??null} hidePrice/>{!localRenderer&&(previewInBasket||reservationState.recovery||reservationState.error)&&<button type="button" className="basket-jump" onClick={()=>{const target=document.getElementById('basket');target?.focus({preventScroll:true});target?.scrollIntoView({block:'start'});}}>{t('basket.open')} <ArrowRight size={14} aria-hidden="true"/></button>}{!previewMode&&<SeatShare key={`${event.id}:${seat.id}`} id={seat.id} legacyOnly={localRenderer} eventId={event.id} resolve={resolveCatalog}/>}{surface==='map'&&!unavailable&&<button className="primary-button view-seat-3d" onClick={enter3d}><Eye size={16}/>{t('preview.view3d')}</button>}<button className="primary-button" onClick={backToRow}><ArrowLeft size={16}/>{t('row.back',{row})}</button><div className="seat-note" aria-live="polite"><Eye size={14}/>{surface==='map'?t('preview.mapSelected'):unavailable?t('preview.unavailable3d'):flying?t('preview.flying'):localRenderer&&!arrived?t('preview.interrupted'):t('preview.geometry')}</div>{localRenderer&&surface==='3d'&&!unavailable&&!flying&&!arrived&&<button className="retry-view" onClick={()=>{setTour(false);setFlying(true);setReset(value=>value+1)}}>{t('preview.retry')} <Eye size={13}/></button>}</>:<><SeatBrowser sector={sector} unavailable={unavailable} legacyOnly={localRenderer} surface={surface} currency={event.currency}
 activeStand={activeStand} visibleSectors={visibleSectors} totalMatches={totalMatches} summaryById={summaryById}
 row={row} availableRows={availableRows} visibleSeats={visibleSeats} chosen={chosen} tabSeatId={seatGridTabId}
 filters={filters} canSelect={eventStatus==='open'} startingPrice={visibleSeats[0]?.price??selectedSector?.price??0}
 onStand={next=>{overview();setStand(next)}} onSector={selectSector} onOverview={overview} onRow={focusRow} onSeat={selectSeat}/>
 </>}</div>{view==='seat'&&seat&&<SeatPurchaseBar priceLabel={t(liveSeat?'preview.livePrice':'preview.demoPrice')} price={money(selectedPriceMinor,event.currency)}>{previewMode?<span className="draft-preview-readonly">{t('workspace.draft')}</span>:<button className="primary-button add-to-basket" disabled={editsLocked||!previewInBasket&&(!seat.available||!!eventMessage||basket.length>=event.selectionPolicy.maxSeats)} onClick={addSeat}><Ticket size={16}/>{reservationState.operation==='add'?t('basket.adding'):reservationState.operation==='remove'?t('basket.removing'):previewInBasket?t('preview.remove'):!seat.available?t('preview.occupied'):eventMessage?t(eventStatus==='sold-out'?'preview.eventSoldOut':'preview.eventClosed'):basket.length>=event.selectionPolicy.maxSeats?t('preview.limit',{max:event.selectionPolicy.maxSeats}):t('preview.add')}</button>}</SeatPurchaseBar>}<div className="panel-footer"><ShieldCheck size={14}/><span>{t('browse.footer')}</span></div></aside>
 </section>
 {!previewMode&&<><GroupFinder currency={event.currency} resolve={resolveCurrent} accept={candidate=>checkAddition(candidate.map(s=>s.id)).ok}
  ruleKey={`${rulePolicy.eventStatus}:${rulePolicy.preventSingleSeats}`} eventMessage={eventMessage} addLocked={editsLocked}
  scope={searchScope} scopeLabel={sector?t('browse.block',{sector}):standName} maxPrice={filters.maxPrice} basket={basket}
  onPreview={previewFromList} onAdd={addGroup}/>
 <Basket event={event} demo={localRenderer} state={reservationState} hold={ownHold} locked={editsLocked}
  seats={basket} ticketTypeBySeat={ticketTypeBySeat} message={basketMessage} checkoutAvailable={validCheckout}
  checkoutLocked={checkoutLocked} checkoutHasOrder={!!order} onRetry={()=>void retryBasket()}
  onTicketType={(seatId,ticketTypeId)=>void updateBasket('ticket',basketIds,uiMessage('notice.ticketChanged'),{...ticketTypeBySeat,[seatId]:ticketTypeId})}
  onRemove={removeSeat} onClear={()=>void updateBasket('clear',[],uiMessage('notice.cleared'))}
  onPreview={previewFromList} onReview={()=>void reviewBasket()}/>
 {purchase&&<SimulatedPurchasePanel receipt={purchase} saved={purchaseSaved} focusRevision={purchaseFocus} releasing={purchaseBusy}
  releaseUnresolved={samePurchaseHold||unresolvedDemoClear}
  onRelease={()=>void releaseDemoHold(purchase)} onContinue={()=>{document.querySelector<HTMLElement>('.experience')?.scrollIntoView({block:'start'});panel.current?.focus({preventScroll:true});}}/>}
 <CheckoutPanel checkout={checkout} event={event} orderHint={checkoutHint} resolve={resolveCurrent} onPreview={previewFromList}/></>}
 <div className="bottom-bar"><div className="bottom-caption"><span className="mini-plus">+</span><div><b>{t('experience.tagline')}</b><span>{t('experience.taglineDescription')}</span></div></div><button disabled={unavailable} className={`tour-button ${tour?'playing':''}`} onClick={()=>{enter3d();setTour(v=>!v)}}>{tour?<Pause size={13}/>:<Play size={13} fill="currentColor"/>}{tour?t('experience.stopTour'):t('experience.startTour')}<span>24 S</span></button></div>
 </main><footer><span>© 2026 SALESBEYOND</span><span>{t('experience.footer')} <span className="footer-dot">·</span> {t('experience.footerEmotion')}</span><span>{t('experience.location')} <ArrowUpRight size={11}/></span></footer>
 {comparisonOpen&&<Suspense fallback={null}><SeatComparisonDialog cards={comparison.cards} resolve={resolveCatalog} observations={sectionInventory.observations} presentation={capturePresentation} currency={event.currency} ownedIds={ownedIds} unavailable={unavailable} onClose={closeComparison} onClear={comparison.clear} onRemove={comparison.remove} onView={target=>{setComparisonOpen(false);previewFromList(resolveCurrent(target.id)??target);enter3d();}}/></Suspense>}
 {(info||review)&&<div className="modal-backdrop" onClick={()=>{setInfo(false);setReview(false)}}><section className="modal" ref={modal} role="dialog" aria-modal="true" aria-labelledby="about-title" onClick={e=>e.stopPropagation()}><button className="close-modal" aria-label={t('modal.close')} onClick={()=>{setInfo(false);setReview(false)}}><X/></button>{review?<><div className="eyebrow">{t('modal.selectionEyebrow')}</div><h2 id="about-title">{t('modal.selectionTitle',{count:basket.length})}</h2><p>{basket.map(s=>t('hold.seatDetails',{sector:s.sectorId,row:s.row,seat:s.number})).join('; ')}</p><strong className="review-total">{t('modal.total',{price:money(demoTotalMinor,event.currency)})}</strong><p>{t('modal.demoSummary')}</p><button className="primary-button" onClick={()=>setReview(false)}>{t('modal.back')} <ArrowRight size={16}/></button></>:<><div className="eyebrow">{t('modal.aboutEyebrow')}</div><h2 id="about-title">{t('modal.aboutTitle')}</h2><p>{t('modal.aboutDescription')}</p><p>{t('modal.aboutGeometry')}</p><button className="primary-button" onClick={()=>setInfo(false)}>{t('modal.explore')} <ArrowRight size={16}/></button></>}</section></div>}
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
 let checkoutEvent:DemoEvent|undefined,holdEvent:DemoEvent|undefined,cartEvent:DemoEvent|undefined;
 try{
  checkoutEvent=eventCatalog.find(event=>[checkoutStorageKey(event.id),checkoutAttemptStorageKey(event.id)]
   .some(key=>isCheckoutId(window.localStorage.getItem(key))));
  holdEvent=eventCatalog.find(event=>isCheckoutId(window.localStorage.getItem(cartHoldStorageKey(event.id))));
 }catch{/* Storage may be denied. */}
 try{cartEvent=eventCatalog.find(event=>readCartAttempt(window.sessionStorage,event.id));}catch{/* Storage may be denied. */}
 const ownedEvent=checkoutEvent??cartEvent??holdEvent;
 if(ownedEvent&&ownedEvent.id!==parsed.eventId){
  const canonicalSearch=canonicalEventSearch({...parsed,eventId:ownedEvent.id,seatId:null,renderer:'webgl'});
  return {...route,eventId:ownedEvent.id,seatId:null,checkoutHint:null,canonicalSearch,storedRedirect:checkoutEvent?'checkout' as const:'hold' as const};
 }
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
