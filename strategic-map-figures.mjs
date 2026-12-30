import {assetCatalog} from './asset-catalog.mjs';
import {MAP_FIGURES,MARCH_FRAMES} from './map-figure-layout.mjs';

// The upper row holds the lit miniature, the lower row its faction-colour
// stencil. The final column is a separate standing pose, never a frozen stride.
const decoded=new Map();
function decodeSheet(kind,url){
 const current=decoded.get(kind);
 if(current?.url===url)return current.ready;
 const image=new Image(),{width,height}=MAP_FIGURES[kind];
 image.src=url;
 const ready=image.decode().then(()=>image.naturalWidth*2*height===image.naturalHeight*width*(MARCH_FRAMES+1),()=>false);
 decoded.set(kind,{url,ready});
 return ready;
}
export function prepareMapFigures(svg){
 for(const node of svg.querySelectorAll('[data-map-figure]')){
  const kind=node.dataset.mapFigure,url=assetCatalog.mapFigures[kind];
  if(!url){
   node.classList.remove('figure-ready');
   node.style.removeProperty('--figure-image');
   continue;
  }
  decodeSheet(kind,url).then(ok=>{
   if(!node.isConnected||node.dataset.mapFigure!==kind||assetCatalog.mapFigures[kind]!==url)return;
   node.classList.toggle('figure-ready',ok);
   if(ok)node.style.setProperty('--figure-image','url("'+url+'")');
   else node.style.removeProperty('--figure-image');
  });
 }
}

// These small ink silhouettes also cover an unavailable or older art pack.
function silhouette(kind){
 if(kind==='ship'||kind==='boat')return '<path d="M-16-5Q0 0 16-6L11 1H-11ZM0-5V-21M-1-19L-11-7H-1ZM2-18L12-7H2Z"/>';
 const rider=kind==='transport'?'<path d="M-8-15H3V-6H-8Z"/>':'<path d="M-7-19Q-4-28 1-21L2-18L0-17L3-11H-6L-5-16L-13-12Z"/>';
 const guard=kind==='army'?'<path d="M-17 0V-27H-31L-27-22L-31-17H-17M-23-10L-17-13L-12-10L-14-2L-18 1L-22-2Z"/>':'';
 return guard+'<path d="M-11-9L-16-3Q-15-14-7-12L4-11L9-19L15-13L13-10L10-12L8-6L11 1H8L4-5H-5L-11 1H-13L-9-6Z"/>'+rider;
}
export function mapCompany(kind,facing,scout=false){
 const {width,height,ground}=MAP_FIGURES[kind],water=kind==='ship'||kind==='boat';
 const rect=`x="${-width/2}" y="${-ground}" width="${width}" height="${height}"`;
 const fallback=silhouette(kind);
 return `<g class="army-march-company${scout?' scout-company':''}" transform="scale(${facing} 1)" data-map-figure="${kind}" style="--figure-columns:${100*(MARCH_FRAMES+1)}%;--figure-steps:${MARCH_FRAMES}">
 <rect class="army-company-hit" ${rect}/>
 <ellipse class="army-march-shadow" cx="0" cy="${water?0:2}" rx="${width*.409}" ry="${height*.106}"/>
 <g class="figure-placeholder">${fallback}</g>
 <foreignObject ${rect} pointer-events="none"><div xmlns="http://www.w3.org/1999/xhtml" class="map-figure-frames"></div></foreignObject>
 </g>`;
}
