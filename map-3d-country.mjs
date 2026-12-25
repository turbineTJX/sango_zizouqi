import {LAND_POLYGON,LAKES,MOUNTAINS,RIVERS,nearestWaterPoint} from './national-geography.mjs';
import {ATLAS_PORT_WATERS} from './data/design/atlas-cities.mjs';
import {townLayout} from './town-layout.mjs';
import {townBasis} from './town-geometry.mjs';
import {landforms,protectSightLines} from './map-3d-landforms.mjs';
import {FIELD_SIDE,terrainField} from './map-3d-terrain.mjs';

// The four scalar channels describe the *constraints* on the mesh. No colour
// or elevation is read from the painted atlas. All distances are world units.
export const SIDE=1025;
const n=SIDE,sat=x=>Math.min(1,Math.max(0,x));
function stroke(points,radius,put){
 for(let i=1;i<points.length;i++){
  const [x0,y0]=points[i-1],[x1,y1]=points[i],dx=x1-x0,dy=y1-y0,len=dx*dx+dy*dy||1;
  const left=Math.max(0,Math.ceil(Math.min(x0,x1)-radius)),right=Math.min(n-1,Math.max(x0,x1)+radius);
  const top=Math.max(0,Math.ceil(Math.min(y0,y1)-radius)),end=Math.min(n-1,Math.max(y0,y1)+radius);
  for(let y=top;y<=end;y++)for(let x=left;x<=right;x++){
   const u=x-x0,v=y-y0,t=sat((u*dx+v*dy)/len);
   const d2=(u-t*dx)**2+(v-t*dy)**2;
   if(d2<radius*radius)put(y*n+x,Math.sqrt(d2));
  }
 }
}
function shoreline(points,water,inside){
 const ring=[...points,points[0]];
 for(let y=0;y<n;y++){
  const cuts=[];
  for(let i=1;i<ring.length;i++){
   const [ax,ay]=ring[i-1],[bx,by]=ring[i];
   if((ay>y)!==(by>y))cuts.push(ax+(y-ay)*(bx-ax)/(by-ay));
  }
  cuts.sort((a,b)=>a-b);
  for(let i=0;i<cuts.length;i+=2){
   const start=Math.max(0,Math.min(n,Math.ceil(cuts[i]))),end=Math.max(0,Math.min(n,Math.ceil(cuts[i+1])));
   water.fill(inside,y*n+start,y*n+end);
  }
 }
}
// Round survey corners with tangent arcs. The maximum offset at the
// midpoint is trim * |u + v| / 4. Keeping it below .38 widths keeps
// the original navigable centreline inside the water, even on a hairpin.
function riverCourse(points,width){
 const curve=[points[0]];
 for(let i=1;i<points.length-1;i++){
  const [x,y]=points[i],[ax,ay]=points[i-1],[bx,by]=points[i+1];
  const a=Math.hypot(ax-x,ay-y),b=Math.hypot(bx-x,by-y);
  if(!a||!b)continue;
  const ux=(ax-x)/a,uy=(ay-y)/a,vx=(bx-x)/b,vy=(by-y)/b;
  const turn=Math.hypot(ux+vx,uy+vy);
  if(turn<.035){curve.push(points[i]);continue;}
  // Leave one grid cell of clearance on small tributaries.
  const clearance=Math.max(0,.5*width-1);
  const trim=Math.min(.48*a,.48*b,4*Math.min(.38*width,clearance)/turn);
  const steps=Math.max(2,Math.ceil(Math.sqrt(turn*trim/.25)));
  for(let k=0;k<=steps;k++){
   const t=k/steps,l=trim*(1-t)**2,r=trim*t*t;
   curve.push([x+l*ux+r*vx,y+l*uy+r*vy]);
  }
 }
 curve.push(points.at(-1));
 return curve;
}
function waterDistances(places){
 const water=new Uint8Array(n*n).fill(1),d=new Float32Array(n*n).fill(16);
 shoreline(LAND_POLYGON,water,0);
 for(const l of LAKES)shoreline(l.points,water,1);
 for(const ring of [LAND_POLYGON,...LAKES.map(l=>l.points)]){
  stroke([...ring,ring[0]],16,(i,r)=>{if(r<d[i])d[i]=r;});
 }
 for(let i=0;i<d.length;i++)if(water[i])d[i]*=-1;
 const cut=(points,r)=>stroke(points,16+r,(i,v)=>{d[i]=Math.min(d[i],v-r);});
 for(const r of RIVERS)cut(riverCourse(r.points,r.width),r.width*.5);
 // Soften the inside bank where two adjoining channels meet. Only
 // erode projections into the stream, never pinch off a narrow channel.
 const bed=d.slice();
 for(let y=3;y<n-3;y++)for(let i=y*n+3;i<(y+1)*n-3;i++){
  if(Math.abs(bed[i])>4)continue;
  const r=3*n;
  const mean=(bed[i-3]+bed[i+3]+bed[i-r]+bed[i+r]+bed[i-2*n-2]+bed[i-2*n+2]+bed[i+2*n-2]+bed[i+2*n+2])*.125;
  d[i]=Math.min(bed[i],mean);
 }
 // Keep each harbour open to its assigned waterway even on an inside bend.
 for(const p of places){
  if(p.kind!=='port')continue;
  const {mapScale:s,flip}=townLayout(p),bank=nearestWaterPoint(p,ATLAS_PORT_WATERS[p.id]);
  const local=(u,v)=>[p.x+u*s*(flip?-1:1),p.y+v*s];
  const a=local(-218,-52),b=local(-145,85);
  cut([a,local(-192,12),b,local(-64,119)],87*s);
  cut([bank.y<p.y?a:b,[bank.x,bank.y]],Math.max(.86,73*s));
 }
 return d;
}

