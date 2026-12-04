import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,DoubleSide,Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,Vector3} from 'three';
import {createEneaModel} from './eneaModel.ts';
import {eneaLayout,roofPoint,standProfiles,standRow} from '../data/eneaLayout.ts';
import {allSectors,sectorSeats,sectorRows,seatsInRow,sectorFrame,layout,resolveSeat,stadiumSeats} from '../data/stadium.ts';
import {eyePosition,overviewPosition} from '../domain/camera.ts';
import {accessiblePlatforms,accessibleTerraces} from '../data/accessiblePlatforms.ts';
import {seatsWithChairs} from './seatInstances.ts';

test('autorski model ma ciągły łukowy dach i zróżnicowane kondygnacje zamiast czterech płyt',()=>{
 for(const v of [0,.25,.5,1])assert.deepEqual(roofPoint(0,v),roofPoint(8,v));
 for(let i=1;i<8;i++)for(const v of [0,.5,1])assert.ok(Math.hypot(...roofPoint(i-1e-7,v).map((x,a)=>x-roofPoint(i+1e-7,v)[a]))<.001);
 assert.ok(roofPoint(.5,.4)[1]>roofPoint(2.5,.4)[1]+10);
 assert.equal(standRow(2,53).tier,3);assert.equal(standRow(0,45).tier,2);
 assert.ok(standRow(2,53).deckY>standRow(3,31).deckY+15);
 const parts=createEneaModel();let triangles=0;
 for(const part of parts){const p=part.geometry.getAttribute('position');triangles+=p.count/3;assert.ok(Array.from(p.array).every(Number.isFinite));part.geometry.dispose();}
 assert.ok(triangles<60100,`compact stadium mesh uses ${triangles} triangles`);
});
test('fotele proste i w narożnikach opierają się na rzeczywiście renderowanych stopniach',()=>{
 const parts=createEneaModel(),deck=parts.find(p=>p.name==='Stepped bowl')!;
 const material=new MeshBasicMaterial({side:DoubleSide}),mesh=new Mesh(deck.geometry,material);mesh.updateMatrixWorld();
 const ray=new Raycaster();let checked=0;
 for(const sector of allSectors){const rows=sectorRows(sector.id);for(const row of [rows[0],rows[Math.floor(rows.length/2)],rows.at(-1)!]){
 const seats=seatsInRow(sector.id,row);for(const seat of [seats[0],seats[Math.floor(seats.length/2)],seats.at(-1)!]){
 ray.set(new Vector3(seat.position[0],seat.position[1]+.02,seat.position[2]),new Vector3(0,-1,0));const hit=ray.intersectObject(mesh)[0];
 assert.ok(hit,seat.id);assert.ok(Math.abs(hit.point.y-(seat.position[1]-layout.seatThickness/2))<.025,`${seat.id} foot mismatch`);checked++;
 }
 }}
 assert.ok(checked>150);material.dispose();parts.forEach(p=>p.geometry.dispose());
});
test('kadry obejmują membranę oraz cały sektor od strony boiska również na telefonie',()=>{
 const parts=createEneaModel();
 for(const aspect of [.6,.95,1.6,2.4]){
 const camera=new PerspectiveCamera(43,aspect,.1,1200);camera.position.set(...overviewPosition(aspect));camera.lookAt(0,0,0);camera.updateMatrixWorld();
 for(const part of parts){const box=part.geometry.boundingBox!;for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
 const p=new Vector3(x,y,z).project(camera);assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1,part.name);
 }}
 for(const sector of allSectors){const frame=sectorFrame(sector.id,aspect);camera.position.set(...frame.position);camera.lookAt(...frame.target);camera.updateMatrixWorld();
 const seats=sectorSeats(sector.id);for(let i=0;i<seats.length;i+=Math.max(1,Math.floor(seats.length/30))){const p=new Vector3(...seats[i].position).project(camera);assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1,`${sector.id} ${aspect}`);}
 const radial=frame.position[0]*frame.target[0]+frame.position[2]*frame.target[2];assert.ok(radial<frame.target[0]**2+frame.target[2]**2,'kamera sektora po stronie boiska');
 }
 }
 parts.forEach(p=>p.geometry.dispose());assert.equal(standProfiles.length,4);
});
test('dach, pogrubiona kratownica i elewacja pozostawiają oś widoku z foteli na boisko',()=>{
 const parts=createEneaModel(),material=new MeshBasicMaterial({side:DoubleSide});
 const exterior=parts.filter(p=>p.layer!=='bowl'||p.name==='Exterior concourses'||p.name==='Facade glazing').map(p=>new Mesh(p.geometry,material));
 exterior.forEach(mesh=>mesh.updateMatrixWorld());
 const ray=new Raycaster();let checked=0;
 try{
 for(const sector of allSectors){
 const rows=sectorRows(sector.id);
 for(const row of [rows[0],rows[Math.floor(rows.length/2)],rows.at(-1)!]){
 const seats=seatsInRow(sector.id,row);
 for(const seat of [seats[0],seats[Math.floor(seats.length/2)],seats.at(-1)!]){
 const origin=new Vector3(...eyePosition(seat)),direction=new Vector3(0,1,0).sub(origin);
 ray.set(origin,direction.clone().normalize());ray.far=direction.length();
 const hit=ray.intersectObjects(exterior)[0];
 assert.equal(hit,undefined,`${seat.id}: ${hit?.object.type} zasłania środek boiska`);checked++;
 }
 }
 }
 assert.ok(checked>=171);
 }finally{material.dispose();parts.forEach(p=>p.geometry.dispose());}
});

