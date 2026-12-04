export type VenuePresentation=Readonly<{lookAroundHint?:string}>;
export type MapPresentation=Readonly<{
 theme:Readonly<{background:string;selectionColor:string;accent:string;seatLabelColor:string}>;
 focusColor:string;
 categoryColours:Readonly<Record<string,string>>;
}>;
export type PresentationPort<T>={setPresentation(presentation:T):void};
/** Public API introduced by our pinned build transform; never inspect engine internals. */
export function presentationPort<T>(value:unknown):PresentationPort<T>{
 if(typeof value!=='object'||value===null||!('setPresentation'in value)||typeof value.setPresentation!=='function')throw new Error('Presentation runtime API is unavailable');
 return value as PresentationPort<T>;
}
