import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveSeat} from '../data/stadium.ts';
import {accessibleAddition,pairedRemovalIds,seatAccessibleName} from './seatAccessibility.ts';

test('opiekun wymaga zatoki, a sama zatoka pozostaje prawidłowym wyborem',()=>{
 const bay=resolveSeat('I-3-23-35')!,companion=resolveSeat('I-3-23-36')!;
 assert.deepEqual(accessibleAddition(bay,resolveSeat,'requires_pair').map(seat=>seat.id),[bay.id]);
 assert.deepEqual(accessibleAddition(companion,resolveSeat,'requires_pair').map(seat=>seat.id),[bay.id,companion.id]);
 assert.deepEqual(pairedRemovalIds(bay,'requires_pair'),[bay.id,companion.id]);
 assert.deepEqual(pairedRemovalIds(companion,'requires_pair'),[companion.id]);
 assert.match(seatAccessibleName(bay),/Zatoka dla wózka/);
});

test('polityka opcjonalna i zwykły fotel nie rozszerzają wyboru',()=>{
 const bay=resolveSeat('I-3-23-35')!,regular=resolveSeat('II-2-2-1')!;
 assert.deepEqual(accessibleAddition(bay,resolveSeat,'optional').map(seat=>seat.id),[bay.id]);
 assert.deepEqual(accessibleAddition(regular,resolveSeat,'requires_pair').map(seat=>seat.id),[regular.id]);
});
