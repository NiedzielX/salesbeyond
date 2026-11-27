import type pl from './pl.ts';
import type {SeatRuleResult} from '../domain/seatRules.ts';
export type UiMessage=Readonly<{key:keyof typeof pl;params?:Readonly<Record<string,string|number>>}>;
export function uiMessage(key:UiMessage['key'],params?:UiMessage['params']):UiMessage{return {key,params};}
export function renderUiMessage(value:UiMessage|null,t:(key:UiMessage['key'],params?:UiMessage['params'])=>string):string{
 return value?t(value.key,value.params):'';
}
export function ruleNotice(reason:SeatRuleResult['reason'],max:number):UiMessage|null{
 switch(reason){
  case 'closed':return uiMessage('notice.closed');case 'sold-out':return uiMessage('notice.soldOut');
  case 'orphan-seat':return uiMessage('notice.orphan');case 'limit':return uiMessage('notice.limit',{max});
  case 'unavailable':return uiMessage('notice.unavailable');case 'unknown-seat':return uiMessage('notice.unknownSeat');
  case 'invalid-limit':return uiMessage('notice.invalidLimit');default:return null;
 }
}
export function routeNotice(notice:string|null):UiMessage|null{
 switch(notice){case 'unknown-event':return uiMessage('route.unknownEvent');case 'invalid-seat':return uiMessage('route.invalidSeat');case 'legacy-event':return uiMessage('route.legacyEvent');default:return null;}
}
export function fanSessionNotice(result:{invalidLink:boolean;unavailable:boolean;invalid:boolean;discarded:number;restored:boolean;basketCount:number}):UiMessage|null{
 return result.invalidLink?uiMessage('session.invalidLink'):result.unavailable?uiMessage('session.storageUnavailable'):result.invalid?uiMessage('session.invalid'):result.discarded?uiMessage('session.discarded',{count:result.discarded}):result.restored&&result.basketCount?uiMessage('session.restored'):null;
}
