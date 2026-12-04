import type {BuyerTicketOrder} from './buyerOrders.ts';
import {isLocale, type Locale} from './locale.ts';
import {formatMoney} from './format.ts';
import {eventCatalog, isSeatInEvent} from '../data/event.ts';
import {resolveSeat, type Seat} from '../data/stadium.ts';

export type DemoTicket = Readonly<{
  eventId: string;
  locale: Locale;
  title: string;
  dateLabel: string;
  warning: string;
  items: readonly Readonly<{place: string; ticketType: string; amount: string}>[];
  total: string;
}>;

const eventLabels = {
  'enea-demo': {
    pl: {title: 'Spotkanie demonstracyjne A', date: 'Termin demo · jesień 2026'},
    en: {title: 'Demonstration event A', date: 'Demo date · autumn 2026'},
  },
  'enea-demo-alt': {
    pl: {title: 'Spotkanie demonstracyjne B', date: 'Termin demo · wiosna 2027'},
    en: {title: 'Demonstration event B', date: 'Demo date · spring 2027'},
  },
} as const;

const text = {
  pl: {warning: 'DEMO — NIE JEST BILETEM WSTĘPU', section: 'Sektor', row: 'Rząd', seat: 'Miejsce', standard: 'Normalny', reduced: 'Ulgowy', child: 'Dziecko', wheelchair: 'Miejsce dla osoby na wózku', companion: 'Miejsce dla osoby towarzyszącej'},
  en: {warning: 'DEMO — NOT VALID FOR ADMISSION', section: 'Section', row: 'Row', seat: 'Seat', standard: 'Standard', reduced: 'Concession', child: 'Child', wheelchair: 'Wheelchair space', companion: 'Companion seat'},
} as const;

export function demoEventTitle(eventId: string, locale: Locale): string | null {
  if (!isLocale(locale) || !Object.hasOwn(eventLabels, eventId)) return null;
  return eventLabels[eventId as keyof typeof eventLabels][locale].title;
}

function ticketTypeLabel(id: string, locale: Locale): string | null {
  const labels = text[locale];
  if (id === 'standard') return labels.standard;
  if (id === 'reduced') return labels.reduced;
  if (id === 'child') return labels.child;
  return null;
}

/** Build a printable ticket only from a paid session-owned order snapshot. This is not authorization. */
export function createDemoTicket(order: BuyerTicketOrder, expectedEventId: string, locale: Locale): DemoTicket | null {
  if (!order || order.status !== 'paid' || !isLocale(locale) || typeof expectedEventId !== 'string') return null;
  if (order.eventId !== expectedEventId || !Number.isSafeInteger(order.subtotalMinor) || order.subtotalMinor < 0) return null;

  // Resolve by exact membership; resolveEvent deliberately falls back and is unsuitable here.
  const event = eventCatalog.find((candidate) => candidate.id === expectedEventId);
  if (!event || event.id !== order.eventId || order.currency !== event.currency) return null;
  if (!Array.isArray(order.items) || order.items.length < 1 || order.items.length > 10) return null;

  const seen = new Set<string>();
  let sum = 0;
  const snapshot: DemoTicketSnapshotItem[] = [];
  for (const item of order.items) {
    if (!item || typeof item.seatId !== 'string' || seen.has(item.seatId)
      || !Number.isSafeInteger(item.priceMinor) || item.priceMinor < 0
      || typeof item.ticketTypeId !== 'string') return null;
    if (!isSeatInEvent(event.id, item.seatId)) return null;
    const seat = resolveSeat(item.seatId);
    const type = event.ticketTypes.find((candidate) => candidate.id === item.ticketTypeId);
    const localizedType = ticketTypeLabel(item.ticketTypeId, locale);
    if (!seat || !type || !localizedType || (item.kind !== undefined && item.kind !== seat.kind)) return null;
    if (item.kind !== undefined && item.kind !== 'seat' && item.kind !== 'wheelchair_bay' && item.kind !== 'companion_seat') return null;
    sum += item.priceMinor;
    if (!Number.isSafeInteger(sum)) return null;
    seen.add(item.seatId);
    snapshot.push({seat, ticketTypeLabel: localizedType, priceMinor: item.priceMinor});
  }
  if (sum !== order.subtotalMinor) return null;
  return formatDemoTicketSnapshot(event.id, locale, order.currency, order.subtotalMinor, snapshot);
}

