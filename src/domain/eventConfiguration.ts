import type {DemoEvent} from '../data/event.ts';
import type {SeatInventory} from '../integrations/seatHoldClient.ts';

/** Apply only a fully validated, event-scoped backend configuration. */
export function eventWithInventoryConfiguration(event:DemoEvent,inventory:SeatInventory):DemoEvent{
 if(inventory.eventId!==event.id||inventory.currency!==event.currency||!inventory.selectionPolicy||!inventory.ticketTypes||!inventory.defaultTicketTypeId)return event;
 return {...event,
  selectionPolicy:{...inventory.selectionPolicy},
  ticketTypes:inventory.ticketTypes.map(ticket=>({...ticket})),
  defaultTicketTypeId:inventory.defaultTicketTypeId,
  preventSingleSeats:inventory.preventSingle,
 };
}
