import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sectorSeats} from '../data/stadium.ts';
import {seatsWithChairs} from './seatInstances.ts';

test('zatoka nie trafia do instancji krzeseł, a fotel opiekuna pozostaje krzesłem',()=>{
 for(const sector of ['I-3','III-3']){
  const seats=sectorSeats(sector),chairs=seatsWithChairs(seats);
  assert.equal(chairs.some(seat=>seat.kind==='wheelchair_bay'),false);
  assert.equal(chairs.filter(seat=>seat.kind==='companion_seat').length,2);
  assert.equal(chairs.length,seats.length-2);
 }
 const restored=sectorSeats('II-2');
 assert.equal(seatsWithChairs(restored).length,restored.length);
});
