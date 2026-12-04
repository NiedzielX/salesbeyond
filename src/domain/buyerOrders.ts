import type {CheckoutOrder, CheckoutStatus} from './checkout.ts';

/** A browser session owns these records; neither ID nor cursor is an access token. */
export type BuyerOrderSummary = Readonly<{
  id: string;
  eventId: string;
  status: CheckoutStatus;
  /** Canonical UTC timestamp, including PostgreSQL's six microsecond digits. */
  createdAt: string;
  currency: string;
  subtotalMinor: number;
  itemCount: number;
}>;

/** Minimal order data needed by paid-only demonstration ticket fulfillment. */
export type BuyerTicketOrder = Pick<CheckoutOrder,
  'id' | 'eventId' | 'status' | 'currency' | 'subtotalMinor' | 'items'>;

export type BuyerOrderPage = Readonly<{
  orders: readonly BuyerOrderSummary[];
  nextCursor: string | null;
}>;
