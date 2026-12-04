import {useState,useCallback} from 'react';
import {freshFanState,readFanSession,launchFanState,saveFanSession,type FanStorage,type FanState,type SeatResolver} from '../domain/fanSession';
import {fanSessionNotice,renderUiMessage,uiMessage,type UiMessage} from '../i18n/uiMessage';
import {useI18n} from './I18nProvider';
export function useFanSession(eventId:string,legacyOnly:boolean,resolve:SeatResolver,isolated=false){
 const {t}=useI18n();
 const [bootstrap]=useState(()=>{
 if(isolated)return {state:freshFanState(),storage:null,notice:null};
 let storage:FanStorage|null=null;try{storage=window.localStorage;}catch{/* Storage may be denied by browser settings. */}
 const result=readFanSession(storage,legacyOnly,eventId,resolve),linked=launchFanState(result.state,window.location.search,legacyOnly,resolve);
 const state=legacyOnly?linked.state:{...linked.state,basket:[],ticketTypeBySeat:{}};
 const notice=fanSessionNotice({...result,invalidLink:linked.invalidLink,discarded:legacyOnly?result.discarded:0,basketCount:state.basket.length});
 return {state,storage:result.unavailable?null:storage,notice};
 });
 const [notice,setNotice]=useState<UiMessage|null>(bootstrap.notice);
 const save=useCallback((state:FanState)=>{if(isolated)return;if(!saveFanSession(bootstrap.storage,state,legacyOnly,eventId))setNotice(current=>current?.key==='session.storageUnavailable'?current:uiMessage('session.storageUnavailable'));},[bootstrap,isolated,legacyOnly,eventId]);
 return {initial:bootstrap.state,notice:renderUiMessage(notice,t),dismiss:()=>setNotice(null),save};
}
