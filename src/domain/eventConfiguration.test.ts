import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultEvent} from '../data/event.ts';
import type {SeatInventory} from '../integrations/seatHoldClient.ts';
import {eventWithInventoryConfiguration} from './eventConfiguration.ts';

const inventory:SeatInventory={eventId:defaultEvent.id,status:'open',version:2,currency:'PLN',maxSeats:6,holdSeconds:600,preventSingle:true,selectionPolicy:{minSeats:2,maxSeats:6,companionPolicy:'optional'},ticketTypes:[{id:'standard',label:'Normalny live',adjustmentMinor:0}],defaultTicketTypeId:'standard',sections:[]};
test('pełna konfiguracja inventory staje się źródłem polityki i cennika',()=>{
 const configured=eventWithInventoryConfiguration(defaultEvent,inventory);
 assert.deepEqual(configured.selectionPolicy,inventory.selectionPolicy);
 assert.deepEqual(configured.ticketTypes,inventory.ticketTypes);
 assert.equal(configured.preventSingleSeats,true);
 assert.equal(configured.title,defaultEvent.title);
});
test('legacy i obcy event zachowują statyczny fallback',()=>{
 const {selectionPolicy:_,ticketTypes:__,defaultTicketTypeId:___,...legacy}=inventory;
 assert.equal(eventWithInventoryConfiguration(defaultEvent,legacy),defaultEvent);
 assert.equal(eventWithInventoryConfiguration(defaultEvent,{...inventory,eventId:'other'}),defaultEvent);
});