// The route picker already provides a sampled M/L path. Use those very same
// centre lines to open passes, and to build the actual sloping road ribbons.
// Long straight stretches between two survey points still need to
// conform to the river banks, bridge approaches and the valley floor.
function grade(points){
 const path=[points[0]];
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i],count=Math.ceil(Math.hypot(x-u,y-v)/1.15);
  for(let k=1;k<count;k++)path.push([x+(u-x)*k/count,y+(v-y)*k/count]);
  path.push(points[i]);
 }
 return path;
}
export function roadStrips(paths,distances,relief){
 const vertices=[],indices=[];
 for(const path of paths){
  const d=typeof path==='string'?path:path.d;
  const stops=d.slice(1).split('L').map(p=>p.trim().split(/[, ]+/).map(Number));
  if(stops.length<2||stops.some(p=>p.length!==2||!p.every(Number.isFinite)))continue;
  const hills=path.mountain&&relief;
  stroke(stops,hills?18:8,(i,v)=>{
   distances[i]=Math.min(distances[i],v);
   if(hills)relief[4*i+2]=Math.max(relief[4*i+2],Math.round(255*sat((18-v)/12)));
  });
  const points=typeof path==='string'?stops:grade(stops);
  let along=0;
  for(let i=0;i<points.length;i++){
   const a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)],[x,y]=points[i];
   const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,k=vertices.length/4;
   if(i)along+=Math.hypot(x-a[0],y-a[1]);
   for(const side of [-1,1])vertices.push(x-side*dy/len*1.14,y+side*dx/len*1.14,side,along);
   if(i)indices.push(k-2,k-1,k,k,k-1,k+1);
  }
 }
 return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}
