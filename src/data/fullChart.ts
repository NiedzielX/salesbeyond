import type {ChartDoc,ChartObject,RowObject,Point,SectionObject} from '@seatlayer/core';
import {allSectors,sectors,sectorSeats,sectorRows,seatsInRow,layout,type Seat} from './stadium.ts';
import {chartUnitsPerMetre} from './venueChart.ts';
import {accessiblePlatforms} from './accessiblePlatforms.ts';
import {seatLabelColor,type ClubPresentationColors} from './clubPresentation.ts';
const unit=(n:number)=>n*chartUnitsPerMetre;
function hull(points:Point[]):Point[]{
 const sorted=points.sort((a,b)=>a.x-b.x||a.y-b.y);
 const cross=(o:Point,a:Point,b:Point)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);
 const half=(list:Point[])=>{const result:Point[]=[];for(const p of list){while(result.length>1&&cross(result.at(-2)!,result.at(-1)!,p)<=0)result.pop();result.push(p);}return result;};
 return [...half(sorted).slice(0,-1),...half([...sorted].reverse()).slice(0,-1)];
}
export function createFullChart(legacyOnly=false,colors?:ClubPresentationColors){
 const selected=allSectors.filter(s=>!legacyOnly||sectors.some(legacy=>legacy.id===s.id));
 const domainByNative=new Map<string,Seat>(),nativeByDomain=new Map<string,string>();
 const objects:ChartObject[]=[{type:'shape',id:'pitch',kind:'rect',role:'stage',stageKind:'pitch-football',x:unit(-52.5),y:unit(-34),width:unit(105),height:unit(68),fill:'#5e966b',heightM:0}];
 const platformShapes=new Set<string>();
 for(const platform of accessiblePlatforms.filter(p=>selected.some(s=>s.id===p.sectorId))){
  for(const [part,surface] of [['deck',platform.deck],['access',platform.access]] as const){
   const key=`${part}:${surface.center.join(':')}`;if(platformShapes.has(key))continue;platformShapes.add(key);
   const heading=part==='deck'?platform.heading:platform.access.heading;
   const width=Math.abs(Math.cos(heading))*surface.width+Math.abs(Math.sin(heading))*surface.depth;
   const depth=Math.abs(Math.sin(heading))*surface.width+Math.abs(Math.cos(heading))*surface.depth;
   objects.push({type:'shape',id:`accessible:${platform.id}:${part}`,kind:'rect',x:unit(surface.center[0]-width/2),y:unit(surface.center[2]-depth/2),width:unit(width),height:unit(depth),fill:part==='deck'?'#dae3ed':'#cbd7e2',label:''});
  }
 }
 for(const sector of selected){
 const seats=sectorSeats(sector.id),padding=unit(.32);
 const outline=hull(seats.flatMap(s=>[-1,1].flatMap(dx=>[-1,1].map(dz=>({x:unit(s.position[0])+dx*padding,y:unit(s.position[2])+dz*padding})))));
 const section:SectionObject={type:'section',id:sector.id,label:sector.id,displayLabel:sector.id,outline,color:colors?.seat??'#2865ac'};
 // The three small original north blocks occupy real cutouts in the wider generated bands.
 if(sector.side===0&&!sectors.some(s=>s.id===sector.id)&&!sector.id.startsWith('C'))section.holes=sectors.filter((_,i)=>sector.id===`I-${i+1}`).map(s=>{
 const first=seatsInRow(s.id,1),last=seatsInRow(s.id,12);return [{x:unit(first[0].position[0]-.3),y:unit(first[0].position[2]-.3)},{x:unit(first.at(-1)!.position[0]+.3),y:unit(first[0].position[2]-.3)},{x:unit(last.at(-1)!.position[0]+.3),y:unit(last[0].position[2]+.3)},{x:unit(last[0].position[0]-.3),y:unit(last[0].position[2]+.3)}];
 });
 objects.push(section);
 for(const row of sectorRows(sector.id)){
 const seats=seatsInRow(sector.id,row),segments:Seat[][]=[];
 for(const seat of seats){const last=segments.at(-1)?.at(-1);if(!last||Math.hypot(seat.position[0]-last.position[0],seat.position[2]-last.position[2])>layout.seatSpacing*1.45)segments.push([]);segments.at(-1)!.push(seat);}
 for(const [part,segment] of segments.entries()){
 const first=segment[0],second=segment[1];
 const angle=second?Math.atan2(second.position[2]-first.position[2],second.position[0]-first.position[0]):0;
 const rowId=`fan:${sector.id}:r${row}:p${part}`;
 const authored:RowObject={type:'row',id:rowId,label:`${sector.id}/${row}/${part}`,displayLabel:String(row),seatLabelBase:`${sector.id}/${row}`,seatDisplayLabelMode:'number',seatLabelStart:first.number,origin:{x:unit(first.position[0]),y:unit(first.position[2])},rotation:angle*180/Math.PI,curve:0,seatCount:segment.length,seatSpacing:unit(layout.seatSpacing),categoryKey:sector.id,
 segmentedRow:{kind:'segmented-row-v1',groupId:`fan:${sector.id}:r${row}`,componentIndex:part,componentCount:segments.length,boundaryBefore:part===0?'start':'break',displayLabel:String(row)},
 overrides:segment.map((seat,index)=>{
 const id=`${rowId}:${index}`;domainByNative.set(id,seat);nativeByDomain.set(seat.id,id);
 return {index,dx:unit(seat.position[0]-first.position[0]-index*layout.seatSpacing*Math.cos(angle)),dy:unit(seat.position[2]-first.position[2]-index*layout.seatSpacing*Math.sin(angle)),displayLabel:String(seat.number),...(seat.kind==='wheelchair_bay'?{accessibility:['wheelchair' as const],wheelchairSpaceType:'no-seat' as const}:seat.kind==='companion_seat'?{accessibility:['companion' as const]}:{})};
 })};
 objects.push(authored);
 }
 }
 }
 const doc:ChartDoc={version:1,name:'Enea — autorska rekonstrukcja',venueType:'MIXED',focalPoint:{x:0,y:0},objects,categories:selected.map(s=>({key:s.id,label:`Blok ${s.id}`,color:colors?.seat??'#2865ac',seatGlyph:'theatre',price:s.price})),theme:{background:colors?.surface??'#eef1f3',accent:colors?.primary??'#276df1',selectionColor:colors?.selected??'#ffbf52',textColor:'#2c4666',seatLabelColor:colors?seatLabelColor(colors):'#ffffff',fontFamily:'system-ui, sans-serif'}};
 return {doc,domainByNative,nativeByDomain};
}
export type FullChart=ReturnType<typeof createFullChart>;
