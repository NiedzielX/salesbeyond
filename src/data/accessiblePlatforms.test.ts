import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accessiblePlatforms,accessibleTerraces,accessiblePlatformForSeat} from './accessiblePlatforms.ts';
import {resolveSeat,stadiumSeats,seatsInRow} from './stadium.ts';
import {eneaLayout,standRow} from './eneaLayout.ts';
import {physicalRowRuns} from '../domain/seatRules.ts';

test('stands I and III have four pairs in row 23 and the previous row-1 IDs are chairs again',()=>{
 const inventory=stadiumSeats();
 const expected=['I-3','III-3'].flatMap(sector=>[35,36,37,38].map(number=>`${sector}-23-${number}`));
 assert.equal(inventory.length,38078);
 assert.equal(new Set(inventory.map(seat=>seat.id)).size,inventory.length);
 assert.deepEqual(inventory.filter(seat=>seat.kind!=='seat').map(seat=>seat.id),expected);
 for(const id of expected){
  const seat=resolveSeat(id)!,platform=accessiblePlatformForSeat(id)!;
  const point=seat.kind==='wheelchair_bay'?platform.center:platform.companionCenter;
  assert.equal(seat.row,23);
  assert.equal(platform.sectorId,seat.sectorId);
  assert.equal(seat.kind,id===platform.id?'wheelchair_bay':'companion_seat');
  assert.equal(seat.pairId,platform.pairId);
  assert.equal(seat.number,Number(id.split('-').at(-1)));
  assert.equal(seat.price,75);
  assert.equal(seat.available,true);
  assert.equal(seat.pairedSeatId,seat.id===platform.id?platform.pairedSeatId:platform.id);
  assert.deepEqual(seat.position,[point[0],point[1]+eneaLayout.seatThickness/2,point[2]]);
 }
 for(const sector of ['II-2','III-2'])for(const number of [1,2,3,4]){
  const seat=resolveSeat(`${sector}-1-${number}`)!;
  assert.equal(seat.kind,'seat');
  assert.equal(seat.pairId,undefined);
  assert.equal(seat.pairedSeatId,undefined);
  assert.equal(seat.row,1);
 }
});

test('each terrace uses the tier break and a chair-free aisle at the same elevation',()=>{
 const seats=stadiumSeats();
 const {straightHalfX,straightHalfZ,cornerRadius,rowDepth,seatWidth,seatDepth}=eneaLayout;
 const innerStandZ=straightHalfZ+cornerRadius;
 for(const terrace of accessibleTerraces){
  const {deckBounds,approachBounds,deck,approach,surfaceY,side,row,portalRow,portalHeight}=terrace;
  assert.equal(deckBounds.front,standRow(side,row-2).radial+rowDepth/2);
  assert.equal(deckBounds.back,standRow(side,row-1).radial+rowDepth/2);
  assert.ok(deckBounds.left>straightHalfX/2&&deckBounds.right<=straightHalfX);
  assert.ok(deckBounds.front>0);
  assert.ok(surfaceY-standRow(side,row-2).deckY>=3);
  assert.equal(deck.center[1],approach.center[1]);
  assert.equal(deckBounds.back,approachBounds.front);
  assert.ok(approachBounds.left>=deckBounds.left&&approachBounds.right<=deckBounds.right);
  assert.ok(approach.width>=1.2);
  assert.ok(portalHeight>2&&standRow(side,portalRow-2).deckY-surfaceY>portalHeight);
  const platforms=accessiblePlatforms.filter(platform=>platform.terrace===terrace);
  const slots=platforms.flatMap(platform=>[
   {point:platform.center,width:platform.width,depth:platform.depth},
   {point:platform.companionCenter,width:seatWidth,depth:seatDepth},
  ]);
  for(const [index,{point,width,depth}] of slots.entries()){
   const radial=Math.abs(point[2])-innerStandZ;
   assert.ok(point[0]-width/2>=deckBounds.left);
   assert.ok(point[0]+width/2<approachBounds.left);
   assert.ok(radial-depth/2>=deckBounds.front);
   assert.ok(deckBounds.back-(radial+depth/2)>=1.3,'usable route behind places');
   const next=slots[index+1];
   if(next)assert.ok(next.point[0]-next.width/2>=point[0]+width/2-.000001,'adjacent footprints');
  }
  for(const seat of seats.filter(seat=>seat.kind==='seat'&&seat.side===side&&seat.sectorId===terrace.sectorId)){
   const radial=Math.abs(seat.position[2])-innerStandZ;
   for(const bounds of [deckBounds,approachBounds]){
    const overlap=seat.position[0]+seatWidth/2>bounds.left&&seat.position[0]-seatWidth/2<bounds.right
      &&radial+seatDepth/2>bounds.front&&radial-seatDepth/2<bounds.back;
    assert.equal(overlap,false,seat.id);
   }
  }
 }
});

test('terrace and restored chairs follow their physical row runs',()=>{
 for(const [sector,row,expected] of [
  ['I-3',23,[[1,8],[9,34],[35,38],[39,56]]],
  ['III-3',23,[[1,8],[9,34],[35,38],[39,56]]],
  ['II-2',1,[[1,26],[27,37]]],
  ['III-2',1,[[1,4],[5,34],[35,56]]],
 ] as const){
  const runs=physicalRowRuns(seatsInRow(sector,row));
  assert.deepEqual(runs.map(run=>[run[0].number,run.at(-1)!.number]),expected,sector);
 }
});
