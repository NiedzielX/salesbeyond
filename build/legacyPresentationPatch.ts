import type {RuntimePatch} from './pinnedPresentationPatch.ts';

/** Exact v0.109.1 ESM artifacts used by the Vite build and optimizeDeps. */
export const legacyPresentationPatches:RuntimePatch[]=[
 {
  file:'node_modules/@seatlayer/core/dist/view3d/index.js',
  sha256:'70c4b2ae58ae2fd981d1ccdc807a8af6db00abaf2f5c709a8456c5d248b26d7d',
  edits:[
   {find:'function gu(t,e,n={}){let r=performance.now(),',replace:'function gu(t,e,n={}){let presentationOptions={...n},r=performance.now(),'},
   {find:'Ht={container:t,model:o,opts:n,analytics:i,',replace:'Ht={container:t,model:o,opts:presentationOptions,analytics:i,'},
   {find:'let Yt={setAvailability(h){',replace:'let Yt={setPresentation(h){if(Object.prototype.hasOwnProperty.call(h,"lookAroundHint")){presentationOptions.lookAroundHint=h.lookAroundHint,L?.setLookAroundHint(h.lookAroundHint)}},setAvailability(h){'},
  ],
 },
 {
  file:'node_modules/@seatlayer/core/dist/openPanorama-VD6PE3YZ.js',
  sha256:'d43d7106f540ed25732feb48581972d845be983fd8f1998d04f971d02d1ea67b',
  edits:[
   {find:'if(U)u.syncFromCamera(),H.setVisible(!1),h(!1),a.requestRender(),g(U);',replace:'if(U){U.setLookAroundHint(o.lookAroundHint),u.syncFromCamera(),H.setVisible(!1),h(!1),a.requestRender(),g(U)}'},
   {find:'F={close(){if(l)return;let e=()=>{T(),o.onClose?.()};cancelAnimationFrame(C),G(0,e)},dispose:T};return h.addEventListener("click",()=>F.close()),F}',replace:'F={close(){if(l)return;let e=()=>{T(),o.onClose?.()};cancelAnimationFrame(C),G(0,e)},setLookAroundHint(h){_.textContent=Z(h)},dispose:T};return h.addEventListener("click",()=>F.close()),F}'},
  ],
 },
 {
  file:'node_modules/@seatlayer/core/dist/chunk-FYJJSWEM.js',
  sha256:'13581c0cfada7cd33a26d45784fa1cdfe7efe355fe495165d9e8f74ea04baea6',
  edits:[
   {find:'{close:V,dispose(){L=!0,I=!0,W()}}',replace:'{close:V,setLookAroundHint(h){C.textContent=se(h)},dispose(){L=!0,I=!0,W()}}'},
  ],
 },
];
