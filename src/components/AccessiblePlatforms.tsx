import {Html,Line} from '@react-three/drei';
import {accessiblePlatforms,accessibleTerraces} from '../data/accessiblePlatforms';
import {resolveSeat,type Seat} from '../data/stadium';
import {useI18n} from './I18nProvider';

/** Buttons at a shared screen anchor retain separate, fixed-size targets at any zoom. */
export default function AccessiblePlatforms({sector,onSeat,inventory}:{sector:string|null;onSeat:(seat:Seat)=>void;inventory?:ReadonlyMap<string,Seat>}){
 const {t}=useI18n();
 return <group>
  {accessiblePlatforms.map(({id,center,heading,width,depth})=><group key={id} position={center} rotation={[0,heading,0]}>
   <Line points={[[-width/2,.031,-depth/2],[width/2,.031,-depth/2],[width/2,.031,depth/2],[-width/2,.031,depth/2],[-width/2,.031,-depth/2]]} color="#fff" lineWidth={2} raycast={()=>null}/>
  </group>)}
  {accessibleTerraces.filter(terrace=>terrace.sectorId===sector).map(terrace=>{
   const bays=accessiblePlatforms.filter(platform=>platform.terrace===terrace);
   const anchor:[number,number,number]=[(bays[0].center[0]+bays[1].center[0])/2,terrace.surfaceY+1.65,bays[0].center[2]];
   return <Html key={terrace.id} position={anchor} center style={{pointerEvents:'none'}}>
    <div style={{display:'flex',gap:4,flexDirection:terrace.side===0?'row-reverse':'row'}}>
     {bays.map(platform=>{
      const seat=inventory?.get(platform.id)??resolveSeat(platform.id);
      if(!seat)return null;
      return <button key={seat.id} type="button" className="platform-symbol" style={{pointerEvents:'auto',padding:0}} title={t('scene3d.accessiblePlatform')} aria-label={t('scene3d.pickAccessible',{sector:seat.sectorId,row:seat.row,seat:seat.number})} onPointerDown={event=>event.stopPropagation()} onClick={event=>{event.stopPropagation();onSeat(seat);}}>♿</button>;
     })}
    </div>
   </Html>;
  })}
 </group>;
}
