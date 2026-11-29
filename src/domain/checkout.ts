import type {HoldItem} from '../integrations/seatHoldClient.ts';

export type CheckoutStatus = 'creating_checkout' | 'checkout_unknown' | 'pending_payment'
  | 'paid' | 'failed' | 'cancelled' | 'expired' | 'review_required';

/** Session-owned public view; never contains credentials or provider event bodies. */
export type CheckoutOrder = Readonly<{
  id: string;
  eventId: string;
  holdId: string;
  status: CheckoutStatus;
  currency: string;
  subtotalMinor: number;
  items: readonly Readonly<HoldItem>[];
  expiresAt: string | null;
  checkoutUrl?: string;
}>;

export type StartCheckout = Readonly<{eventId: string; holdId: string; idempotencyKey: string}>;

export function checkoutLocksSelection(status: CheckoutStatus): boolean {
  return status === 'creating_checkout' || status === 'checkout_unknown' || status === 'pending_payment';
}