export function landscapeLayout(places,paths){
 const bank=waterDistances(places),rise=new Float32Array(n*n);
 const route=new Float32Array(n*n).fill(8),pad=new Float32Array(n*n);
 const forms=landforms(n,places),roads=roadStrips(paths,route,forms);
 for(const m of MOUNTAINS){
  const r=m.width*2.85;
  stroke(m.points,r,(i,v)=>{rise[i]=Math.max(rise[i],(1-v/r)*Math.min(1,m.width/18));});
 }
 for(const p of places){
  const {mapScale:s}=townLayout(p),gate=p.kind==='gate';
  const w=s*(gate?157:300),h=w*.77;
  const reach=gate?12:w+12;
  const {a,b,c,d}=townBasis(-(p.angle||0));
  for(let y=Math.max(0,Math.floor(p.y-reach));y<Math.min(n,p.y+reach);y++){
   for(let x=Math.max(0,Math.floor(p.x-reach));x<Math.min(n,p.x+reach);x++){
    const i=y*n+x,dx=x-p.x,dy=y-p.y;
    if(gate){
     // Stop grading beneath the outer stones. The same foreshortened
     // basis as the wall keeps both ends embedded in the closing spurs.
     const u=Math.abs(a*dx+c*dy),v=Math.abs(b*dx+d*dy);
     pad[i]=Math.max(pad[i],sat(1-Math.max(u-w,v-h)/1.25));
    }else{
     const r=Math.sqrt((dx/w)**2+(dy/h)**2);
     pad[i]=Math.max(pad[i],sat(1-(r-.88)*w/(p.kind==='city'?5:8)));
     if(p.kind==='city'&&r<1.12)bank[i]=Math.max(bank[i],Math.min(2,(1.12-r)*w));
    }
   }
  }
 }
 protectSightLines(n,forms,route,bank,pad);
 const field=new Uint8Array(4*n*n);
 for(let i=0;i<n*n;i++){
  field[4*i]=Math.max(Math.round(255*rise[i]),forms[4*i]);
  field[4*i+1]=Math.round(128+bank[i]*7.9);
  field[4*i+2]=Math.round(route[i]*31.875);
  field[4*i+3]=Math.round(255*pad[i]);
 }
 const woods=groves(field,roads);
 return {forms,field,roads,woods,details:landscapeDetails(woods)};
}

// Positions along the public ridge lines, radius in world units and prominence.
// The Qin range has successive high and low saddles, the Taihang a long scarp,
// and the Three Gorges a tight group of narrower spurs.
const summits={
 '秦岭':[[.45,18,.37],[1.23,19,.7],[1.55,12,.55],[2.47,23,1],[2.83,14,.75],[3.29,18,.66],[4.12,13,.46]],
 '太行山':[[.17,11,.44],[.61,19,.7],[1.03,13,.58],[1.94,21,.96],[2.4,18,.64],[2.97,14,.73],[3.29,12,.5]],
 '泰山':[[.22,13,.38],[.85,18,.87],[1.29,11,.41]],
 '大巴山':[[.25,22,.57],[1.37,15,.55],[2.06,16,.7],[2.61,12,.46]],
 '巫山':[[.19,12,.79],[.6,9,.61],[1.22,10,.96],[1.67,8,.58]],
 '武陵山':[[.43,22,.83],[1.49,14,.48],[2.73,15,.52]],
 '雪山':[[.4,23,.88],[1.33,21,.67],[2.22,22,1],[3.35,19,.68],[4.4,24,.75]],
 '祁连山':[[.63,20,.75],[1.5,21,.94],[2.32,20,.72]],
 '武夷山':[[.67,16,.61],[1.75,18,.72],[2.32,12,.55]]
};
// Reuse the two channels that the picture registration does not sample.
// Never modify the shared fallback field, even when several maps coexist.
function landscapeDetails(woods){
 const data=terrainField().slice(),w=FIELD_SIDE;
 for(let i=0;i<data.length;i+=4)data[i]=data[i+3]=0;
 for(const {name,points} of MOUNTAINS)for(const [along,r,height] of summits[name]||[]){
  const k=Math.floor(along),t=along-k,[ax,ay]=points[k],[bx,by]=points[k+1];
  const x=ax+(bx-ax)*t,y=ay+(by-ay)*t;
  for(let v=Math.max(0,Math.floor((y-r)/2));v<w&&v*2<y+r;v++){
   for(let u=Math.max(0,Math.floor((x-r)/2));u<w&&u*2<x+r;u++){
    const i=(v*w+u)*4+3,d=Math.hypot(u*2-x,v*2-y)/r;
    data[i]=Math.max(data[i],255*height*Math.max(0,1-d**1.25));
   }
  }
 }
 // Bleed the shade of adjacent crowns into one wash. Actual trunks,
 // clearings and paths are retained at street scale.
 for(const trees of [woods.cedar,woods.elm])for(let i=0;i<trees.length;i+=4){
  const x=trees[i]*.5,y=trees[i+1]*.5,r=.95+trees[i+2]*18;
  for(let v=Math.max(0,Math.ceil(y-r));v<w&&v<=y+r;v++){
   for(let u=Math.max(0,Math.ceil(x-r));u<w&&u<=x+r;u++){
    const j=4*(v*w+u),f=Math.max(0,1-((u-x)**2+(v-y)**2)/(r*r));
    data[j]+=(255-data[j])*.63*f*f;
   }
  }
 }
 return data;
}

