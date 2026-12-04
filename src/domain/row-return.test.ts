import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectionReducer,initialSelection} from './selection.ts';
import {sectorSeats} from '../data/stadium.ts';
test('back restores the current row without leaving a selected seat',()=>{
 const seat=sectorSeats('II-2').find(s=>s.row===1)!;
 const preview=selectionReducer(initialSelection,{type:'seat',seat});
 const back=selectionReducer(preview,{type:'back'});
 assert.equal(back.view,'sector');assert.equal(back.row,1);assert.equal(back.rowFocused,true);
 assert.equal(back.seat,null);assert.equal(back.sector,seat.sectorId);
});
test('row navigation exits a seat preview and preserves its sector',()=>{
 const seat=sectorSeats('II-2')[0];
 const next=selectionReducer(selectionReducer(initialSelection,{type:'seat',seat}),{type:'row',row:2});
 assert.equal(next.view,'sector');assert.equal(next.seat,null);assert.equal(next.row,2);
 assert.equal(next.sector,seat.sectorId);
});
