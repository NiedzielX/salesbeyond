import {eneaLayout,standRow,straightPoint} from './eneaLayout.ts';

type Vec3=[number,number,number];
export type AccessiblePlatform=Readonly<{
 id:string;pairId:string;pairedSeatId:string;platformId:string;sectorId:string;center:Vec3;heading:number;width:number;depth:number;companionCenter:Vec3;companionHeading:number;
 deck:Readonly<{id:string;center:Vec3;width:number;depth:number;thickness:number}>;
 support:Readonly<{center:Vec3;width:number;depth:number;height:number}>;
 access:Readonly<{center:Vec3;heading:number;width:number;depth:number}>;
}>;

const accessibleBlocks=[
 {sectorId:'II-2',side:2,seatPrefix:'II-2'},
 {sectorId:'III-2',side:1,seatPrefix:'III-2'},
] as const;
const deckWidth=3.2,deckDepth=1.4,deckThickness=.2,accessWidth=1.2,accessDepth=1.4;
function fixtureForBlock(block:typeof accessibleBlocks[number]):AccessiblePlatform[]{
 const {side,sectorId,seatPrefix}=block;
 const count=Math.floor((side<2?108:70)/eneaLayout.seatSpacing);
 const aisleIndex=67; // First generated lateral aisle in the middle block's row 1.
 const along=(aisleIndex-(count-1)/2)*eneaLayout.seatSpacing;
 const base=straightPoint(side,0,along),deckY=standRow(side,0).deckY;
 const heading=side===1?Math.PI:Math.PI/2;
 const front:Vec3=[-Math.sin(heading),0,-Math.cos(heading)];
 const tangent:Vec3=[-Math.cos(heading),0,Math.sin(heading)];
 const deckCenter:Vec3=[base[0]+front[0]*1.45,deckY,base[2]+front[2]*1.45];
 const supportHeight=Math.max(.1,deckY-deckThickness);
 const supportCenter:Vec3=[deckCenter[0],supportHeight/2,deckCenter[2]];
 const accessOffset=deckDepth/2+accessDepth/2;
 const accessCenter:Vec3=[deckCenter[0]-front[0]*accessOffset,deckY,deckCenter[2]-front[2]*accessOffset];
 const deckId=`${sectorId}-r1-access-platform`;
 return [1,3].map((bayNumber,index)=>{
  const bayOffset=(index===0?-1.125:.375);
  const companionOffset=bayOffset+.75;
  const center:Vec3=[deckCenter[0]+tangent[0]*bayOffset,deckY,deckCenter[2]+tangent[2]*bayOffset];
  const companionCenter:Vec3=[deckCenter[0]+tangent[0]*companionOffset,deckY,deckCenter[2]+tangent[2]*companionOffset];
  const id=`${seatPrefix}-1-${bayNumber}`;
  const pairedSeatId=`${seatPrefix}-1-${bayNumber+1}`;
  return {id,pairId:`${seatPrefix}-r1-p${index+1}`,pairedSeatId,platformId:deckId,sectorId,center,heading,width:.9,depth:1.4,companionCenter,companionHeading:heading,
   deck:{id:deckId,center:deckCenter,width:deckWidth,depth:deckDepth,thickness:deckThickness},
   support:{center:supportCenter,width:.36,depth:.36,height:supportHeight},
   access:{center:accessCenter,heading,width:accessWidth,depth:accessDepth},
  };
 });
}
export const accessiblePlatforms:readonly AccessiblePlatform[]=Object.freeze(accessibleBlocks.flatMap(fixtureForBlock));
const bySeatId=new Map<string,AccessiblePlatform>();
for(const platform of accessiblePlatforms){bySeatId.set(platform.id,platform);bySeatId.set(platform.pairedSeatId,platform);}
export function accessiblePlatformForSeat(id:string):AccessiblePlatform|undefined{return bySeatId.get(id);}
/** Surface-level center for either the bay or its companion. */
export function accessiblePlatformSurfaceForSeat(id:string):Vec3|undefined{
 const platform=accessiblePlatformForSeat(id);if(!platform)return undefined;
 return id===platform.pairedSeatId?[...platform.companionCenter]:[...platform.center];
}
