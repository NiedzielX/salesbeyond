import assert from 'node:assert/strict';
import {test} from 'node:test';
import {decodeBuyerOrdersCursor, encodeBuyerOrdersCursor, isBuyerOrdersTimestamp} from './buyerOrdersCursor.ts';

const at = '2024-02-29T23:59:59.000019Z';
const id = '45cc72e0-f156-4854-b3b7-c07427f424fa';
const base64url = (json: string) => Buffer.from(json).toString('base64url');

test('buyer orders cursors preserve UTC microseconds with canonical key order', () => {
  const token = encodeBuyerOrdersCursor({id, at});
  assert.equal(token, base64url(`{"at":"${at}","id":"${id}"}`));
  assert.deepEqual(decodeBuyerOrdersCursor(token), {at, id});
  assert.notEqual(encodeBuyerOrdersCursor({at: at.replace('000019', '000020'), id}), token);
});

test('buyer orders timestamps validate the calendar and require six fractional digits', () => {
  for (const date of ['0001-01-01T00:00:00.000000Z', '2000-02-29T00:00:00.999999Z', at]) {
    assert.equal(isBuyerOrdersTimestamp(date), true, date);
  }
  for (const date of [null, 1709251199000, '0000-01-01T00:00:00.000000Z', '1900-02-29T00:00:00.000000Z',
    '2024-04-31T00:00:00.000000Z', '2024-00-01T00:00:00.000000Z', '2024-01-00T00:00:00.000000Z',
    at.replace('T23', 'T24'), at.replace(':59:', ':60:'), at.replace(':59.', ':60.'), at.replace('000019Z', '000Z'),
    at.replace('Z', '+00:00'), `${at}\n`]) {
    assert.equal(isBuyerOrdersTimestamp(date), false, String(date));
  }
});

test('buyer orders cursors reject malformed or noncanonical encodings and values', () => {
  const token = encodeBuyerOrdersCursor({at, id});
  for (const value of ['', 'a', '!', 'A'.repeat(257), `${token}=`, `${token}\n`, base64url('null'), base64url('[]'),
    base64url(`{"id":"${id}","at":"${at}"}`), base64url(`{"at":"${at}", "id":"${id}"}`),
    base64url(`{"at":"${at}","at":"${at}","id":"${id}"}`),
    base64url(`{"at":"${at}","id":"${id}","scope":"ignored"}`),
    base64url(`{"at":"${at}","id":"${id.toUpperCase()}"}`), base64url(`{"at":"${at}","id":99}`),
    base64url(`{"at":"${at.replace('000019Z', '000Z')}","id":"${id}"}`)]) {
    assert.equal(decodeBuyerOrdersCursor(value), null, value);
  }
  assert.throws(() => encodeBuyerOrdersCursor({at, id: `${id}\n`}), TypeError);
  assert.throws(() => encodeBuyerOrdersCursor({at: 'invalid', id}), TypeError);
});
