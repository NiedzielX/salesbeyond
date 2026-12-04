import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clubPresentationIds, resolveClubPresentation, seatLabelColor} from './clubPresentation.ts';

function luminance(hex: string): number {
  const channels = hex.slice(1).match(/.{2}/g)!.map(channel => parseInt(channel, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker! + 0.05);
}
test('seat number foreground has AA contrast on both actual club seat colours',()=>{
 for(const id of clubPresentationIds){const colors=resolveClubPresentation(id).colors;assert.ok(contrast(seatLabelColor(colors),colors.seat)>=4.5,id);}
});

test('dostępne są wyłącznie dwa stabilne lokalne profile z zamkniętymi tokenami', () => {
  assert.deepEqual(clubPresentationIds, ['poznan-demo', 'club-demo']);
  for (const id of clubPresentationIds) {
    const profile = resolveClubPresentation(id);
    assert.equal(profile.id, id);
    assert.deepEqual(Object.keys(profile.colors).sort(), ['focus', 'primary', 'primaryContrast', 'seat', 'selected', 'surface']);
    assert.ok(profile.name.length > 0);
    assert.ok(profile.locationLabel.length > 0);
    for (const color of Object.values(profile.colors)) assert.match(color, /^#[0-9a-f]{6}$/i);
    assert.ok(contrast(profile.colors.primary, profile.colors.surface) >= 4.5, `${id}: primary on surface`);
    assert.ok(contrast(profile.colors.primaryContrast, profile.colors.primary) >= 4.5, `${id}: primary contrast`);
    assert.ok(contrast(profile.colors.focus, profile.colors.surface) >= 3, `${id}: focus on surface`);
    assert.ok(contrast(profile.colors.focus, profile.colors.primary) >= 3, `${id}: focus on primary`);
  }
  assert.notDeepEqual(resolveClubPresentation('poznan-demo').colors, resolveClubPresentation('club-demo').colors);
});

test('resolver nie dopuszcza profilu spoza allowlisty', () => {
  assert.equal(resolveClubPresentation(undefined).id, 'poznan-demo');
  assert.equal(resolveClubPresentation('unknown').id, 'poznan-demo');
  assert.equal(resolveClubPresentation('https://example.com/logo.svg').id, 'poznan-demo');
});
