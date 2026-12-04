import assert from 'node:assert/strict';
import test from 'node:test';
import {getSeat, resolveSeat} from '../data/stadium.ts';
import {
  capturePresentationKey, comparisonReducer, comparisonSeatData, encodedImageBytes, matchingCapture, thumbnailSize,
  MAX_IMAGE_BYTES, type ComparisonCard, type ComparisonState, type InventoryObservations, type SeatCaptureContext,
} from './seatComparison.ts';

const eventId = 'enea-demo';
const places = ['II-2-1-16', 'C1-54-125', '101-1-1', '101-1-2'];
const placeCard = (seatId: string, event = eventId): ComparisonCard => ({eventId: event, seatId, capture: null});
const initial: ComparisonState = {eventId, cards: [], notice: null};
const apply = (state: ComparisonState, action: Parameters<typeof comparisonReducer>[1]) => comparisonReducer(state, action, resolveSeat);
const presentation = {profile: 'poznan-demo', roof: true, crowd: false} as const;
const context = (seatId: string): SeatCaptureContext => ({eventId, seatId, navigationGeneration: 1, presentation, presentationKey: capturePresentationKey(presentation)});
const image = 'data:image/jpeg;base64,AA==';

test('comparison accepts only canonical places in this event and preserves the first three cards', () => {
  const cards = places.map(seatId => placeCard(seatId));
  let state = cards.slice(0, 3).reduce((current, card) => apply(current, {type:'add', card}), initial);
  state = apply(state, {type:'image', card: cards[0], capture:{context: context(cards[0].seatId), image}, refresh:false});
  const saved = state.cards[0];
  state = apply(state, {type:'add', card: placeCard(cards[0].seatId)});
  assert.equal(state.notice, 'duplicate');
  assert.equal(state.cards[0], saved);
  state = apply(state, {type:'add', card:cards[3]});
  assert.equal(state.notice, 'limit');
  assert.deepEqual(state.cards.map(card => card.seatId), places.slice(0,3));
  assert.equal(apply(state, {type:'add', card:placeCard(places[3], 'enea-demo-alt')}), state);
  assert.equal(apply(state, {type:'add', card:placeCard('broken')}), state);
  state = apply(state, {type:'remove', seatId:places[0]});
  assert.deepEqual(apply(state, {type:'add', card:cards[3]}).cards.map(card=>card.seatId), places.slice(1));
  assert.deepEqual(apply(state, {type:'clear'}).cards, []);
});

test('late thumbnail completion cannot cross seats, events or card removal and re-add', () => {
  const old = placeCard(places[0]);
  const current = placeCard(places[0]);
  const afterClear = apply(apply(initial, {type:'add', card:old}), {type:'clear'});
  const state = apply(afterClear, {type:'add', card:current});
  const completion = {type:'image', card:old, capture:{context:context(old.seatId), image}, refresh:false} as const;
  assert.equal(apply(state, completion), state);
  assert.equal(apply(state, {...completion, card:current, capture:{context:context(places[1]), image}}), state);
  assert.equal(apply(state, {...completion, card:current, capture:{context:{...context(old.seatId), eventId:'enea-demo-alt'}, image}}), state);
  const saved = apply(state, {...completion, card:current});
  const newPresentation = {...presentation, crowd:true};
  const refreshed = apply(saved,{type:'image',card:saved.cards[0],capture:{context:{...context(current.seatId),presentation:newPresentation,presentationKey:capturePresentationKey(newPresentation)},image},refresh:true});
  assert.equal(refreshed.cards.length,1);
  assert.equal(refreshed.cards[0].capture?.context.presentation.crowd,true);
  assert.equal(refreshed.notice,'refreshed');
});

test('live preview accepts the complete originating context even after revisiting the same seat', () => {
  const active = context(places[0]);
  assert.ok(matchingCapture(active, {...active}));
  for (const old of [
    {...active, eventId: 'enea-demo-alt'}, {...active, seatId: places[1]}, {...active, navigationGeneration: 0},
    {...active, presentationKey: capturePresentationKey({...active.presentation, roof:false})},
  ]) assert.equal(matchingCapture(active,old),false);
  assert.equal(matchingCapture(null,active),false);
});

test('freshness and exact base prices are section-scoped and a later failure invalidates availability', () => {
  const seatA = getSeat('II-2',1,16), seatB = getSeat('101',1,1);
  const cardA = placeCard(seatA.id), cardB = placeCard(seatB.id);
  const at = 100_000;
  const a = {acceptedAt:at, failed:false, seats:[{...seatA, priceMinor:12_345, inventoryStatus:'held', ownedHold:true}] } as const;
  const b = {acceptedAt:at + 20_000, failed:false, seats:[{...seatB, priceMinor:82_119, inventoryStatus:'available', ownedHold:false}] } as const;
  const observed: InventoryObservations = {eventId, bySection: {[seatA.sectorId]:a, [seatB.sectorId]:b}};
  const future = at + 30_000;
  assert.deepEqual(comparisonSeatData(cardA, seatA, observed, at), {priceMinor:12_345,inventoryStatus:'held',acceptedAt:at,expiresAt:future});
  assert.deepEqual(comparisonSeatData(cardA, seatA, observed, future), {priceMinor:Math.round(seatA.price*100),inventoryStatus:null,acceptedAt:at,expiresAt:null});
  assert.equal(comparisonSeatData(cardB,seatB,observed,future).priceMinor,82_119);
  const failed = {...observed, bySection: {...observed.bySection, [seatB.sectorId]: {...b, failed:true}}};
  assert.equal(comparisonSeatData(cardB,seatB,failed,future).inventoryStatus,null);
  assert.equal(comparisonSeatData(cardB,seatB,failed,future).acceptedAt,b.acceptedAt);
  assert.equal(comparisonSeatData(cardB,seatB,{...observed,eventId:'enea-demo-alt'},future).acceptedAt,null);
  const undated = {...observed, bySection: {[seatB.sectorId]: {...b,acceptedAt:null}}};
  assert.equal(comparisonSeatData(cardB,seatB,undated,future).inventoryStatus,null);
});

test('thumbnail limits count JPEG or PNG payload bytes and preserve aspect within both axes', () => {
  const makeData = (length: number) => `data:image/jpeg;base64,${Buffer.alloc(length).toString('base64')}`;
  assert.equal(encodedImageBytes(makeData(MAX_IMAGE_BYTES)),MAX_IMAGE_BYTES);
  assert.equal(encodedImageBytes(makeData(MAX_IMAGE_BYTES + 1)),MAX_IMAGE_BYTES + 1);
  assert.equal(encodedImageBytes('data:image/png;base64,AAA='),2);
  assert.equal(encodedImageBytes('data:image/svg+xml;base64,AAAA'),Infinity);
  assert.deepEqual(thumbnailSize(1400,800),{width:630,height:360});
  assert.deepEqual(thumbnailSize(1920,360),{width:640,height:120});
  assert.deepEqual(thumbnailSize(320,320),{width:320,height:320});
  assert.equal(thumbnailSize(0,200),null);
  const card = placeCard(places[0]);
  const state = apply(initial, {type:'add',card});
  assert.equal(apply(state, {type:'image', card, capture:{context:context(card.seatId),image:makeData(MAX_IMAGE_BYTES+1)}, refresh:false}),state);
});
