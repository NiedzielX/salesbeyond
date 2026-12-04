import type {RuntimePatch} from './pinnedPresentationPatch.ts';

const anchor='setCategoryColourOverride(e){this.colourOverride=e,this.recolourCategories()}';
const method=`setPresentation(presentation){
 if(this.destroyed)return;
 this.theme={...this.theme,...presentation.theme};
 this.canvasBackground=this.resolveCanvasBackground();
 this.container.style.background=this.canvasBackground;
 this.effSelection=this.resolveSelectionColor();
 this.hoverRing.stroke(this.effSelection);
 this.focusRing.stroke(presentation.focusColor??this.effSelection);
 for(const id of Array.from(this.selectionMarkers.keys()))this.syncSelectionMarker(id);
 if(presentation.categoryColours!==undefined)this.setCategoryColourOverride(presentation.categoryColours);
 else this.recolourCategories();
 this.bgLayer.batchDraw();this.seatLayer.batchDraw();this.overlayLayer.batchDraw();
}`;
export const mapPresentationPatch:RuntimePatch={
 file:'dist/index.js',
 sha256:'ef246a03335f8cb257596ffa02754dd58529362ca57b085971bf9e59e1709cbf',
 edits:[{find:anchor,replace:method+anchor}],
};