type DemoTicketSnapshotItem = Readonly<{
  seat: Pick<Seat, 'sectorId' | 'row' | 'number' | 'kind'>;
  ticketTypeLabel: string;
  priceMinor: number;
}>;

/** Format snapshot items already validated by the respective purchase or order path. */
export function formatDemoTicketSnapshot(
  eventId: string, locale: Locale, currency: string, subtotalMinor: number, items: readonly DemoTicketSnapshotItem[],
): DemoTicket | null {
  if (!isLocale(locale) || !Object.hasOwn(eventLabels, eventId)) return null;
  const labels = eventLabels[eventId as keyof typeof eventLabels][locale];
  const words = text[locale];
  const copy = items.map(({seat, ticketTypeLabel, priceMinor}) => {
    const place = `${words.section} ${seat.sectorId} · ${words.row} ${seat.row} · ${words.seat} ${seat.number}`;
    const accessibilityLabel = seat.kind === 'wheelchair_bay'
      ? words.wheelchair
      : seat.kind === 'companion_seat' ? words.companion : null;
    const ticketType = accessibilityLabel ? `${ticketTypeLabel} · ${accessibilityLabel}` : ticketTypeLabel;
    return Object.freeze({place, ticketType, amount: formatMoney(locale, priceMinor, currency)});
  });
  return Object.freeze({
    eventId,
    locale,
    title: labels.title,
    dateLabel: labels.date,
    warning: words.warning,
    items: Object.freeze(copy),
    total: formatMoney(locale, subtotalMinor, currency),
  });
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[character]!));
}

/** Render a self-contained, script-free SVG ticket. */
export function ticketToSvg(ticket: DemoTicket): string {
  if (!Array.isArray(ticket.items) || ticket.items.length < 1 || ticket.items.length > 10) throw new RangeError('ticket must contain one to ten items');
  const rows = ticket.items.map((item, index) => {
    const y = 224 + index * 52;
    return `  <text x="32" y="${y}" class="body">${escapeXml(item.place)}</text>\n  <text x="568" y="${y}" text-anchor="end" class="body">${escapeXml(item.amount)}</text>\n  <text x="32" y="${y + 20}" class="body muted">${escapeXml(item.ticketType)}</text>`;
  }).join('\n');
  const totalY = 252 + ticket.items.length * 52;
  const height = totalY + 82;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${height}" viewBox="0 0 600 ${height}" role="img" aria-labelledby="ticket-title ticket-description">
  <title id="ticket-title">${escapeXml(ticket.title)}</title>
  <desc id="ticket-description">${escapeXml(ticket.warning)}</desc>
  <rect width="600" height="${height}" rx="20" fill="#fff" stroke="#d1d5db" stroke-width="2"/>
  <text x="32" y="48" class="brand">Beyond</text>
  <text x="32" y="83" class="title">${escapeXml(ticket.title)}</text>
  <text x="32" y="112" class="body muted">${escapeXml(ticket.dateLabel)}</text>
  <rect x="24" y="132" width="552" height="42" rx="7" fill="#fff1f2"/>
  <text x="300" y="159" text-anchor="middle" class="warning">${escapeXml(ticket.warning)}</text>
  <text x="32" y="204" class="label">${ticket.locale === 'pl' ? 'MIEJSCE / TYP' : 'PLACE / TYPE'}</text>
  <text x="568" y="204" text-anchor="end" class="label">${ticket.locale === 'pl' ? 'KWOTA' : 'AMOUNT'}</text>
${rows}
  <line x1="32" y1="${totalY - 14}" x2="568" y2="${totalY - 14}" stroke="#d1d5db"/>
  <text x="32" y="${totalY + 20}" class="total-label">${ticket.locale === 'pl' ? 'RAZEM' : 'TOTAL'}</text>
  <text x="568" y="${totalY + 20}" text-anchor="end" class="total">${escapeXml(ticket.total)}</text>
  <style>.brand{font:700 22px Arial,sans-serif;fill:#21558c}.title{font:700 21px Arial,sans-serif;fill:#111827}.body{font:14px Arial,sans-serif;fill:#111827}.muted{fill:#4b5563}.label{font:700 11px Arial,sans-serif;letter-spacing:1px;fill:#6b7280}.warning{font:700 12px Arial,sans-serif;fill:#9f1239}.total-label{font:700 15px Arial,sans-serif;fill:#111827}.total{font:700 19px Arial,sans-serif;fill:#111827}</style>
</svg>`;
}
