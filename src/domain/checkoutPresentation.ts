import type {ClubPresentationId} from '../data/clubPresentation.ts';
import type {Locale} from './locale.ts';
import {isCheckoutId} from '../integrations/checkoutClient.ts';

const storageKey = 'salesbeyond:checkout-presentation';
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;

export function saveCheckoutPresentation(storage: StorageAccess, order: {id: string; eventId: string}, locale: Locale, search: string) {
  const club = new URLSearchParams(search).get('club');
  storage.setItem(storageKey, JSON.stringify({
    eventId: order.eventId,
    orderId: order.id.toLowerCase(),
    locale,
    club: club === 'poznan-demo' || club === 'club-demo' ? club : null,
  }));
}

export function restoreCheckoutPresentation(storage: StorageAccess, current: URL): URL {
  const orderId = current.searchParams.get('checkout');
  const eventId = current.searchParams.get('event');
  if (!isCheckoutId(orderId) || !eventId || current.searchParams.get('renderer') === 'local') return current;
  const raw = storage.getItem(storageKey);
  if (!raw) return current;
  const saved: Partial<{eventId: string; orderId: string; locale: Locale; club: ClubPresentationId}> | null = JSON.parse(raw);
  if (saved?.eventId !== eventId || saved.orderId !== orderId.toLowerCase()) return current;
  const restored = new URL(current);
  if (!restored.searchParams.has('lang') && (saved.locale === 'en' || saved.locale === 'pl')) {
    restored.searchParams.set('lang', saved.locale);
  }
  if (!restored.searchParams.has('club') && (saved.club === 'poznan-demo' || saved.club === 'club-demo')) {
    restored.searchParams.set('club', saved.club);
  }
  return restored;
}
