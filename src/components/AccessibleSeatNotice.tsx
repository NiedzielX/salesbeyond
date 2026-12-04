import type {SeatKind} from '../data/stadium';
import {useI18n} from './I18nProvider';
export default function AccessibleSeatNotice({kind}:{kind:SeatKind}){
 const {t}=useI18n();if(kind==='seat')return null;
 return <div className="accessible-seat-notice"><span aria-hidden="true">{kind==='wheelchair_bay'?'♿':'👥'}</span><strong>{t(kind==='wheelchair_bay'?'seatKind.wheelchair_bay':'seatKind.companion_seat')}</strong></div>;
}
