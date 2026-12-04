export type BuyerOrdersCursor = {at: string; id: string};

const timestampPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.\d{6}Z$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isBuyerOrdersTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 27) return false;
  const match = timestampPattern.exec(value);
  if (!match) return false;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) {
    return false;
  }
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= (month === 2 && leapYear ? 29 : daysInMonth[month - 1]);
}

export function encodeBuyerOrdersCursor({at, id}: BuyerOrdersCursor): string {
  if (!isBuyerOrdersTimestamp(at) || typeof id !== 'string' || id.length !== 36 || !uuidPattern.test(id)) {
    throw new TypeError('Invalid buyer orders cursor');
  }
  return btoa(JSON.stringify({at, id})).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBuyerOrdersCursor(value: string): BuyerOrdersCursor | null {
  if (typeof value !== 'string' || value.length > 256 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const cursor: BuyerOrdersCursor = JSON.parse(atob(value.replace(/-/g, '+').replace(/_/g, '/')));
    // Round-trip equality also rejects duplicate keys, alternate key order, whitespace and padding.
    return encodeBuyerOrdersCursor(cursor) === value ? cursor : null;
  } catch {
    return null;
  }
}
