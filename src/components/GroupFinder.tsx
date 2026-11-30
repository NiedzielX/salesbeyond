import {useEffect,useMemo,useState} from 'react';
import {Users,Search,Eye,Plus} from 'lucide-react';
import {adjacentSeats,basketLimit,basketTotal,refreshGroupProposal} from '../domain/basket';
import type {Seat,SectorId} from '../data/stadium';
import {useI18n} from './I18nProvider';
type Proposal={seats:Seat[];budget:number;quantity:number;ruleKey:string};
type TranslationKey = Parameters<ReturnType<typeof useI18n>['t']>[0];
type Props={resolve?:(id:string)=>Seat|null;scope:SectorId[];scopeLabel:string;maxPrice:number;currency?:string;basket:Seat[];onPreview:(seat:Seat)=>void;onAdd:(seats:Seat[])=>Promise<boolean>;addLocked:boolean;accept:(seats:Seat[])=>boolean;ruleKey:string;eventMessage:string};
export default function GroupFinder({scope,scopeLabel,maxPrice,currency='PLN',basket,onPreview,onAdd,accept,ruleKey,eventMessage,resolve,addLocked}:Props){
 const {t,money,count}=useI18n();
 const [adding,setAdding]=useState(false);
 const [quantity,setQuantity]=useState(2),[proposal,setProposal]=useState<Proposal|null>(null),[message,setMessage]=useState<TranslationKey|null>(null);
 // Retain the last actual observation, not just the initial demo records. If the
 // section unloads later, the resolver must not silently revive a known held seat.
 useEffect(()=>{
 if(!proposal)return;
 const current=refreshGroupProposal(proposal.seats,resolve);
 if(current.issue==='stale'||current.issue==='missing')return;
 if(current.seats.some((s,i)=>{const previous=proposal.seats[i];return 'inventoryStatus' in s&&(!('inventoryStatus' in previous)||s.inventoryStatus!==previous.inventoryStatus||s.price!==previous.price||s.available!==previous.available);}))setProposal(previous=>previous===proposal?{...proposal,seats:current.seats}:previous);
 },[proposal,resolve]);
 const reserved=useMemo(()=>new Set(basket.map(s=>s.id)),[basket]);
 // A preview can change the active block. Keep the explicitly labelled proposal so the user can add it afterwards.
 const refreshed=proposal?refreshGroupProposal(proposal.seats,resolve,maxPrice||Infinity):null;
 const candidate=proposal&&proposal.budget===maxPrice&&proposal.quantity===quantity&&proposal.ruleKey===ruleKey?refreshed!.seats:null;
 const alreadyAdded=!!candidate?.every(s=>reserved.has(s.id));
 const overlaps=!!candidate?.some(s=>reserved.has(s.id));
 const overLimit=!!candidate&&basket.length+candidate.filter(s=>!reserved.has(s.id)).length>basketLimit;
 const problemKey:TranslationKey|null=!candidate||alreadyAdded?null:refreshed?.issue==='missing'?'group.problemMissing':refreshed?.issue==='stale'?'group.problemStale':refreshed?.issue==='unavailable'?'group.problemUnavailable':refreshed?.issue==='price'?'group.problemPrice':!alreadyAdded&&!overlaps&&!overLimit&&!accept(candidate)?'group.problemChanged':null;
 const prices=candidate?.map(s=>s.price)??[];
 const unitPrice=prices.length?Math.min(...prices)===Math.max(...prices)?money(Math.round(prices[0]*100),currency):`${money(Math.round(Math.min(...prices)*100),currency)}–${money(Math.round(Math.max(...prices)*100),currency)}`:'';
 function find(){
 const seats=adjacentSeats(scope,quantity,[...reserved],maxPrice||Infinity,accept,resolve);
 setProposal(seats.length?{seats,budget:maxPrice,quantity,ruleKey}:null);
 setMessage(seats.length?'group.ready':'group.noneFound');
 }
 async function add(){
  if(!candidate||overlaps||overLimit||problemKey||addLocked||adding)return;
  setAdding(true);
  try{setMessage(await onAdd(candidate)?'group.added':null);}
  finally{setAdding(false);}
 }
 const statusKey=eventMessage?null:problemKey??(candidate&&overLimit?'group.limit':candidate&&overlaps&&!alreadyAdded?'group.overlap':candidate?message:proposal?'group.filtersChanged':message??'group.checkPriceFirst');
 return <section className="group-finder" aria-label={t('group.ariaLabel')}>
  <div className="group-finder-heading"><Users size={21}/><div><h2>{t('group.heading')}</h2><p>{t('group.description')}</p></div></div>
  <div className="group-search"><label htmlFor="group-size">{t('group.quantity')}<select id="group-size" value={quantity} onChange={e=>{setQuantity(Number(e.target.value));setMessage(null)}}>{[2,3,4,5,6].map(n=><option key={n} value={n}>{n<5?t('group.peopleFew',{count:count(n)}):t('group.peopleMany',{count:count(n)})}</option>)}</select></label><button disabled={!!eventMessage} onClick={find}><Search size={15}/>{t('group.find')}</button><span>{t(maxPrice?'group.searchScopeBudget':'group.searchScope',{scope:scopeLabel,...(maxPrice?{amount:money(Math.round(maxPrice*100),currency)}:{})})}</span></div>
  {candidate&&<div className="group-proposal"><div><span className="proposal-label">{t('group.proposalLabel')}</span><strong>{t('group.blockRow',{sector:candidate[0].sectorId,row:candidate[0].row})}</strong><span>{t('group.seatList',{seats:candidate.map(s=>s.number).join(', '),price:unitPrice})}</span></div><b>{money(Math.round(basketTotal(candidate)*100),currency)}<small>{t('group.groupTotal')}</small></b><div className="proposal-actions"><button onClick={()=>onPreview(candidate[0])}><Eye size={15}/>{t('group.preview')}</button><button disabled={!!eventMessage||addLocked||adding||overlaps||overLimit||!!problemKey} onClick={add}><Plus size={15}/>{adding?t('basket.adding'):alreadyAdded?t('group.alreadyAdded'):overlaps||problemKey?t('group.searchAgain'):overLimit?t('group.noRoom'):t('group.addGroup')}</button></div></div>}
  <p className="group-message" role="status">{eventMessage|| (statusKey?t(statusKey):'')}</p>
 </section>;
}
