import {useEffect,useRef,useState} from 'react';
import {createSeatHoldClient} from '../integrations/seatHoldClient.ts';
import {createLiveHoldFlow,type LiveHoldState} from '../domain/liveHold.ts';
import type {Seat} from '../data/stadium.ts';
import type {TicketSelection} from '../integrations/seatHoldClient.ts';
export function useLiveHold(catalog:readonly Seat[],enabled:boolean,createClient:typeof createSeatHoldClient=createSeatHoldClient,eventId='enea-demo',checkoutLocked=()=>false){
 const flow=useRef<ReturnType<typeof createLiveHoldFlow>|null>(null);
 const [mode,setMode]=useState<'loading'|'demo'|'service'|'unavailable'>(enabled?'loading':'demo');
 const [state,setState]=useState<LiveHoldState|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  let current=true;let dispose:(()=>void)|undefined;
  const client=createClient();
  void client.status().then(status=>{
   if(!current)return;
   if(!status.configured){setMode('demo');return;}
   let storage:Storage|undefined;
   try{storage=window.localStorage;}catch{/* Server ownership and session discovery do not require local persistence. */}
   const owned=createLiveHoldFlow({client,catalog,eventId,storage});flow.current=owned;
   const update=()=>{if(current)setState(owned.getState());};
   const unsubscribe=owned.subscribe(update);dispose=()=>{unsubscribe();owned.dispose();};
   setMode('service');update();void owned.restore();
  }).catch(()=>{if(current)setMode('unavailable');});
  return()=>{current=false;dispose?.();flow.current=null;};
 },[catalog,enabled,eventId,createClient]);
 useEffect(()=>{
  if(mode!=='service')return;
  const refresh=()=>{const owned=flow.current,current=owned?.getState();if(current?.phase==='active'&&!current.operation)void owned?.refresh();};
  const interval=window.setInterval(refresh,15000);
  window.addEventListener('focus',refresh);
  return()=>{clearInterval(interval);window.removeEventListener('focus',refresh);};
 },[mode]);
 return {
  mode,state,getState:()=>flow.current?.getState(),
  quote:(items:readonly string[]|readonly TicketSelection[],avoidSingle:boolean)=>{if(!checkoutLocked())return flow.current?.quote(items,avoidSingle);},
  invalidateQuote:()=>flow.current?.invalidateQuote(),
  create:()=>{if(!checkoutLocked())return flow.current?.create();},
  retry:()=>{if(!checkoutLocked())return flow.current?.retry();},
  refresh:()=>flow.current?.refresh(),
  release:()=>{if(!checkoutLocked())return flow.current?.release();},
 };
}
