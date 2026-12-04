import assert from 'node:assert/strict';
import test from 'node:test';
import {eventCatalog, seatsForEvent} from '../data/event.ts';
import {stadiumSeats} from '../data/stadium.ts';
import {defaultClubWorkspaceDraft, type ClubWorkspaceDraft} from './clubWorkspaceDraft.ts';
import {projectClubDraftPreview, resolveClubDraftPreviewRoute} from './clubDraftPreview.ts';

function makeDraft(eventId = 'enea-demo'): ClubWorkspaceDraft {
  const draft = defaultClubWorkspaceDraft('poznan-demo', eventId)!;
  return {
    ...draft,
    title: '  Draft title  ',
    dateLabel: '  2027-01-02  ',
    salesState: 'paused',
    ticketTypes: draft.ticketTypes.map((ticket, index) => ({
      ...ticket,
      label: `Edited ${ticket.id}`,
      adjustmentMinor: index === 0 ? 125 : ticket.adjustmentMinor,
    })),
  };
}

test('projection validates draft and reprices canonical seats once in integer minor units', () => {
  const draft = makeDraft();
  const source = seatsForEvent(draft.eventId);
  const result = projectClubDraftPreview(draft, 'standard');
  assert.ok(result);
  assert.equal(result.event.title, 'Draft title');
  assert.equal(result.event.dateLabel, '2027-01-02');
  assert.equal(result.event.status, 'open');
  assert.equal(result.salesState, 'paused');
  assert.equal(result.ticketTypeId, 'standard');
  assert.deepEqual(result.event.ticketTypes.map(({id, label, adjustmentMinor}) => ({id, label, adjustmentMinor})), [
    {id: 'standard', label: 'Edited standard', adjustmentMinor: 0},
    {id: 'reduced', label: 'Edited reduced', adjustmentMinor: 0},
    {id: 'child', label: 'Edited child', adjustmentMinor: 0},
  ]);
  assert.equal(result.event.defaultTicketTypeId, 'standard');
  assert.equal(result.inventory.length, 38_078);
  for (const [index, seat] of result.inventory.entries()) {
    const baseMinor = Math.round(source[index].price * 100);
    assert.equal(seat.priceMinor, baseMinor + 125);
    assert.equal(seat.price, seat.priceMinor / 100);
    assert.equal(seat.inventoryStatus, undefined);
  }
  assert.equal(projectClubDraftPreview({...draft, ticketTypes: draft.ticketTypes.map(type => ({...type, adjustmentMinor: -1_000_001}))}), null);
  assert.equal(projectClubDraftPreview(draft, 'not-a-ticket'), null);
  assert.equal(projectClubDraftPreview(null as unknown as ClubWorkspaceDraft), null);
});

test('event B uses its canonical event base once and changing tariff selects one adjustment', () => {
  const draft = makeDraft('enea-demo-alt');
  const standard = projectClubDraftPreview(draft, 'standard');
  const reduced = projectClubDraftPreview(draft, 'reduced');
  assert.ok(standard && reduced);
  const baseSeat = seatsForEvent('enea-demo-alt')[0];
  const physicalSeat = stadiumSeats().find(seat => seat.id === baseSeat.id)!;
  assert.equal(baseSeat.price, Math.round(physicalSeat.price * 1.2));
  assert.equal(standard.inventory[0].priceMinor, Math.round(baseSeat.price * 100) + 125);
  assert.equal(reduced.inventory[0].priceMinor, Math.round(baseSeat.price * 100) - 1500);
  assert.equal(standard.event.catalogPriceMultiplier, eventCatalog.find(event => event.id === 'enea-demo-alt')!.catalogPriceMultiplier);
  assert.ok(standard.inventory.every(seat => Number.isSafeInteger(seat.priceMinor) && seat.priceMinor >= 0));
});

test('projection preserves every canonical seat ID and geometry without mutating fixtures', () => {
  const before = stadiumSeats();
  const result = projectClubDraftPreview(makeDraft(), 'reduced');
  assert.ok(result);
  assert.deepEqual(stadiumSeats(), before);
  assert.deepEqual(result.inventory.map(seat => seat.id), seatsForEvent('enea-demo').map(seat => seat.id));
  for (let index = 0; index < result.inventory.length; index += 1) {
    const projected = result.inventory[index];
    const original = before.find(seat => seat.id === projected.id)!;
    assert.deepEqual(projected.position, original.position);
    assert.equal(projected.sectorId, original.sectorId);
    assert.equal(projected.row, original.row);
    assert.equal(projected.number, original.number);
    assert.equal(projected.kind, original.kind);
  }
});

test('preview route requires explicit unique context, validates seat and drops unrelated keys', () => {
  const route = resolveClubDraftPreviewRoute('?workspace=preview&club=poznan-demo&event=enea-demo&lang=en&seat=101-1-1&checkout=resume&order=secret');
  assert.deepEqual(route, {
    clubId: 'poznan-demo', eventId: 'enea-demo', seatId: '101-1-1',
    canonicalSearch: '?workspace=preview&club=poznan-demo&event=enea-demo&lang=en&seat=101-1-1',
  });
  assert.equal(resolveClubDraftPreviewRoute('?workspace=preview&club=poznan-demo&event=enea-demo&seat=not-a-seat'), null);
  assert.equal(resolveClubDraftPreviewRoute('?workspace=preview&club=poznan-demo&event=enea-demo&seat=III-1-1'), null);
  assert.equal(resolveClubDraftPreviewRoute('?workspace=preview&club=poznan-demo&event=enea-demo&lang=fr'), null);
});

test('preview route rejects missing, unknown, duplicate, or renderer contexts without fallback', () => {
  for (const search of [
    '',
    '?workspace=preview&club=unknown&event=enea-demo',
    '?workspace=preview&club=poznan-demo&event=unknown',
    '?workspace=preview&club=poznan-demo',
    '?workspace=preview&workspace=preview&club=poznan-demo&event=enea-demo',
    '?workspace=preview&club=poznan-demo&club=club-demo&event=enea-demo',
    '?workspace=preview&club=poznan-demo&event=enea-demo&event=enea-demo-alt',
    '?workspace=preview&club=poznan-demo&event=enea-demo&seat=101-1-1&seat=101-1-1',
    '?workspace=preview&club=poznan-demo&event=enea-demo&lang=en&lang=pl',
    '?workspace=preview&club=poznan-demo&event=enea-demo&renderer=local',
    '?workspace=preview&club=poznan-demo&event=enea-demo&renderer=webgl',
    '?workspace=fan&club=poznan-demo&event=enea-demo',
  ]) assert.equal(resolveClubDraftPreviewRoute(search), null, search);
});
