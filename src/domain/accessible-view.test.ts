import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eyePosition,seatThickness} from './camera.ts';
import {resolveSeat} from '../data/stadium.ts';
test('bay uses wheelchair eye height above its platform rather than a chair cushion',()=>{
 const bay=resolveSeat('I-3-23-35')!,companion=resolveSeat('I-3-23-36')!;
 assert.equal(eyePosition(bay)[1],bay.position[1]-seatThickness/2+1.15);
 assert.equal(eyePosition(companion)[1],companion.position[1]+seatThickness/2+1.1);
 assert.equal(eyePosition(bay)[0],bay.position[0]);assert.equal(eyePosition(bay)[2],bay.position[2]);
});
