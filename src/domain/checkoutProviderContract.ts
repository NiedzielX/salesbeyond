import type {OrderState} from './orderContract.ts';

declare const verifiedPaymentEvent: unique symbol;

export type NormalizedPaymentEvent = Readonly<{
  providerId: string;
  providerEventId: string;
  orderId: string;
} & (
  | {kind: 'paid'; amountMinor: number; currency: string}
  | {kind: 'failed' | 'refund_notice'}
)>;

export type VerifiedPaymentEvent = NormalizedPaymentEvent & {readonly [verifiedPaymentEvent]: true};

type CheckoutOrder = Pick<OrderState, 'id' | 'snapshot' | 'reservationDeadlineMs'>;

export interface CheckoutProviderAdapter<Notification> {
  createCheckout(order: CheckoutOrder, adapterIdempotencyKey: string): Promise<Readonly<{
    providerReference: string;
    checkoutUrl: string;
  }>>;

  /**
   * The trusted adapter may assert the brand only after verifying the signature
   * over the raw body, enforcing timestamp/replay rules, and matching the provider
   * reference to the order's checkout attempt. The caller can supply persisted
   * checkout context when invoking the adapter.
   * Return null for rejected or unsupported notifications. The reducer checks
   * paid amounts and currencies against the order snapshot before confirmation.
   */
  verifyPaymentEvent(notification: Notification): Promise<VerifiedPaymentEvent | null>;
}

export function checkoutIdempotencyKey(order: Pick<OrderState, 'id'>): string {
  return `checkout:create:${order.id}`;
}
