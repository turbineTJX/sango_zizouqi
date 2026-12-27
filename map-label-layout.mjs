import {isLandPoint} from './national-geography.mjs';

const overlaps=(a,b,pad)=>a.x<b.x+b.w+pad&&a.x+a.w+pad>b.x&&a.y<b.y+b.h+pad&&a.y+a.h+pad>b.y;

// Camp flags share their road nodes with settlements. Battle cards normally
// sit just below the swords, which also puts them over the name of a city
// under siege. Search in screen-space order, keeping the map anchor fixed.
const campOffsets=[40,52,64,76,88,100].flatMap(radius=>Array.from({length:24},(_,i)=>{
 const angle=(i-9)*Math.PI/12;
 return [Math.round(radius*Math.cos(angle)),Math.round(radius*Math.sin(angle)),radius];
}));
const battleOffsets=[29,-42,56,68,-68,72,78,84,-94].flatMap(dy=>[0,-32,32,-64,64].map(dx=>[dx,dy,Math.abs(dx)+Math.abs(dy)])).sort((a,b)=>a[2]-b[2]);
export function mapMarkerPosition(marker,scale,view,{labels,footprints}){
 const {width,height}=marker,w=width*scale,h=height*scale,pad=3*scale;
 let fallback,best=Infinity;
 const coverage=(r,boxes)=>{
  let area=0;
  for(const p of boxes){
   if(!overlaps(r,p,pad))continue;
   area+=(Math.min(r.x+w,p.x+p.w+pad)-Math.max(r.x,p.x-pad))*(Math.min(r.y+h,p.y+p.h+pad)-Math.max(r.y,p.y-pad));
  }
  return area;
 };
 for(const [dx,dy,distance] of marker.battle?battleOffsets:campOffsets){
  const cost=distance*scale*scale*5;
  if(cost>=best)break;
  const r={x:marker.x+dx*scale-w/2,y:marker.y+dy*scale-h/2,w,h,dx,dy};
  fallback??=r;
  if(r.x<view.x+pad||r.y<view.y+pad||r.x+w>view.x+view.width-pad||r.y+h>view.y+view.height-pad)continue;
  // If the viewport is packed, prefer grazing a building to covering text.
  const score=coverage(r,labels)*8+coverage(r,footprints)+cost;
  if(score<best){best=score;fallback=r;}
 }
 // Crowded maps retain the marker even if no gap fits its whole badge.
 return fallback;
}
// Fixed screen-size labels stay near their real city. Check the entire label,
// including its edges, rather than just an anchor that may sit on a coastline.
export function metropolisLabelPosition(point,scale,view,{footprints=[],labels=[],width=64}={}){
 if(point.x<view.x||point.y<view.y||point.x>view.x+view.width||point.y>view.y+view.height)return null;
 const w=width*scale,h=24*scale,pad=2*scale;
 const onMap=r=>r.x>=Math.max(0,view.x)+pad&&r.y>=Math.max(0,view.y)+pad&&r.x+r.w<=Math.min(1024,view.x+view.width)-pad&&r.y+r.h<=Math.min(1024,view.y+view.height)-pad;
 const onLand=r=>[0,.25,.5,.75,1].every(t=>isLandPoint(r.x+r.w*t,r.y)&&isLandPoint(r.x+r.w*t,r.y+r.h))&&[.25,.5,.75].every(t=>isLandPoint(r.x,r.y+r.h*t)&&isLandPoint(r.x+r.w,r.y+r.h*t));
 const positions=[];
 // Try a short horizontal leader before displacing a coastal label two rows.
 for(const dx of [-64,64])positions.push({x:point.x-w/2+dx*scale,y:point.y-h/2,w,h,dx,dy:-12});
 // Search nearby rows first; an inland side is preferred automatically by
 // the coast test. Never move the physical city to make room for its name.
 for(const dy of [-40,18,-68,46,-96,74])for(const dx of [0,-32,32,-64,64,-96,96]){
  const r={x:point.x-w/2+dx*scale,y:point.y+dy*scale,w,h};
  positions.push({...r,dx,dy});
 }
 return positions.sort((a,b)=>Math.hypot(a.dx,a.dy+12)-Math.hypot(b.dx,b.dy+12)).find(r=>onMap(r)&&onLand(r)&&!footprints.some(p=>overlaps(r,p,pad))&&!labels.some(p=>overlaps(r,p,pad)))||null;
}