test('platform surface and aisle render flush, with open access into the stand',()=>{
 const parts=createEneaModel(),material=new MeshBasicMaterial({side:DoubleSide});
 const meshes=parts.filter(p=>p.layer==='bowl').map(p=>new Mesh(p.geometry,material));
 for(const mesh of meshes)mesh.updateMatrixWorld();
 const ray=new Raycaster();
 try{
  for(const terrace of accessibleTerraces){
   const {deck,approach,approachBounds,surfaceY,side}=terrace;
   const entranceX=approach.center[0],sign=side===0?1:-1;
   const lastVisibleZ=sign*(eneaLayout.straightHalfZ+eneaLayout.cornerRadius+approachBounds.back+1);
   for(const z of [deck.center[2],approach.center[2],lastVisibleZ]){
    ray.set(new Vector3(entranceX,surfaceY+1,z),new Vector3(0,-1,0));
    const hit=ray.intersectObjects(meshes)[0];
    assert.ok(hit&&Math.abs(hit.point.y-surfaceY)<.001,`${terrace.id} interpolated floor at ${z}`);
   }
   ray.set(new Vector3(entranceX,surfaceY+1,deck.center[2]),new Vector3(0,0,sign));
   const hit=ray.intersectObjects(meshes)[0];
   assert.ok(hit&&sign*(hit.point.z-lastVisibleZ)>0,`${terrace.id} has a clear level route into the portal`);
  }
 }finally{material.dispose();parts.forEach(p=>p.geometry.dispose());}
});

test('wheelchair and adjacent companion see the field past terrain, guard rails and nearby spectators',()=>{
 const parts=createEneaModel(),material=new MeshBasicMaterial({side:DoubleSide});
 const meshes=parts.filter(p=>p.opacity===undefined).map(p=>{
  const mesh=new Mesh(p.geometry,material);
  mesh.name=p.name;
  return mesh;
 });
 for(const mesh of meshes)mesh.updateMatrixWorld();
 const chairSeats=seatsWithChairs(stadiumSeats());
 const spectatorMin=new Vector3(),spectatorMax=new Vector3(),hit=new Vector3();
 const occupied=new Box3(spectatorMin,spectatorMax);
 const ray=new Raycaster();
 try{
  for(const platform of accessiblePlatforms)for(const id of [platform.id,platform.pairedSeatId]){
   const seat=resolveSeat(id)!,origin=new Vector3(...eyePosition(seat));
   for(const target of [[0,1,0],[-46,.2,0],[46,.2,0],[17,.2,platform.terrace.side===0?33.8:-33.8]] as const){
    const direction=new Vector3(...target).sub(origin);
    ray.set(origin,direction.clone().normalize());ray.far=direction.length();
    const blocker=ray.intersectObjects(meshes)[0];
    assert.equal(blocker?.object.name,undefined,`${id} architecture blocks ${target}`);
    for(const other of chairSeats){
     if(other.id===id||other.position[1]>seat.position[1]+.2)continue;
     const [x,y,z]=other.position;
     spectatorMin.set(x-.21,y,z-.21);spectatorMax.set(x+.21,y+1.72,z+.21);
     assert.ok(!ray.ray.intersectBox(occupied,hit)||hit.distanceTo(origin)>=ray.far,`${id} view to ${target} passes through ${other.id}`);
    }
   }
  }
 }finally{material.dispose();parts.forEach(p=>p.geometry.dispose());}
});
