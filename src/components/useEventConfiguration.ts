import {useEffect,useState} from 'react';
import type {DemoEvent} from '../data/event.ts';
import {eventWithInventoryConfiguration} from '../domain/eventConfiguration.ts';
import {createSeatHoldClient} from '../integrations/seatHoldClient.ts';

/** Load the small whole-event inventory header; late responses cannot cross events. */
export function useEventConfiguration(catalogEvent:DemoEvent,enabled=true,createClient:typeof createSeatHoldClient=createSeatHoldClient){
 const [configured,setConfigured]=useState(()=>({eventId:catalogEvent.id,event:catalogEvent}));
 useEffect(()=>{
  let disposed=false;setConfigured({eventId:catalogEvent.id,event:catalogEvent});
  if(!enabled)return()=>{disposed=true;};
  const client=createClient();
  void client.inventory(catalogEvent.id).then(inventory=>{if(!disposed)setConfigured({eventId:catalogEvent.id,event:eventWithInventoryConfiguration(catalogEvent,inventory)});}).catch(()=>{/* Static demo configuration is the explicit fail-safe. */});
  return()=>{disposed=true;};
 },[catalogEvent,enabled,createClient]);
 return configured.eventId===catalogEvent.id?configured.event:catalogEvent;
}
