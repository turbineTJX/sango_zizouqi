import {TOWN_FRAME} from './town-art.mjs';
import {townBuildingWidth,townBuildingBaseline,TOWN_ASPECT,townPoint,townBasis} from './town-geometry.mjs';
import {roadCurve,curvedRoadPoint} from './road-geometry.mjs';
import {settingFrame,foundationFrame,hasSetting,settingKey} from './town-setting.mjs';

// Sample the marching curve at the settlement edge. Distant city centres
// can be on the other side of a bend. A pass has one through axis, so use
// the two most opposed approaches rather than averaging a fork into it.
export function townBearing(place,layout,neighbors){
 const gate=layout.kind==='gate';
 if(!gate&&!['large','small'].includes(layout.kind))return 0;
 const angles=[];
 for(const other of neighbors){
  const curve=roadCurve(place,other);
  if(!curve?.length)continue;
  const p=curvedRoadPoint(place,other,Math.min(.5,layout.mapScale*210/curve.length));
  if(Math.hypot(p.x-place.x,p.y-place.y)<1e-6)continue;
  angles.push(Math.atan2(place.x-p.x,p.y-place.y));
 }
 if(!angles.length)return 0;
 angles.sort((a,b)=>a-b);
 let axis=angles[0];
 if(gate){
  let best=1;
  for(const a of angles)for(const b of angles){
   const dot=Math.cos(a-b);
   if(dot<best){
    best=dot;
    axis=Math.atan2(Math.sin(a)-Math.sin(b),Math.cos(a)-Math.cos(b));
   }
  }
  if(Math.cos(axis)<0)axis+=Math.PI;
 }else{
  // Keep the main city entrance on the near side. Do not turn a city
  // sideways to meet a route that should approach a flank or the rear.
  for(const a of angles)if(Math.abs(a)<Math.abs(axis))axis=a;
  if(Math.abs(axis)>Math.PI/3)return 0;
 }
 return Math.atan2(Math.sin(axis)*TOWN_ASPECT,Math.cos(axis));
}

// Reposition only the bases of SVG overlays. Derive a district's offset
// once for its hit target, name, lamps and officers, preserving their heights.
export function alignTownOverlay(node,layout){
 const basis=townBasis(layout.angle),undo=[];
 function move(el,x,y,matrix){
  const p=townPoint(matrix,x,y),original=el.getAttribute('transform');
  el.setAttribute('transform','translate('+(p.x-x)+' '+(p.y-y)+') '+original);
  undo.push(()=>el.setAttribute('transform',original));
 }
 for(const el of node.querySelectorAll('[data-model-building],[data-city-building],[data-building-label],[data-site-anchor]')){
  const d=el.dataset,site=layout.sites[d.modelBuilding||d.cityBuilding||d.buildingLabel||d.siteAnchor];
  if(site)move(el,site.x,site.y,basis);
 }
 // The street layer has its own mirror. Conjugate the bearing by that
 // mirror so both ends of a walk remain on the same road as the mesh.
 const streets=layout.flip?townBasis(-layout.angle):basis;
 for(const el of node.querySelectorAll('.town-life > g:first-child > g[transform]')){
  const t=el.transform.baseVal.getItem(0).matrix;
  move(el,t.e,t.f,streets);
  const walker=el.firstElementChild;
  for(const [x,y] of [['--dx','--dy'],['--walk-x','--walk-y']]){
   const style=walker.style,u=style.getPropertyValue(x),v=style.getPropertyValue(y);
   if(!u||!v)continue;
   const p=townPoint(streets,parseFloat(u),parseFloat(v));
   style.setProperty(x,p.x+'px');style.setProperty(y,p.y+'px');
   undo.push(()=>{style.setProperty(x,u);style.setProperty(y,v);});
  }
 }
 return ()=>{for(const restore of undo)restore();};
}
// Geometry stays in world/model units. Replacing art cannot move hit areas.
export function mapCityDrawCommands(model,season='summer'){
 const {layout}=model,flip=layout.flip?-1:1,commands=[];
 const image=(id,x,y,width,height,alpha=1,mirror=false)=>commands.push({id,x,y,width,height,alpha,flip:mirror?flip:1});
 const extent=model.kind==='junction'?1.48:1.96;
 const groundW=TOWN_FRAME.width*extent,groundH=TOWN_FRAME.height*extent;
 const kind=model.kind==='junction'?'prefecture':layout.kind;
 const ground=hasSetting(kind)?settingFrame(kind):{x:-groundW/2,y:-groundH*.53,width:groundW,height:groundH};
 const frame=foundationFrame(kind);
 image('ground/'+season+'/'+(hasSetting(kind)?settingKey(layout):layout.region),ground.x,ground.y,ground.width,ground.height,hasSetting(kind)?1:.96,true);
 image('foundation/'+kind+(model.gateCondition<.7&&kind!=='prefecture'?'/damaged':''),frame.x,frame.y,frame.width,frame.height,1,true);
 for(const d of [...(model.districts||[])].sort((a,b)=>layout.sites[a.key].y-layout.sites[b.key].y)){
  const site=layout.sites[d.key];if(!site)continue;const width=townBuildingWidth(site,d.level);
  const building=(dx,dy,w,damage=false)=>{image('building/'+d.key+(damage?'/damaged':''),site.x+dx-w/2,site.y+dy-w*townBuildingBaseline(d.key),w,w);};
  if(d.level>=3)building(-width*.32,-width*.13,width*.53);
  if(d.level>=5)building(width*.29,-width*.15,width*.45);
  if(d.level)building(0,0,width,d.condition<.7);
  if(d.project){const w=width*.85;image('construction',site.x-w*.45,site.y-w*.76,w*.9,w*.9,d.project.paused?.7:1);}
 }
 return commands;
}
