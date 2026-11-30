import {eneaLayout, standRow, type Vec3} from './eneaLayout.ts';

export type TerraceBounds=Readonly<{left:number;right:number;front:number;back:number}>;
type TerraceSurface=Readonly<{center:Vec3;width:number;depth:number}>;
export type AccessibleTerrace=Readonly<{
 id:string;
 sectorId:string;
 side:0|1;
 row:number;
 surfaceY:number;
 deckBounds:TerraceBounds;
 approachBounds:TerraceBounds;
 deck:TerraceSurface;
 approach:TerraceSurface;
 portalRow:number;
 portalHeight:number;
 guardHeight:number;
}>;
export type AccessiblePlatform=Readonly<{
 id:string;
 pairId:string;
 pairedSeatId:string;
 sectorId:string;
 terrace:AccessibleTerrace;
 center:Vec3;
 heading:number;
 width:number;
 depth:number;
 companionCenter:Vec3;
}>;

const terraceRow=23;
const portalRow=28;
const firstBay=35;
const stepHalf=eneaLayout.rowDepth/2;
const spacing=eneaLayout.seatSpacing;
const standColumns=Math.floor(2*eneaLayout.straightHalfX/spacing);
const aisleCenter=(5*33+1-(standColumns-1)/2)*spacing;
const halfSeat=eneaLayout.seatWidth/2;
const deckZ=(side:0|1,radial:number)=>(side===0?1:-1)*(eneaLayout.straightHalfZ+eneaLayout.cornerRadius+radial);
const surface=(side:0|1,bounds:TerraceBounds,y:number):TerraceSurface=>({
 center:[(bounds.left+bounds.right)/2,y,deckZ(side,(bounds.front+bounds.back)/2)],
 width:bounds.right-bounds.left,
 depth:bounds.back-bounds.front,
});

// Four row-23 places at the edge of each seating block adjoin an existing lateral aisle.
export const accessibleTerraces:readonly AccessibleTerrace[]=([0,1] as const).map(side=>{
 const sectorId=side===0?'I-3':'III-3';
 const {deckY,radial}=standRow(side,terraceRow-1);
 const deckBounds={
  left:aisleCenter-6*spacing+halfSeat+.01,right:aisleCenter+2*spacing-halfSeat-.03,
  front:standRow(side,terraceRow-2).radial+stepHalf,back:radial+stepHalf,
 };
 const approachBounds={left:deckBounds.right-1.28,right:deckBounds.right,front:deckBounds.back,back:standRow(side,portalRow-2).radial+stepHalf};
 return {
  id:`${sectorId}-r${terraceRow}-terrace`,sectorId,side,row:terraceRow,surfaceY:deckY,deckBounds,approachBounds,
  deck:surface(side,deckBounds,deckY),approach:surface(side,approachBounds,deckY),portalRow,portalHeight:2.22,guardHeight:1.02,
 };
});

export const accessiblePlatforms:readonly AccessiblePlatform[]=accessibleTerraces.flatMap(terrace=>[0,1].map(index=>{
 const {sectorId,row,side,deckBounds}=terrace;
 const number=firstBay+index*2;
 const along=deckBounds.left+.46+index*1.4;
 const z=deckZ(side,deckBounds.front+.76);
 return {
  id:`${sectorId}-${row}-${number}`,pairedSeatId:`${sectorId}-${row}-${number+1}`,pairId:`${sectorId}-r${row}-p${index+1}`,
  sectorId,terrace,center:[along,terrace.surfaceY,z],heading:side===0?0:Math.PI,width:.9,depth:1.4,
  companionCenter:[along+.7,terrace.surfaceY,z],
 };
}));

const bySeatId=new Map<string,AccessiblePlatform>();
for(const platform of accessiblePlatforms){
 bySeatId.set(platform.id,platform);
 bySeatId.set(platform.pairedSeatId,platform);
}
export function accessiblePlatformForSeat(id:string){return bySeatId.get(id);}
