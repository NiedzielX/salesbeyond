import {ArrowUpRight,MapPin} from 'lucide-react';
import {useI18n} from './I18nProvider';
import {resolveClubPresentation} from '../data/clubPresentation';

export default function ExperienceHeader({onAbout}:{onAbout:()=>void}){
 const {locale,setLocale,t}=useI18n();
 const profile=resolveClubPresentation(new URLSearchParams(window.location.search).get('club'));
 const location=t(profile.id==='poznan-demo'?'profile.poznanLocation':'profile.neutralLocation');
 const name=profile.id==='poznan-demo'?profile.name:t('profile.neutralName');
 return <>
  <header className="header">
   <a className="wordmark" href={window.location.pathname+window.location.search} aria-label={t('homeLabel')}><span className="brand-symbol">s<span>↗</span></span>salesbeyond<span className="brand-period">.</span></a>
   <span className="header-divider"/><span className="header-project">{t('footballClubs')}</span>
   <nav>
    <label className="language-control"><span className="sr-only">{t('languageLabel')}</span><select aria-label={t('languageLabel')} value={locale} onChange={e=>setLocale(e.target.value==='en'?'en':'pl')}><option value="pl">PL</option><option value="en">EN</option></select></label>
    <button onClick={onAbout}>{t('aboutProject')} <ArrowUpRight size={14}/></button><span className="demo-pill"><i/> {t('interactiveDemo')}</span>
   </nav>
  </header>
  <div className="intro experience-intro"><div className="intro-copy"><div className="eyebrow"><span/>{t('firstScenario')} · {location}</div><h1>{t('titleFirst')}<br/><span>{t('titleSecond')}</span></h1><p>{t('introFirst')}<br/>{t('introSecond')}</p></div><div className="intro-meta"><div className="stadium-mark"><span>{profile.id==='poznan-demo'?'1922':'DEMO'}</span><b>{profile.id==='poznan-demo'?'POZNAŃ':'CLUB'}</b><span>{t('stadiumWord')}</span></div><div><span className="small-label">{t('fanExperience')}</span><strong>{name}</strong><span className="location"><MapPin size={12}/>{location}</span></div></div></div>
 </>;
}
