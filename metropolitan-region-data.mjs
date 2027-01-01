import {cityRegion} from './strategic-territory.mjs';
import {metropolitanCenter} from './metropolitan-areas.mjs';

const cache=new Map(),lastGeometry=new WeakMap();
// The topology uses array identity. Also check site coordinates so edits
// in place cannot reuse a polygon from the previous map.
function unchanged(s,last){
 if(!last||last.roads!==s.roads||last.segments!==s.roadSegments||last.cities!==s.cities||last.junctions!==s.junctions)return false;
 let i=0;
 for(const list of [s.cities,s.junctions||[]])for(const n of list){
  const p=last.nodes[i++];
  if(!p||p.id!==n.id||p.x!==n.x||p.y!==n.y||p.kind!==n.kind||p.name!==n.name)return false;
 }
 return i===last.nodes.length;
}
// Public geography shared by map borders and faction sight. Ownership is read
// separately, so a capture changes sight without rebuilding or saving geometry.
export function metropolitanRegions(s){
 const last=lastGeometry.get(s);if(unchanged(s,last))return last.regions;
 const sites=[...s.cities,...(s.junctions||[]).filter(n=>n.kind==='junction')];
 const key=sites.map(n=>`${n.id}:${n.kind}:${n.name}:${n.x}:${n.y}:${metropolitanCenter(s,n).id}`).join('|');
 if(!cache.has(key)){
  const regions=sites.map(n=>{
   const polygon=cityRegion(n,sites),centerId=metropolitanCenter(s,n).id;
   return {id:n.id,name:n.name,kind:n.kind,centerId,ownerId:n.kind==='junction'?centerId:n.id,polygon,
    bounds:[Math.min(...polygon.map(p=>p[0])),Math.min(...polygon.map(p=>p[1])),Math.max(...polygon.map(p=>p[0])),Math.max(...polygon.map(p=>p[1]))],
    points:polygon.map(p=>p.map(v=>v.toFixed(2)).join(',')).join(' ')};
  });
  if(cache.size>=4)cache.delete(cache.keys().next().value);cache.set(key,regions);
 }
 const regions=cache.get(key);
 lastGeometry.set(s,{roads:s.roads,segments:s.roadSegments,cities:s.cities,junctions:s.junctions,
  nodes:[...s.cities,...(s.junctions||[])].map(({id,x,y,kind,name})=>({id,x,y,kind,name})),regions});
 return regions;
}
export function regionContains(region,p){
 const [left,top,right,bottom]=region.bounds,epsilon=1e-7;
 if(p.x<left-epsilon||p.x>right+epsilon||p.y<top-epsilon||p.y>bottom+epsilon||region.polygon.length<3)return false;
 let sign=0;
 for(let i=0;i<region.polygon.length;i++){
  const a=region.polygon[i],b=region.polygon[(i+1)%region.polygon.length],cross=(b[0]-a[0])*(p.y-a[1])-(b[1]-a[1])*(p.x-a[0]);
  if(Math.abs(cross)<=epsilon)continue;
  const next=Math.sign(cross);if(sign&&next!==sign)return false;sign=next;
 }
 return true;
}
