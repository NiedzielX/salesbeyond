import assert from 'node:assert/strict';
import test from 'node:test';
import type {CheckoutOrder} from './checkout.ts';
import {createDemoTicket, ticketToSvg} from './ticketFulfillment.ts';
import type {DemoTicket} from './ticketFulfillment.ts';

function order(overrides: Partial<CheckoutOrder> = {}): CheckoutOrder {
  return {
    id: 'order-secret', eventId: 'enea-demo', holdId: 'hold-secret', status: 'paid', currency: 'PLN',
    subtotalMinor: 6500,
    items: [{seatId: '101-1-1', priceMinor: 6500, ticketTypeId: 'standard', kind: 'seat'}],
    expiresAt: null,
    ...overrides,
  };
}

test('only a paid order for the exact known event with a safe snapshot sum creates a ticket', () => {
  assert.equal(createDemoTicket(order({status: 'pending_payment'}), 'enea-demo', 'pl'), null);
  assert.equal(createDemoTicket(order(), 'enea-demo-alt', 'pl'), null);
  assert.equal(createDemoTicket(order({eventId: 'unknown-event'}), 'unknown-event', 'pl'), null);
  assert.equal(createDemoTicket(order({subtotalMinor: 6501}), 'enea-demo', 'pl'), null);
  assert.equal(createDemoTicket(order({currency: 'USD'}), 'enea-demo', 'pl'), null);
  assert.equal(createDemoTicket(order({items: [{seatId: 'not-a-seat', priceMinor: 6500, ticketTypeId: 'standard'}]}), 'enea-demo', 'pl'), null);
  assert.equal(createDemoTicket(order({items: [{seatId: '101-1-1', priceMinor: 6500, ticketTypeId: 'unknown'}]}), 'enea-demo', 'pl'), null);
  assert.equal(createDemoTicket(order({items: [{seatId: '101-1-1', priceMinor: Number.MAX_SAFE_INTEGER + 1, ticketTypeId: 'standard'}], subtotalMinor: Number.MAX_SAFE_INTEGER + 1}), 'enea-demo', 'pl'), null);
});

test('both catalog events retain their own locale labels and snapshot prices', () => {
  const first = createDemoTicket(order(), 'enea-demo', 'en');
  assert.ok(first);
  assert.equal(first.title, 'Demonstration event A');
  assert.equal(first.dateLabel, 'Demo date · autumn 2026');
  assert.equal(first.items[0].place, 'Section 101 · Row 1 · Seat 1');
  assert.match(first.total, /65/);

  const secondOrder = order({eventId: 'enea-demo-alt', subtotalMinor: 4321, items: [{seatId: '101-1-1', priceMinor: 4321, ticketTypeId: 'reduced'}]});
  const second = createDemoTicket(secondOrder, 'enea-demo-alt', 'pl');
  assert.ok(second);
  assert.equal(second.title, 'Spotkanie demonstracyjne B');
  assert.equal(second.dateLabel, 'Termin demo · wiosna 2027');
  assert.equal(second.items[0].ticketType, 'Ulgowy');
  assert.equal(second.items[0].amount, '43,21 zł');
  assert.equal(second.total, '43,21 zł');
});

test('accessible platform and companion labels keep the snapshot ticket type', () => {
  const accessible = order({
    subtotalMinor: 10000,
    items: [
      {seatId: 'I-3-23-35', priceMinor: 6000, ticketTypeId: 'reduced', kind: 'wheelchair_bay'},
      {seatId: 'I-3-23-36', priceMinor: 4000, ticketTypeId: 'standard', kind: 'companion_seat'},
    ],
  });
  const ticket = createDemoTicket(accessible, 'enea-demo', 'en');
  assert.ok(ticket);
  assert.equal(ticket.items[0].place, 'Section I-3 · Row 23 · Seat 35');
  assert.equal(ticket.items[0].ticketType, 'Concession · Wheelchair space');
  assert.equal(ticket.items[1].ticketType, 'Standard · Companion seat');
});

test('minor-unit formatting preserves a safe integer remainder', () => {
  const amount = Number.MAX_SAFE_INTEGER;
  const ticket = createDemoTicket(order({subtotalMinor: amount, items: [{seatId: '101-1-1', priceMinor: amount, ticketTypeId: 'standard'}]}), 'enea-demo', 'en');
  assert.ok(ticket);
  assert.match(ticket.total.replace(/\D/g, ''), new RegExp(String(amount)));
  assert.equal(ticket.items[0].amount, ticket.total);
});

test('SVG escapes XML, scales to ten items, and contains no private order data or active resources', () => {
  const injected: DemoTicket = {
    eventId: 'enea-demo', locale: 'en', title: 'A & <B> "match"', dateLabel: "today's fixture",
    warning: 'DEMO — NOT VALID FOR ADMISSION',
    items: Array.from({length: 10}, (_, i) => ({place: `Section ${i + 1}`, ticketType: 'Standard & <child>', amount: '£12.34'})),
    total: '£123.40',
  };
  const svg = ticketToSvg(injected);
  assert.match(svg, /A &amp; &lt;B&gt; &quot;match&quot;/);
  assert.match(svg, /today&apos;s fixture/);
  assert.match(svg, /Standard &amp; &lt;child&gt;/);
  assert.match(svg, /height="854"/);
  assert.equal((svg.match(/<text x="32" y="\d+" class="body">Section/g) ?? []).length, 10);
  assert.doesNotMatch(svg, /<script|href=|order-secret|hold-secret/);
  const real = createDemoTicket(order(), 'enea-demo', 'pl');
  assert.ok(real);
  const realSvg = ticketToSvg(real);
  assert.doesNotMatch(realSvg, /order-secret|hold-secret|orderId|provider|customer/i);
  assert.match(realSvg, /DEMO — NIE JEST BILETEM WSTĘPU/);
});
