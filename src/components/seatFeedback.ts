import type {Seat} from '../data/stadium.ts';
import type {ClubPresentationColors} from '../data/clubPresentation.ts';

/** Viewing an occupied chair does not change its availability for a future cart. */
export function seatColor(seat:Seat&{ownedHold?:boolean},selectedId:string|null,hoveredId:string|null,focusedRow:number|null,inBasket=false,palette?:ClubPresentationColors){
 if(seat.id===selectedId)return palette?.selected??'#ffd268';
 if(inBasket&&(seat.available||seat.ownedHold))return '#199b7a';
 if(!seat.available)return '#88929c';
 if(seat.id===hoveredId)return palette?.primary??'#ffdf91';
 if(seat.row===focusedRow)return palette?.focus??'#8fd9ff';
 return palette?(seat.accent?palette.surface:palette.seat):(seat.accent?'#dce8f5':'#205da9');
}
