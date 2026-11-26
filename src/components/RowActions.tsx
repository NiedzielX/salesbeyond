import {ArrowLeft,ChevronDown,ChevronUp} from 'lucide-react';
import {useI18n} from './I18nProvider';
type Props={row:number;rows:readonly number[];preview:boolean;onRow:(row:number)=>void;onBack:()=>void};
export default function RowActions({row,rows,preview,onRow,onBack}:Props){
 const {t}=useI18n();
 const index=rows.indexOf(row);
 return <div className="row-actions" role="group" aria-label={t('row.navigation')}>
  {preview?<button className="row-return" onClick={onBack}><ArrowLeft size={16}/>{t('row.back',{row})}</button>:<>
   <button onClick={()=>onRow(rows[0])}>{t('row.first')}</button>
   <div className="row-stepper"><button disabled={index<=0} aria-label={t('row.previous')} onClick={()=>onRow(rows[index-1])}><ChevronDown size={15}/></button><strong>{t('row.label',{row})}</strong><button disabled={index<0||index>=rows.length-1} aria-label={t('row.next')} onClick={()=>onRow(rows[index+1])}><ChevronUp size={15}/></button></div>
  </>}
 </div>;
}
