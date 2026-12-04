import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rowHighlightPaths} from './rowHighlight.ts';
import {allSectors,sectorRows,sectorSeats} from '../data/stadium.ts';
import {eneaLayout} from '../data/eneaLayout.ts';

test('row 23 path includes wheelchair bays and occupied seats',()=>{
 const row=sectorSeats('I-3').filter(seat=>seat.row===23);
 const bays=row.filter(seat=>seat.kind==='wheelchair_bay');
 assert.ok(bays.length>0);
 assert.ok(row.some(seat=>!seat.available));
 const paths=rowHighlightPaths(row,23,eneaLayout.seatSpacing);
 const points=paths.flat();
 assert.equal(points.length,row.length);
 assert.ok(bays.every(bay=>points.some(point=>point[0]===bay.position[0]&&point[2]===bay.position[2])));
});

test('row paths split at aisles and never connect across rows',()=>{
 const seats=[
  {row:1,number:1,position:[0,1,0] as [number,number,number]},
  {row:1,number:2,position:[.58,1,0] as [number,number,number]},
  {row:1,number:3,position:[3,1,0] as [number,number,number]},
  {row:1,number:4,position:[3.58,1,0] as [number,number,number]},
  {row:2,number:1,position:[4.16,2,0] as [number,number,number]},
 ];
 const paths=rowHighlightPaths(seats,1,.58);
 assert.deepEqual(paths.map(path=>path.length),[2,2]);
 assert.ok(paths.flat().every(point=>point[1]===1.16));
});

test('every seat of every authored row has exactly one highlight point, including singleton aisle islands',()=>{
 for(const sector of allSectors){
  const seats=sectorSeats(sector.id);
  for(const row of sectorRows(sector.id)){
   const expected=seats.filter(seat=>seat.row===row).map(seat=>[seat.position[0],seat.position[1]+.16,seat.position[2]]);
   const actual=rowHighlightPaths(seats,row,eneaLayout.seatSpacing).flat();
   assert.deepEqual(actual,expected,`${sector.id} row ${row}`);
  }
 }
});
