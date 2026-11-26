import type {Seat} from '../data/stadium.ts';

export type CompanionPolicy='optional'|'requires_pair';

export function seatKindLabel(kind:Seat['kind']){
 return kind==='wheelchair_bay'?'Zatoka dla wózka':kind==='companion_seat'?'Miejsce opiekuna':'Fotel standardowy';
}

export function seatAccessibleName(seat:Seat){
 return `Sektor ${seat.sectorId}, rząd ${seat.row}, miejsce ${seat.number}, ${seatKindLabel(seat.kind)}`;
}

/** Resolve the smallest atomic addition allowed by the event policy. */
export function accessibleAddition(seat:Seat,resolve:(id:string)=>Seat|null,policy:CompanionPolicy):Seat[]{
 if(policy!=='requires_pair'||seat.kind!=='companion_seat')return [seat];
 if(!seat.pairedSeatId||!seat.pairId)return [];
 const pair=resolve(seat.pairedSeatId);
 if(!pair||pair.pairId!==seat.pairId||pair.pairedSeatId!==seat.id||pair.kind===seat.kind||pair.kind==='seat')return [];
 return [pair,seat];
}

export function pairedRemovalIds(seat:Seat,policy:CompanionPolicy){
 return policy==='requires_pair'&&seat.kind==='wheelchair_bay'&&seat.pairedSeatId?[seat.id,seat.pairedSeatId]:[seat.id];
}
