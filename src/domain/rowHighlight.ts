import type {Seat} from '../data/stadium.ts';

export type RowHighlightSeat=Pick<Seat,'row'|'number'|'position'>;
export type RowHighlightPoint=[number,number,number];

/** Build row polylines in seat-number order, leaving real aisles unbridged. */
export function rowHighlightPaths(
 seats:readonly RowHighlightSeat[],
 row:number,
 seatSpacing:number,
 aisleGapFactor=1.8,
 yOffset=.16,
):RowHighlightPoint[][]{
 const ordered=seats.filter(seat=>seat.row===row).slice().sort((a,b)=>a.number-b.number);
 const paths:RowHighlightPoint[][]=[];
 let current:RowHighlightPoint[]=[];
 let previous:RowHighlightSeat|undefined;
 // A single place between aisles is still part of the row; the view draws a ring.
 const flush=()=>{if(current.length)paths.push(current);current=[];};
 for(const seat of ordered){
  if(previous&&Math.hypot(seat.position[0]-previous.position[0],seat.position[2]-previous.position[2])>seatSpacing*aisleGapFactor)flush();
  current.push([seat.position[0],seat.position[1]+yOffset,seat.position[2]]);
  previous=seat;
 }
 flush();
 return paths;
}
