import assert from 'node:assert/strict';
import test from 'node:test';
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three';
import {eneaLayout,straightPoint} from '../data/eneaLayout.ts';
import {getSeat} from '../data/stadium.ts';
import {eyePosition} from '../domain/camera.ts';
import {createBeyondAdvertising} from './beyondAdvertising.ts';
import {createEneaModel} from './eneaModel.ts';

test('all Beyond lettering is attached to actual front risers, with no freestanding goal panel',()=>{
 const advertising=createBeyondAdvertising(),model=createEneaModel();
 const material=new MeshBasicMaterial({side:DoubleSide});
 const frontGeometry=new BufferGeometry();
 try{
  assert.equal(advertising.length,1,'only lettering remains; the unsupported goal board must be removed');
  const endFace=straightPoint(2,0,0)[0]-eneaLayout.rowDepth/2;
  const sideFace=straightPoint(0,0,0)[2]-eneaLayout.rowDepth/2;
  const risers=model.find(part=>part.name==='Risers')!.geometry.getAttribute('position');
  const front:number[]=[];
  // Extract the actual first-row model triangles, rather than inventing a support box.
  for(let i=0;i<risers.count;i+=3){
   const triangle=[0,1,2].map(j=>new Vector3().fromBufferAttribute(risers,i+j));
   if(triangle.every(p=>p.y>=0&&p.y<=eneaLayout.firstDeckY)&&
    ([endFace,-endFace].some(x=>triangle.every(p=>Math.abs(p.x-x)<.00001))||
     [sideFace,-sideFace].some(z=>triangle.every(p=>Math.abs(p.z-z)<.00001)))){
    triangle.forEach(p=>front.push(...p.toArray()));
   }
  }
  assert.ok(front.length>0,'actual first-row riser triangles exist');
  frontGeometry.setAttribute('position',new Float32BufferAttribute(front,3));
  const support=new Mesh(frontGeometry,material),counts=[0,0,0,0];
  const positions=advertising[0].geometry.getAttribute('position');
  for(let i=0;i<positions.count;i++){
   const point=new Vector3().fromBufferAttribute(positions,i);
   const isEnd=Math.abs(point.x)>endFace-.1;
   const direction=isEnd?new Vector3(Math.sign(point.x),0,0):new Vector3(0,0,Math.sign(point.z));
   const hit=new Raycaster(point,direction,0,.03).intersectObject(support,false)[0];
   assert.ok(hit,`letter vertex ${i} has no grey riser directly behind it`);
   assert.ok(Math.abs(hit.distance-.025)<.00001,`letter vertex ${i} is not 2.5 cm from the real wall`);
   counts[isEnd?(point.x>0?0:1):(point.z>0?2:3)]++;
  }
  assert.ok(counts.every(count=>count>0),'both goal ends and both side walls retain lettering');
 }finally{
  advertising.forEach(part=>part.geometry.dispose());model.forEach(part=>part.geometry.dispose());
  frontGeometry.dispose();material.dispose();
 }
});

test('goal advertising does not block the nearby pitch from the first row',()=>{
 const material=new MeshBasicMaterial({side:DoubleSide});
 const advertising=createBeyondAdvertising();
 const meshes=advertising.map(part=>new Mesh(part.geometry,material));
 try{
  for(const [sector,end] of [['II-2',1],['IV-2',-1]] as const){
   const eye=new Vector3(...eyePosition(getSeat(sector,1,16)));
   for(const z of [eye.z,0,-12,12]){
    const target=new Vector3(end*52.3,.2,z);
    const offset=target.clone().sub(eye),distance=offset.length();
    const ray=new Raycaster(eye,offset.normalize(),0,distance-.01);
    const hits=meshes.flatMap(mesh=>ray.intersectObject(mesh,false));
    assert.equal(hits.length,0,`${sector} first-row sightline is blocked by ${hits.length} advertising surface(s)`);
   }
  }
 }finally{
  advertising.forEach(part=>part.geometry.dispose());material.dispose();
 }
});

test('advertising cannot cast detached pitch shadows',()=>{
 const advertising=createBeyondAdvertising();
 try{
  for(const part of advertising)assert.equal(part.castShadow,false,`${part.name} may not cast a detached shadow`);
 }finally{
  advertising.forEach(part=>part.geometry.dispose());
 }
});
