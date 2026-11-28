import {Html,Line} from '@react-three/drei';
import {accessiblePlatforms} from '../data/accessiblePlatforms';
import {resolveSeat,type Seat} from '../data/stadium';
import {useI18n} from './I18nProvider';

/** Solid deck/support surfaces are authored in createEneaModel; pins select exact bays. */
export default function AccessiblePlatforms({sector,onSeat,inventory}:{sector:string|null;onSeat:(seat:Seat)=>void;inventory?:ReadonlyMap<string,Seat>}){
 const {t}=useI18n();
 return <group>{accessiblePlatforms.map(platform=>{
  const {center}=platform;
  const seat=inventory?.get(platform.id)??resolveSeat(platform.id);
  return <group key={platform.id}>
   <group position={[center[0],center[1],center[2]]} rotation={[0,platform.heading,0]}>
    <mesh position={[0,.012,0]} receiveShadow><boxGeometry args={[platform.width,.024,platform.depth]}/><meshStandardMaterial color="#325e9e" roughness={.85}/></mesh>
    <Line points={[[-platform.width/2,.035,-platform.depth/2],[platform.width/2,.035,-platform.depth/2],[platform.width/2,.035,platform.depth/2],[-platform.width/2,.035,platform.depth/2],[-platform.width/2,.035,-platform.depth/2]]} color="#fff" lineWidth={2} raycast={()=>null}/>
    {sector===platform.sectorId&&seat&&<Html position={[0,.15,0]} center style={{pointerEvents:'auto'}}><button type="button" className="platform-symbol" style={{transform:`translateX(${platform.id.endsWith('-1')?-12:12}px)`,padding:0}} title={t('scene3d.accessiblePlatform')} aria-label={t('scene3d.pickAccessible',{sector:seat.sectorId,row:seat.row,seat:seat.number})} onPointerDown={event=>event.stopPropagation()} onClick={event=>{event.stopPropagation();onSeat(seat);}}>♿</button></Html>}
   </group>
  </group>;
 })}</group>;
}