// Cluster the existing model library's cedars and elms. Jitter is a private
// integer sequence, never the campaign generator. Breaks follow water, saddles,
// city walls and the road network, independent of fog or camera position.
function groves(field,roads){
 let state=152701;
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const trees={elm:[],cedar:[],crag:[]};
 for(let k=0;k<9300;k++){
  const x=1+random()*1022,y=1+random()*1022,i=(Math.round(y)*n+Math.round(x))*4;
  const hills=field[i]/255,coast=field[i+1]-128;
  const bank=coast<56&&coast>0,foothill=sat(1-Math.abs(hills-.47)*2);
  if(coast<-15||random()>.135+.66*foothill+(bank?.42:0))continue;
  // A stand follows the tangent of its valley or shoreline. Vary the
  // undergrowth, height and foliage together, with gaps on the outer edge.
  const channel=bank?1:0;
  const dx=field[i+4+channel]-field[i-4+channel],dy=field[i+4*n+channel]-field[i-4*n+channel];
  const angle=(dx||dy?Math.atan2(dx,-dy):random()*Math.PI)+.55*(random()-.5);
  const a=Math.cos(angle),b=Math.sin(angle),size=random();
  const count=4+Math.floor(size*size*31+9*foothill),span=3+size*8,colour=random();
  for(let j=0;j<count;j++){
   const along=span*(random()+random()-1),cross=(1.8+span*.38)*(random()+random()-1);
   const u=x+along*a-cross*b,v=y+along*b+cross*a;
   if(u<1||v<1||u>1023||v>1023)continue;
   const q=(Math.round(v)*n+Math.round(u))*4;
   if(field[q+1]<143||field[q+2]<59||field[q+3]>90||field[q]>218)continue;
   if(field[q]>97&&random()<.062){
    trees.crag.push(u,v,.021+random()*.03,random());continue;
   }
   const cedar=random()<.16+field[q]/233;
   const height=.03+random()*.029+.022*(1-Math.abs(along)/span)*size;
   const tone=.68*colour+.32*random();
   trees[cedar?'cedar':'elm'].push(u,v,height,tone);
  }
 }
 // Stagger short shelter belts on ONE side of a lowland track. Leave
 // crossings, walls, high ground and long stretches of open field clear.
 const strip=roads.vertices;
 let next=0,sign=1,remaining=0;
 for(let i=0;i<strip.length;i+=8){
  const along=strip[i+3];
  if(!along){remaining=0;next=6+random()*12;}
  if(along<next)continue;
  if(!remaining){remaining=Math.floor(2+random()*6);sign=random()<.5?1:-1;}
  const dist=sign*(1.1+random()*.43);
  const x=strip[i]+(strip[i+4]-strip[i])*(.5+dist);
  const y=strip[i+1]+(strip[i+5]-strip[i+1])*(.5+dist);
  const k=4*(Math.round(y)*n+Math.round(x));
  if(x>190&&x<1023&&y>1&&y<1023&&field[k]<54&&field[k+1]>151&&field[k+2]>64&&field[k+3]<25){
   trees.elm.push(x,y,.027+.023*random(),.2+.6*random());
  }
  next=along+(--remaining?1.1+random()*1.6:12+random()*24);
 }
 return Object.fromEntries(Object.entries(trees).map(([id,t])=>[id,new Float32Array(t)]));
}
