import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accessiblePlatforms,accessiblePlatformForSeat,accessiblePlatformSurfaceForSeat} from './accessiblePlatforms.ts';
import {stadiumSeats,sectorSeats} from './stadium.ts';
import {eneaLayout} from './eneaLayout.ts';

type Rect={center:[number,number,number];width:number;depth:number;heading:number};
function axes(heading:number):[[number,number],[number,number]]{return [[Math.cos(heading),-Math.sin(heading)],[Math.sin(heading),Math.cos(heading)]];}
function overlaps(a:Rect,b:Rect){
 const aa=axes(a.heading),bb=axes(b.heading),delta=[b.center[0]-a.center[0],b.center[2]-a.center[2]];
 for(const axis of [...aa,...bb]){
  const distance=Math.abs(delta[0]*axis[0]+delta[1]*axis[1]);
  const radius=(rect:Rect,rectAxes:[[number,number],[number,number]])=>rect.width/2*Math.abs(rectAxes[0][0]*axis[0]+rectAxes[0][1]*axis[1])+rect.depth/2*Math.abs(rectAxes[1][0]*axis[0]+rectAxes[1][1]*axis[1]);
  if(distance>=radius(a,aa)+radius(b,bb)-1e-6)return false;
 }
 return true;
}

test('accessible platform fixture preserves all eight inventory identities and pair metadata',()=>{
 const inventory=stadiumSeats();
 const expected=['II-2-1-1','II-2-1-2','II-2-1-3','II-2-1-4','III-2-1-1','III-2-1-2','III-2-1-3','III-2-1-4'];
 assert.equal(inventory.length,38078);
 assert.deepEqual(inventory.filter(seat=>seat.kind!=='seat').map(seat=>seat.id).sort(),expected);
 for(const id of expected){
  const seat=inventory.find(candidate=>candidate.id===id)!;
  const platform=accessiblePlatformForSeat(id)!;
  const point=accessiblePlatformSurfaceForSeat(id)!;
  assert.equal(seat.row,1);assert.equal(platform.sectorId,seat.sectorId);
  assert.equal(seat.kind,id===platform.id?'wheelchair_bay':'companion_seat');
  assert.equal(seat.pairId,platform.pairId);
  assert.equal(seat.number,Number(id.split('-').at(-1)));
  assert.equal(seat.price,85);
  assert.equal(seat.available,(7+seat.number*3+(seat.sectorId==='II-2'?2:1))%31>1);
  assert.equal(seat.pairedSeatId,seat.id===platform.id?platform.pairedSeatId:platform.id);
  assert.deepEqual(seat.position,[point[0],point[1]+eneaLayout.seatThickness/2,point[2]]);
 }
});

test('bay, companion, deck and access remain clear of ordinary seat footprints',()=>{
 for(const sectorId of ['II-2','III-2']){
  const seats=sectorSeats(sectorId).filter(seat=>seat.row===1);
  const ordinary=seats.filter(seat=>seat.kind==='seat').map(seat=>({center:seat.position,width:eneaLayout.seatWidth,depth:eneaLayout.seatDepth,heading:seat.heading??0}));
  const platforms=accessiblePlatforms.filter(platform=>platform.sectorId===sectorId);
  const deck=platforms[0].deck,access=platforms[0].access;
  const accessible:Rect[]=[];
  for(const platform of platforms){
   const bay:Rect={center:[platform.center[0],deck.center[1],platform.center[2]],width:platform.width,depth:platform.depth,heading:platform.heading};
   const companion:Rect={center:[platform.companionCenter[0],deck.center[1],platform.companionCenter[2]],width:eneaLayout.seatWidth,depth:eneaLayout.seatDepth,heading:platform.companionHeading};
   accessible.push(bay,companion);
   for(const seat of ordinary){assert.ok(!overlaps(bay,seat),`${platform.id} bay overlaps a chair`);assert.ok(!overlaps(companion,seat),`${platform.id} companion overlaps a chair`);}
   const deckRect:Rect={center:deck.center,width:deck.width,depth:deck.depth,heading:platform.heading};
   for(const item of [bay,companion]){
    const basis=axes(deckRect.heading),delta=[item.center[0]-deckRect.center[0],item.center[2]-deckRect.center[2]];
    assert.ok(Math.abs(delta[0]*basis[0][0]+delta[1]*basis[0][1])+item.width/2<=deck.width/2+1e-6,`${platform.id} seat exceeds deck width`);
    assert.ok(Math.abs(delta[0]*basis[1][0]+delta[1]*basis[1][1])+item.depth/2<=deck.depth/2+1e-6,`${platform.id} seat exceeds deck depth`);
   }
   assert.ok(!overlaps(bay,{center:access.center,width:access.width,depth:access.depth,heading:access.heading}),`${platform.id} bay blocks access`);
   assert.ok(!overlaps(companion,{center:access.center,width:access.width,depth:access.depth,heading:access.heading}),`${platform.id} companion blocks access`);
  }
  for(let i=0;i<accessible.length;i++)for(let j=i+1;j<accessible.length;j++)assert.ok(!overlaps(accessible[i],accessible[j]),`${sectorId} accessible seat footprints overlap`);
  for(const seat of ordinary)assert.ok(!overlaps({center:deck.center,width:deck.width,depth:deck.depth,heading:platforms[0].heading},seat),`${sectorId} deck overlaps a chair`);
  const accessRect:Rect={center:access.center,width:access.width,depth:access.depth,heading:access.heading};
  for(const seat of ordinary)assert.ok(!overlaps(accessRect,seat),`${sectorId} access overlaps a chair`);
  for(const seat of accessible)assert.ok(!overlaps(accessRect,seat),`${sectorId} access overlaps accessible seat`);
 }
});

test('relocated seats retain the physical row-run boundaries required by inventory topology',async()=>{
 const {physicalRowRuns}=await import('../domain/seatRules.ts');
 for(const [sectorId,expected] of [['II-2',[[1,4],[5,26],[27,37]]],['III-2',[[1,4],[5,34],[35,56]]] ] as const){
  const runs=physicalRowRuns(sectorSeats(sectorId).filter(seat=>seat.row===1));
  assert.deepEqual(runs.map(run=>[run[0].number,run.at(-1)!.number]),expected,sectorId);
 }
});
