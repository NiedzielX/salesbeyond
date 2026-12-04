import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultClubWorkspaceDraft,
  formatWorkspaceAmount,
  parseWorkspaceAmount,
  readClubWorkspaceDraft,
  saveClubWorkspaceDraft,
  validateClubWorkspaceDraft,
  type ClubWorkspaceDraft,
} from './clubWorkspaceDraft.ts';

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function editedDraft(clubId = 'poznan-demo', eventId = 'enea-demo'): ClubWorkspaceDraft {
  const draft = defaultClubWorkspaceDraft(clubId, eventId)!;
  return {
    ...draft,
    title: '  Mecz pokazowy  ',
    dateLabel: '  12 grudnia 2026  ',
    salesState: 'paused',
    ticketTypes: draft.ticketTypes.map((ticket, index) => ({
      ...ticket,
      label: `${ticket.label} edycja`,
      adjustmentMinor: index === 0 ? 125 : ticket.adjustmentMinor,
    })),
  };
}

test('default drafts use known fixtures and are deeply frozen', () => {
  const first = defaultClubWorkspaceDraft('poznan-demo', 'enea-demo');
  const second = defaultClubWorkspaceDraft('club-demo', 'enea-demo-alt');
  assert.ok(first && second);
  assert.equal(first.title, 'Spotkanie demonstracyjne A');
  assert.equal(first.salesState, 'open');
  assert.deepEqual(first.ticketTypes.map(({id}) => id), ['standard', 'reduced', 'child']);
  assert.equal(Object.isFrozen(first), true);
  assert.equal(Object.isFrozen(first.ticketTypes), true);
  assert.equal(Object.isFrozen(first.ticketTypes[0]), true);
  assert.equal(defaultClubWorkspaceDraft('unknown', 'enea-demo'), null);
  assert.equal(defaultClubWorkspaceDraft('poznan-demo', 'unknown'), null);
});

test('edited drafts validate canonically, trim text, and preserve independent storage keys', () => {
  const store = new MemoryStorage();
  const first = editedDraft();
  const otherClub = editedDraft('club-demo');
  assert.equal(saveClubWorkspaceDraft(store, first), true);
  assert.equal(saveClubWorkspaceDraft(store, otherClub), true);
  const loaded = readClubWorkspaceDraft(store, 'poznan-demo', 'enea-demo');
  assert.ok(loaded);
  assert.equal(loaded.title, 'Mecz pokazowy');
  assert.equal(loaded.dateLabel, '12 grudnia 2026');
  assert.equal(loaded.salesState, 'paused');
  assert.equal(loaded.ticketTypes[0].adjustmentMinor, 125);
  assert.equal(readClubWorkspaceDraft(store, 'club-demo', 'enea-demo')?.title, 'Mecz pokazowy');
  assert.notEqual(
    'salesbeyond:club-workspace-draft:v1:poznan-demo:enea-demo',
    'salesbeyond:club-workspace-draft:v1:club-demo:enea-demo',
  );
  assert.notEqual(JSON.stringify(loaded), JSON.stringify(readClubWorkspaceDraft(store, 'club-demo', 'enea-demo')));
});

test('validation rejects unknown contexts, extra keys, duplicate or incomplete ticket IDs', () => {
  const draft = editedDraft();
  assert.equal(validateClubWorkspaceDraft(draft, 'club-demo', 'enea-demo'), null);
  assert.equal(validateClubWorkspaceDraft(draft, 'poznan-demo', 'enea-demo-alt'), null);
  assert.equal(validateClubWorkspaceDraft({...draft, extra: true}, 'poznan-demo', 'enea-demo'), null);
  assert.equal(validateClubWorkspaceDraft({...draft, ticketTypes: [draft.ticketTypes[0], draft.ticketTypes[0], draft.ticketTypes[2]]}, 'poznan-demo', 'enea-demo'), null);
  assert.equal(validateClubWorkspaceDraft({...draft, ticketTypes: draft.ticketTypes.slice(1)}, 'poznan-demo', 'enea-demo'), null);
  assert.equal(validateClubWorkspaceDraft(null, 'poznan-demo', 'enea-demo'), null);
});

test('validation rejects unsafe negative resulting seat prices and malformed labels', () => {
  const draft = editedDraft();
  const lowestPossibleAdjustment = Math.min(...draft.ticketTypes.map(ticket => ticket.adjustmentMinor));
  const tooLow = draft.ticketTypes.map((ticket, index) => ({...ticket, adjustmentMinor: index === 0 ? -1_000_000 : lowestPossibleAdjustment}));
  assert.equal(validateClubWorkspaceDraft({...draft, ticketTypes: tooLow}, 'poznan-demo', 'enea-demo'), null);
  assert.equal(validateClubWorkspaceDraft({...draft, title: '   '}, 'poznan-demo', 'enea-demo'), null);
  assert.equal(validateClubWorkspaceDraft({...draft, dateLabel: 'x'.repeat(121)}, 'poznan-demo', 'enea-demo'), null);
  assert.equal(validateClubWorkspaceDraft({...draft, ticketTypes: draft.ticketTypes.map((ticket, index) => index ? ticket : {...ticket, label: 'x'.repeat(81)})}, 'poznan-demo', 'enea-demo'), null);
});

test('workspace amounts parse signed PLN values exactly and format exact grosze', () => {
  assert.equal(parseWorkspaceAmount('12.3'), 1230);
  assert.equal(parseWorkspaceAmount('-12,34'), -1234);
  assert.equal(parseWorkspaceAmount('+0.01'), 1);
  assert.equal(parseWorkspaceAmount('10000'), 1_000_000);
  assert.equal(parseWorkspaceAmount('-10000,01'), null);
  for (const raw of ['', ' 1', '1 ', '1.', '.10', '1.234', 'abc', '1e2', '--1']) assert.equal(parseWorkspaceAmount(raw), null, raw);
  for (const minor of [-1_000_000, -1234, -1, 0, 1, 1234, 1_000_000]) {
    const formatted = formatWorkspaceAmount(minor);
    assert.equal(parseWorkspaceAmount(formatted), minor);
  }
  assert.equal(formatWorkspaceAmount(9_007_199_254_740_991), '90071992547409.91');
  assert.throws(() => formatWorkspaceAmount(Number.NaN), RangeError);
});

test('malformed, corrupt, and oversized storage reads fail closed', () => {
  const store = new MemoryStorage();
  const key = 'salesbeyond:club-workspace-draft:v1:poznan-demo:enea-demo';
  store.values.set(key, '{');
  assert.equal(readClubWorkspaceDraft(store, 'poznan-demo', 'enea-demo'), null);
  store.values.set(key, 'x'.repeat(20_001));
  assert.equal(readClubWorkspaceDraft(store, 'poznan-demo', 'enea-demo'), null);
  assert.equal(readClubWorkspaceDraft({getItem: () => { throw new Error('denied'); }}, 'poznan-demo', 'enea-demo'), null);
});

test('save reports false for write failures and readback mismatches', () => {
  const draft = editedDraft();
  assert.equal(saveClubWorkspaceDraft({getItem: () => null, setItem: () => { throw new Error('denied'); }}, draft), false);
  assert.equal(saveClubWorkspaceDraft({getItem: () => 'null', setItem: () => undefined}, draft), false);
  assert.equal(saveClubWorkspaceDraft(new MemoryStorage(), {...draft, salesState: 'closed'}), false);
});
