import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultClubWorkspaceDraft, type ClubWorkspaceDraft} from './clubWorkspaceDraft.ts';
import {decodeClubDraftTransfer, encodeClubDraftTransfer, MAX_DRAFT_FILE_BYTES} from './clubDraftTransfer.ts';

function draftFor(clubId: string, eventId: string): ClubWorkspaceDraft {
  const draft = defaultClubWorkspaceDraft(clubId, eventId);
  assert.ok(draft);
  return {...draft, title: 'Żółć i mecz', dateLabel: '12 grudnia', salesState: 'paused',
    ticketTypes: draft.ticketTypes.map((ticket, index) => ({...ticket, adjustmentMinor: index === 0 ? 123 : ticket.adjustmentMinor}))};
}

test('transfer round trips edited drafts for both clubs and neutral profiles', () => {
  for (const [clubId, eventId] of [['poznan-demo', 'enea-demo'], ['club-demo', 'enea-demo-alt']] as const) {
    const source = draftFor(clubId, eventId);
    const encoded = encodeClubDraftTransfer(source, clubId, eventId);
    assert.ok(encoded);
    assert.match(encoded.json, /^\{/);
    assert.ok(encoded.json.endsWith('\n'));
    assert.equal(new TextEncoder().encode(encoded.json).byteLength <= MAX_DRAFT_FILE_BYTES, true);
    assert.equal(encoded.filename, `club-draft-${clubId}-${eventId}.json`);
    assert.deepEqual(decodeClubDraftTransfer(encoded.json, clubId, eventId), source);
  }
});

test('decode rejects wrong context, version, extra keys, unknown types, and negative effective prices', () => {
  const source = draftFor('poznan-demo', 'enea-demo');
  const raw = JSON.stringify(source);
  assert.equal(decodeClubDraftTransfer(raw, 'club-demo', 'enea-demo'), null);
  assert.equal(decodeClubDraftTransfer(JSON.stringify({...source, version: 2}), 'poznan-demo', 'enea-demo'), null);
  assert.equal(decodeClubDraftTransfer(JSON.stringify({...source, extra: true}), 'poznan-demo', 'enea-demo'), null);
  assert.equal(decodeClubDraftTransfer(JSON.stringify({...source, ticketTypes: source.ticketTypes.map((type, i) => i ? type : {...type, id: 'mystery'})}), 'poznan-demo', 'enea-demo'), null);
  assert.equal(decodeClubDraftTransfer(JSON.stringify({...source, ticketTypes: source.ticketTypes.map((type, i) => i ? type : {...type, adjustmentMinor: -1_000_000})}), 'poznan-demo', 'enea-demo'), null);
});

test('decode and encode reject malformed, unsafe context, and UTF-8 oversized data', () => {
  assert.equal(decodeClubDraftTransfer('{', 'poznan-demo', 'enea-demo'), null);
  assert.equal(decodeClubDraftTransfer(' '.repeat(MAX_DRAFT_FILE_BYTES + 1), 'poznan-demo', 'enea-demo'), null);
  const source = draftFor('poznan-demo', 'enea-demo');
  const unicodeOversize = JSON.stringify({...source, title: 'é'.repeat(10_001)});
  assert.ok(unicodeOversize.length <= MAX_DRAFT_FILE_BYTES);
  assert.equal(new TextEncoder().encode(unicodeOversize).byteLength > MAX_DRAFT_FILE_BYTES, true);
  assert.equal(decodeClubDraftTransfer(unicodeOversize, 'poznan-demo', 'enea-demo'), null);
  assert.equal(encodeClubDraftTransfer(source, '../poznan-demo', 'enea-demo'), null);
  assert.equal(encodeClubDraftTransfer(source, 'poznan-demo', 'enea-demo-alt'), null);
});
