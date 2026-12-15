import {MOUNTAINS,RIVERS,isLandPoint,isLakePoint} from './national-geography.mjs';
import {CITY_DESIGNS} from './data/design/cities.mjs';
import {atlasPoint} from './data/design/ancient-atlas.mjs';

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
// Georeference the original four seasonal plates. The coordinates below describe
// the ink on those plates only. The target banks always come from live geography.
const plateRivers=[
 ['hanshui',0,[[593,675],[653,704],[716,717],[766,733],[804,754],[848,765],[886,793],[921,811]]],
 ['weishui',0,[[590,627],[643,634],[699,650],[749,649],[792,628],[815,589],[833,556]]],
 ['fenshui',1,[[855,322],[858,355],[863,406],[865,453],[843,493],[839,526]]],
];
function intersect(points,axis,value){
 const i=points.findIndex(p=>p[axis]>=value);
 if(i<=0)return points[i===0?0:points.length-1][1-axis];
 const a=points[i-1],b=points[i],t=(value-a[axis])/(b[axis]-a[axis]);
 return a[1-axis]+t*(b[1-axis]-a[1-axis]);
}

// Pack height and the inverse map offset (quarter world units) into one
// world-aligned grid. Sampling in world coordinates keeps tile seams fixed.
let registeredField;
export function terrainField(){
 if(registeredField)return registeredField;
 const n=FIELD_SIDE,data=new Uint8Array(3*n*n).fill(128);
 reliefField().forEach((h,i)=>{data[3*i]=h;});
 // Interpolate between the Wei and Han together. Independent offsets can
 // compress both sides of the same ridge into a single strip of texels.
 for(const axis of [0,1]){
  const offsets=new Float32Array(n*n);
  const lines=plateRivers.filter(r=>r[1]===axis).map(([id,,trace])=>({
   ink:trace.map(atlasPoint),course:RIVERS.find(r=>r.id===id).points
  }));
  for(let i=0;i<n;i++){
   const controls=[];
   for(const {ink,course} of lines){
    const start=ink[0][axis],end=ink.at(-1)[axis];
    const outside=Math.max(0,start-2*i,2*i-end);
    if(outside>=18)continue;
    const along=Math.max(start,Math.min(end,2*i));
    const centre=intersect(course,axis,along);
    const offset=(intersect(ink,axis,along)-centre)*(1-outside/18);
    controls.push([centre,offset]);
   }
   if(!controls.length)continue;
   controls.sort((a,b)=>a[0]-b[0]);
   controls.unshift([controls[0][0]-60,0]);
   controls.push([controls.at(-1)[0]+60,0]);
   for(let j=Math.ceil(controls[0][0]/2);j<=controls.at(-1)[0]/2;j++){
    offsets[j*n+i]=intersect(controls,0,2*j);
   }
  }
  // Feather turns in the registration grid, like the rounded atlas paths.
  for(let j=0;j<n;j++)for(let i=3;i<n-3;i++){
   const k=j*n+i;
   const delta=(4*offsets[k]+3*(offsets[k-1]+offsets[k+1])+2*(offsets[k-2]+offsets[k+2])+offsets[k-3]+offsets[k+3])/16;
   const index=axis===0?j*n+i:i*n+j;
   data[index*3+2-axis]=128+Math.round(4*delta);
  }
 }
 return registeredField=data;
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
