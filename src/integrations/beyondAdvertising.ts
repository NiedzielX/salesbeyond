import {BufferGeometry,Float32BufferAttribute,ShapeGeometry} from 'three';
import {FontLoader} from 'three/examples/jsm/loaders/FontLoader.js';
import fontData from 'three/examples/fonts/helvetiker_bold.typeface.json' with {type:'json'};
import type {ModelPart} from './eneaModel.ts';
import {eneaLayout,standRow,straightPoint} from '../data/eneaLayout.ts';

/** Lettering attached to the existing grey first-row risers. No freestanding panels. */
export function createBeyondAdvertising():ModelPart[]{
 const font=new FontLoader().parse(fontData);
 const indexed=new ShapeGeometry(font.generateShapes('Beyond',1),6);
 indexed.computeBoundingBox();
 const bounds=indexed.boundingBox!,height=bounds.max.y-bounds.min.y;
 indexed.translate(-(bounds.min.x+bounds.max.x)/2,-(bounds.min.y+bounds.max.y)/2,0);
 const flat=indexed.toNonIndexed(),source=flat.getAttribute('position'),positions:number[]=[];
 const word=(size:number,place:(u:number,v:number)=>[number,number,number])=>{
  const scale=size/height;
  for(let i=0;i<source.count;i++)positions.push(...place(source.getX(i)*scale,source.getY(i)*scale));
 };
 // eneaModel places the first riser half a row before the first deck center.
 const endRiserX=straightPoint(2,0,0)[0]-eneaLayout.rowDepth/2;
 const endWordY=standRow(2,0).deckY/2;
 for(const end of [-1,1]){
  // A 2.5 cm pitchward offset avoids z-fighting on the existing grey wall.
  word(.72,(u,v)=>[end*(endRiserX-.025),endWordY+v,end*u]);
  for(const along of [-36,0,36])word(.72,(u,v)=>[along-end*u,.78+v,end*42.565]);
 }
 indexed.dispose();flat.dispose();
 const geometry=new BufferGeometry();
 geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
 geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
 return [
  {name:'Beyond upright advertising',layer:'bowl',color:'#536b83',geometry,castShadow:false},
 ];
}
