import type {DemoEvent} from '../data/event.ts';
import {readSimulatedPurchases, type SimulatedPurchase} from './simulatedPurchase.ts';

export type LibraryReceipt = Readonly<{
  key: string;
  eventTitle: string;
  receipt: SimulatedPurchase;
}>;

/** Build the existing local ticket library without rereading the active event. */
export function readDemoTicketLibrary(
  storage: Pick<Storage, 'getItem'>,
  events: readonly DemoEvent[],
  activeEventId: string,
  activeHistory: readonly SimulatedPurchase[],
): readonly LibraryReceipt[] {
  const receipts: LibraryReceipt[] = [];
  for (const event of events) {
    const history = event.id === activeEventId
      ? activeHistory
      : readSimulatedPurchases(storage, event.id);
    for (const receipt of history) {
      receipts.push({key: `${event.id}:${receipt.id}`, eventTitle: event.title, receipt});
    }
  }
  return receipts.sort((a, b) => Date.parse(b.receipt.createdAt) - Date.parse(a.receipt.createdAt));
}
