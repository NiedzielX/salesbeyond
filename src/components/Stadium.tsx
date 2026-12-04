import { Canvas, useThree } from '@react-three/fiber';
import { Line, Html } from '@react-three/drei';
import { useMemo, useRef, useEffect, useLayoutEffect, useState, Component, type ReactNode } from 'react';
import * as THREE from 'three';
import { layout, allSectors, sectorSeats, sectorFrame, type SectorId, type Seat } from '../data/stadium';
import {roofCutawayNormal,showRoof} from './structure';
import {createEneaModel} from '../integrations/eneaModel';
import {createBeyondAdvertising} from '../integrations/beyondAdvertising';
import {eneaLayout} from '../data/eneaLayout';
import {watchContextLoss} from './contextLoss';
import type {ClubPresentation} from '../data/clubPresentation';
import {installSeatPicking} from '../integrations/seatPicking';
import {writeSeatTransforms,createSeatColors,seatsWithChairs} from '../integrations/seatInstances';
import Crowd from './Crowd';
import LandscapeTrees from './LandscapeTrees';
import type {Point} from '../domain/camera';
import type { View } from '../domain/selection';
import {webGL2Available} from '../domain/webglSupport';
import {StadiumCamera,type StadiumCameraProps} from './StadiumCamera';
import {rowHighlightPaths} from '../domain/rowHighlight';
import AccessiblePlatforms from './AccessiblePlatforms';
import {accessiblePlatformForSeat} from '../data/accessiblePlatforms';
import {useI18n} from './I18nProvider';
export type { View } from '../domain/selection';
type Props = {sector: SectorId | null; seat:Seat|null; row:number;rowFocused?:boolean; chosenIds:readonly string[]; inventory?:ReadonlyMap<string,Seat>; view:View; roof:boolean; crowd:boolean; flying:boolean; navigationGeneration:number; recenterRequest:StadiumCameraProps['recenterRequest']; profile:ClubPresentation; captureContext:StadiumCameraProps['captureContext']; currency?:string; onSector:(id:SectorId,row?:number)=>void; onSeat:(seat:Seat)=>void; reset:number; onReady:(generation:number)=>void; onUnavailable:()=>void;onPreview:StadiumCameraProps['onPreview']};
function Box({position,size,color,rotation=0,tiltX=0,tiltZ=0}: {position:[number,number,number];size:[number,number,number];color:string;rotation?:number;tiltX?:number;tiltZ?:number}){return <mesh position={position} rotation={[tiltX,rotation,tiltZ]} receiveShadow castShadow><boxGeometry args={size}/><meshStandardMaterial color={color} roughness={.8}/></mesh>}
function Architecture({roof,view,side}:{roof:boolean;view:View;side:number}){
 const parts=useMemo(()=>[...createEneaModel(),...createBeyondAdvertising()],[]);
 const planes=useMemo(()=>{const normal=roofCutawayNormal(view,side);return normal?[new THREE.Plane(new THREE.Vector3(...normal),0)]:[];},[view,side]);
 return <group>{parts.filter(p=>p.layer==='bowl'||roof).map(p=><mesh key={p.name} geometry={p.geometry} receiveShadow castShadow={p.castShadow!==false}><meshStandardMaterial color={p.color} roughness={p.layer==='frame'?.55:.85} side={THREE.DoubleSide} transparent={p.opacity!==undefined} opacity={p.opacity??1} depthWrite={p.opacity===undefined} clippingPlanes={p.layer==='bowl'?undefined:planes} clipShadows/></mesh>)}</group>;
}
function Pitch(){
 const markings=useMemo(()=>{
 const rect=(a:number,b:number,x=0,z=0):[number,number,number][]=>[[-a/2+x,.15,-b/2+z],[a/2+x,.15,-b/2+z],[a/2+x,.15,b/2+z],[-a/2+x,.15,b/2+z],[-a/2+x,.15,-b/2+z]];
 return [rect(105,68),[[0,.15,-34],[0,.15,34]] as [number,number,number][],...[-1,1].flatMap(s=>[rect(16.5,40.32,s*44.25),rect(5.5,18.32,s*49.75)]),Array.from({length:65},(_,i)=>[Math.cos(i/64*Math.PI*2)*9.15,.15,Math.sin(i/64*Math.PI*2)*9.15] as [number,number,number])];},[]);
 return <group><Box position={[0,-.4,0]} size={[119,.7,82]} color="#417a55"/>{Array.from({length:14},(_,i)=><Box key={i} position={[-48.75+i*7.5,0,0]} size={[7.5,.12,68]} color={i%2?'#72a16a':'#7caa73'}/>)}{markings.map((p,i)=><Line key={i} points={p} color="#edf4dd" lineWidth={1.2}/>)}{[-1,1].map(s=><group key={s}><Line points={[[s*52.5,.2,-3.66],[s*52.5,2.44,-3.66],[s*52.5,2.44,3.66],[s*52.5,.2,3.66]]} color="white" lineWidth={3}/></group>)}</group>
}
function DemoSeats({sector,onSeat,selected,interactive,row,focusRow,overview,onSector,emphasized,chosen,inventory,currency,profile}:{sector:SectorId;onSeat:(seat:Seat)=>void;selected:Seat|null;interactive:boolean;row:number;focusRow:boolean;overview:boolean;onSector:(id:SectorId,row?:number)=>void;emphasized:boolean;chosen:ReadonlySet<string>;inventory?:ReadonlyMap<string,Seat>;currency:string;profile:ClubPresentation}){
 const {t,money}=useI18n();
 const ref=useRef<THREE.InstancedMesh>(null);const backs=useRef<THREE.InstancedMesh>(null);const all=useMemo(()=>sectorSeats(sector),[sector]);
 const seats=useMemo(()=>seatsWithChairs(all),[all]);
 const bays=useMemo(()=>all.filter(seat=>seat.kind==='wheelchair_bay'),[all]);
 const highlightPaths=useMemo(()=>focusRow?rowHighlightPaths(all,row,eneaLayout.seatSpacing):[],[all,focusRow,row]);
 const [hovered,setHovered]=useState<Seat|null>(null);
 const hover=interactive?hovered:null;
 const rowStart=all.find(s=>s.row===row);
 useEffect(()=>{if(!interactive)setHovered(null);return()=>{document.body.style.cursor='auto';};},[interactive]);
 const colors=useRef<ReturnType<typeof createSeatColors>|null>(null);
 useLayoutEffect(()=>{
 if(!ref.current||!backs.current)return;
 writeSeatTransforms(seats,ref.current,backs.current);colors.current=createSeatColors(seats,ref.current,backs.current);
 const picking=[installSeatPicking(ref.current),installSeatPicking(backs.current)];
 return()=>{picking.forEach(index=>index.dispose());colors.current=null;};
 },[seats]);
 useLayoutEffect(()=>{colors.current?.update({selectedId:selected?.id??null,hoveredId:hover?.id??null,row:focusRow?row:null,emphasized,chosen,inventory,palette:profile.colors});},[seats,selected?.id,hover?.id,focusRow,row,emphasized,chosen,inventory,profile.colors]);
 const liveHover=hover&&inventory?.get(hover.id),hoverInfo=hover&&liveHover?{...hover,price:liveHover.price,available:liveHover.available}:hover;
 return <group
  onClick={interactive?e=>{e.stopPropagation();if(e.instanceId!==undefined){const seat=seats[e.instanceId];if(overview)onSector(seat.sectorId,seat.row);else{const live=inventory?.get(seat.id);onSeat(live?{...seat,price:live.price,available:live.available}:seat);}}}:undefined}
  onPointerMove={interactive?e=>{e.stopPropagation();const seat=e.instanceId===undefined?null:seats[e.instanceId];setHovered(seat);document.body.style.cursor=seat?'pointer':'auto';}:undefined}
  onPointerOut={interactive?()=>{setHovered(null);document.body.style.cursor='auto';}:undefined}
 ><instancedMesh ref={ref} args={[undefined,undefined,seats.length]}><boxGeometry args={[1,layout.seatThickness,eneaLayout.seatDepth]}/><meshStandardMaterial roughness={.5}/></instancedMesh><instancedMesh ref={backs} args={[undefined,undefined,seats.length]}><boxGeometry args={[1,.56,.09]}/><meshStandardMaterial roughness={.5}/></instancedMesh>
 {bays.map(bay=>{const live=inventory?.get(bay.id)??bay;const platform=accessiblePlatformForSeat(bay.id);const color=selected?.id===bay.id?profile.colors.selected:chosen.has(bay.id)?'#199b7a':live.available?'#7857c7':'#9aa7b7';const rowEmphasized=focusRow&&bay.row===row;return <mesh key={bay.id} position={[bay.position[0],bay.position[1]-layout.seatThickness/2+.011,bay.position[2]]} rotation={[0,bay.heading??0,0]} receiveShadow onClick={interactive?event=>{event.stopPropagation();if(overview)onSector(bay.sectorId,bay.row);else onSeat(live);}:undefined} onPointerMove={interactive?event=>{event.stopPropagation();setHovered(bay);document.body.style.cursor='pointer';}:undefined}><boxGeometry args={[platform?.width??.9,.022,platform?.depth??1.4]}/><meshStandardMaterial color={color} emissive={rowEmphasized?profile.colors.primary:'#000000'} emissiveIntensity={rowEmphasized?.45:0} roughness={.7}/></mesh>;})}
 {highlightPaths.map((points,index)=>points.length===1
  ?<mesh key={`${row}-${index}`} position={points[0]} rotation-x={-Math.PI/2} renderOrder={5} raycast={()=>null}><ringGeometry args={[.22,.32,24]}/><meshBasicMaterial color={profile.colors.primary} depthTest={false} depthWrite={false} toneMapped={false}/></mesh>
  :<Line key={`${row}-${index}`} points={points} color={profile.colors.primary} lineWidth={3} depthTest={false} depthWrite={false} renderOrder={5} raycast={()=>null}/>) }
 {focusRow&&rowStart&&<Html position={[rowStart.position[0],rowStart.position[1]+1.5,rowStart.position[2]]} center style={{pointerEvents:'none'}} zIndexRange={[6,0]}><span className="row-marker">{t('scene3d.rowMarker',{row})}</span></Html>}{hoverInfo&&<Html position={[hoverInfo.position[0],hoverInfo.position[1]+2.5,hoverInfo.position[2]]} center style={{pointerEvents:'none'}} zIndexRange={[7,0]}><div className="seat-tooltip"><strong>{t('scene3d.section',{sector:hoverInfo.sectorId})} · {t('scene3d.row',{row:hoverInfo.row})}</strong><span>{t('scene3d.seat',{seat:hoverInfo.number})}<b>{hoverInfo.available?money(Math.round(hoverInfo.price*100),currency):t('scene3d.occupied')}</b></span><small>{t(hoverInfo.kind==='wheelchair_bay'?'seatKind.wheelchair_bay':hoverInfo.kind==='companion_seat'?'seatKind.companion_seat':'seatKind.seat')} · {t(hoverInfo.available?'scene3d.pickSeat':'scene3d.viewOccupied')}</small></div></Html>}</group>
}
function Scene(p:Props){const {gl}=useThree();
useEffect(()=>watchContextLoss(gl.domElement,p.onUnavailable),[gl,p.onUnavailable]);
const chosen=useMemo(()=>new Set(p.chosenIds),[p.chosenIds]);
const [hover,setHover]=useState<SectorId|null>(null);
return <><color attach="background" args={['#eef1f3']}/><fog attach="fog" args={['#eef1f3',260,640]}/><ambientLight intensity={.65}/><hemisphereLight args={['#e9f3ff','#8e9c8b',1.1]}/><directionalLight position={[-90,140,40]} intensity={2.5} castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-180} shadow-camera-right={180} shadow-camera-top={180} shadow-camera-bottom={-180} shadow-camera-far={500} shadow-bias={-.001}/><mesh rotation-x={-Math.PI/2} position-y={-1.5} receiveShadow><planeGeometry args={[1800,1800]}/><meshStandardMaterial color="#e0e5df"/></mesh><Box position={[0,-1,0]} size={[270,.8,236]} color="#c8d1ce"/><Box position={[0,-.5,0]} size={[258,.5,224]} color="#dfe3e2"/>
<LandscapeTrees/>
<Pitch/><Architecture view={p.view} side={allSectors.find(s=>s.id===p.sector)?.side??-1} roof={showRoof(p.roof,p.flying)}/>
<AccessiblePlatforms sector={p.view==='sector'?p.sector:null} onSeat={p.onSeat} inventory={p.inventory}/>
{allSectors.map(s=><group key={s.id}>
{p.view==='overview'&&<Html position={sectorFrame(s.id).target.map((v,i)=>v+(i===1?6:0)) as Point} center distanceFactor={180} zIndexRange={[5,0]}><button className={`sector-label ${hover===s.id?'active':''}`} onMouseEnter={()=>setHover(s.id)} onMouseLeave={()=>setHover(null)} onClick={()=>p.onSector(s.id)}>{s.id}<span> ↗</span></button></Html>}
<DemoSeats profile={p.profile} chosen={chosen} inventory={p.inventory} currency={p.currency??'PLN'} sector={s.id} selected={p.seat} row={p.row} onSeat={p.onSeat} onSector={p.onSector} overview={p.view==='overview'} emphasized={p.view==='overview'&&hover===s.id} interactive={p.view!=='seat'} focusRow={p.view==='sector'&&!!p.rowFocused&&p.sector===s.id}/></group>)}
<Crowd enabled={p.crowd} view={p.view} seatId={p.seat?.id??null} flying={p.flying}/>
<StadiumCamera {...p}/></>}
function Unavailable({notify}:{notify:()=>void}){
 const {t}=useI18n();
 useEffect(()=>notify(),[notify]);
 return <div className="webgl-error" role="alert">{t('scene3d.unavailable')}<br/>{t('scene3d.enableWebgl')}<br/>{t('scene3d.seatViewUnavailable')}</div>;
}
class Boundary extends Component<{children:ReactNode;notify:()=>void},{error:boolean}>{
 state={error:false};
 static getDerivedStateFromError(){return {error:true}}
 render(){return this.state.error?<Unavailable notify={this.props.notify}/>:this.props.children}
}
export default function Stadium(props:Props){const {t}=useI18n();const [available]=useState(webGL2Available);return available?<Boundary notify={props.onUnavailable}><Canvas fallback={<p>{t('scene3d.overviewFallback')}</p>} shadows dpr={[1,1.7]} camera={{position:[148,138,168],fov:43,near:.1,far:1200}} gl={{antialias:true,localClippingEnabled:true}}><Scene {...props}/></Canvas></Boundary>:<Unavailable notify={props.onUnavailable}/>}
