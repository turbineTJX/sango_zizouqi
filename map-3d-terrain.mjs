import {MOUNTAINS,RIVERS,isLandPoint,isLakePoint} from './national-geography.mjs';
import {CITY_DESIGNS} from './data/design/cities.mjs';

// Sample public topography once per page. The field has a shared vertex on
// each tile edge, including the last column and row at coordinate 1024.
export const FIELD_SIDE=513;
let cached;
export function reliefField(){
 if(cached)return cached;
 const n=FIELD_SIDE,heights=new Float32Array(n*n);
 function stroke(points,radius,apply){
  for(let i=1;i<points.length;i++){
   const [ax,ay]=points[i-1],[bx,by]=points[i],dx=bx-ax,dy=by-ay,len=dx*dx+dy*dy||1;
   const l=Math.max(0,Math.floor((Math.min(ax,bx)-radius)/2)),r=Math.min(n-1,(Math.max(ax,bx)+radius)/2);
   const top=Math.max(0,Math.floor((Math.min(ay,by)-radius)/2)),bottom=Math.min(n-1,(Math.max(ay,by)+radius)/2);
   for(let y=top;y<=bottom;y++)for(let x=l;x<=r;x++){
    const u=2*x-ax,v=2*y-ay,t=Math.max(0,Math.min(1,(u*dx+v*dy)/len));
    const d=Math.sqrt((u-t*dx)**2+(v-t*dy)**2)/radius;
    if(d<1)apply(y*n+x,d);
   }
  }
 }
 for(const m of MOUNTAINS)stroke(m.points,m.width*2,(p,d)=>{heights[p]=Math.max(heights[p],(1-d)**1.6*Math.min(1,m.width/17));});
 for(const river of RIVERS)stroke(river.points,river.width*.5+6,(p,d)=>{heights[p]*=Math.max(0,2*d-1);});
 for(const {x,y,kind}of CITY_DESIGNS)stroke([[x,y],[x,y]],kind==='gate'?5:11,(p,d)=>{heights[p]*=d*d;});
 const data=new Uint8Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x;
  if(!heights[i]||!isLandPoint(2*x,2*y)||isLakePoint({x:2*x,y:2*y}))continue;
  const ridges=.8+.12*Math.sin(x*.71+y*.83)+.08*Math.cos(x*1.45-y*.65);
  data[i]=Math.round(255*heights[i]*ridges);
 }
 cached=data;return data;
}
export function gridMesh(n){
 const vertices=new Float32Array((n+1)**2*2),indices=new Uint32Array(6*n*n);
 let p=0,i=0;
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
  vertices[p++]=x/n;vertices[p++]=y/n;
  if(x<n&&y<n){
   const a=y*(n+1)+x,b=a+n+1;
   indices.set([a,b,a+1,b,b+1,a+1],i);i+=6;
  }
 }
 return {vertices,indices};
}
