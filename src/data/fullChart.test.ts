import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expandChart} from '@seatlayer/core/core/layout';
import {createFullChart} from './fullChart.ts';
import {chartUnitsPerMetre} from './venueChart.ts';
import {stadiumSeats} from './stadium.ts';
import {resolveClubPresentation} from './clubPresentation.ts';
test('profile presentation changes chart colors while preserving all seat identities and positions',()=>{
 const a=resolveClubPresentation('poznan-demo'),b=resolveClubPresentation('club-demo');
 const chartA=createFullChart(true,a.colors),chartB=createFullChart(true,b.colors);
 assert.notDeepEqual(chartA.doc.theme,chartB.doc.theme);
 assert.equal(chartB.doc.theme?.accent,b.colors.primary);assert.equal(chartB.doc.theme?.selectionColor,b.colors.selected);
 assert.ok(chartB.doc.categories?.every(category=>category.color===b.colors.seat));
 assert.deepEqual([...chartA.nativeByDomain],[...chartB.nativeByDomain]);
 for(const [id,seat] of chartA.domainByNative)assert.deepEqual(chartB.domainByNative.get(id),seat,'presentation preserves canonical seat data');
 const positions=(chart:ReturnType<typeof createFullChart>)=>expandChart(chart.doc).map(seat=>[seat.id,seat.x,seat.y]);
 assert.deepEqual(positions(chartA),positions(chartB));
});
test('native map distinguishes empty wheelchair bays from companion chairs',()=>{
 const chart=createFullChart();
 const seats=expandChart(chart.doc);
 const bay=seats.find(s=>chart.domainByNative.get(s.id)?.kind==='wheelchair_bay')!;
 const companion=seats.find(s=>chart.domainByNative.get(s.id)?.kind==='companion_seat')!;
 assert.deepEqual(bay.accessibility,['wheelchair']);assert.equal(bay.wheelchairSpaceType,'no-seat');
 assert.deepEqual(companion.accessibility,['companion']);assert.notEqual(companion.wheelchairSpaceType,'no-seat');
});
test('natywny kompilator mapy zachowuje każde ID, sektor i pozycję rekonstrukcji 3D',()=>{
 const chart=createFullChart(),seats=expandChart(chart.doc);
 assert.equal(seats.length,stadiumSeats().length);assert.equal(chart.nativeByDomain.size,seats.length);
 for(const seat of seats){
 const original=chart.domainByNative.get(seat.id)!;assert.ok(original);assert.equal(chart.nativeByDomain.get(original.id),seat.id);
 assert.ok(Math.abs(seat.x/chartUnitsPerMetre-original.position[0])<1e-6,original.id);
 assert.ok(Math.abs(seat.y/chartUnitsPerMetre-original.position[2])<1e-6,original.id);
 assert.equal(seat.sectionId,original.sectorId,original.id);
 }
 assert.equal(expandChart(createFullChart(true).doc).length,648);
});
