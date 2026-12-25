import {townBuildingWidth,TOWN_ASPECT,townBasis} from './town-geometry.mjs';

// Model space uses the same foreshortened ground coordinates as townLayout.
// Height is independent of both ground axes. +Y points towards the viewer.
const aspect=TOWN_ASPECT,rad=Math.PI/180;
const groups=new Set(['@','*','+','!']);
const shapes=new Set(['box','roof','pin','rock','tree','wall','arch','sail','hull','yard']);
export function validateMapModels(data){
 const check=ok=>{if(!ok)throw Error('Invalid strategic 3D model library');};
 check(data?.version===1&&data.materials&&data.parts&&Object.keys(data.parts).length<=160);
 for(const [name,[rgb,type]] of Object.entries(data.materials)){
  check(/^[a-zA-Z]+$/.test(name)&&/^[0-9a-f]{6}$/i.test(rgb)&&Number.isInteger(type)&&type>=0&&type<=9);
 }
 const sizes=new Map(),stack=new Set();
 function verify(key){
  if(sizes.has(key))return sizes.get(key);
  const items=data.parts[key];
  check(Object.hasOwn(data.parts,key)&&Array.isArray(items)&&items.length&&items.length<=128&&!stack.has(key)&&stack.size<12);
  stack.add(key);let count=0;
  for(const row of items){
   check(Array.isArray(row)&&row.length>=6&&row.length<=11&&row.slice(2).every(n=>Number.isFinite(n)&&Math.abs(n)<=1000));
   const [op,ref,,,,scale,,repeat]=row;
   if(groups.has(op)){
    check(scale>0&&scale<=8);
    if(op==='*')check(row.length>=10&&Number.isInteger(repeat)&&repeat>=1&&repeat<=48);
    count+=verify(ref)*(op==='*'?repeat:1);
   }else{
    check(shapes.has(op)&&Object.hasOwn(data.materials,ref)&&row.length>=8&&row[7]>0);
    if(op==='wall')check(row[8]>0&&Math.hypot(row[5]-row[2],row[6]-row[3])>0);
    else check(row[5]>0&&row[6]>0);
    count++;
   }
   check(count<=2200);
  }
  stack.delete(key);sizes.set(key,count);return count;
 }
 for(const key of [...Object.keys(data.parts),'large','small','gate','port','prefecture','works','annex','rubble','hall','commerce','farm','granary','workshop','barracks','clinic','drill','walls','arrowTower','musicStage','aidCamp'])verify(key);
 for(const key of ['stone','cap','beam','trim','gold','tile','char','pine'])check(Object.hasOwn(data.materials,key));
 return data;
}
const transform=(base,x,y,z,size=1,angle=0)=>{
 const a=angle*rad,c=size*Math.cos(a),s=size*Math.sin(a);
 return (u,v,h)=>base(x+c*u-s*v/aspect,y+s*u*aspect+c*v,z+size*h);
};
const tint=(color,k)=>[color[0]*k,color[1]*k,color[2]*k,color[3]];
const hash=n=>{const t=Math.sin(n*78.233+12.9898)*43758.5453;return t-Math.floor(t);};
const pigments=new WeakMap();
function palette(library){
 if(!pigments.has(library))pigments.set(library,Object.fromEntries(Object.entries(library.materials).map(([name,[rgb,m]])=>[name,[0,2,4].map(k=>parseInt(rgb.slice(k,k+2),16)/255).concat(m)])));
 return pigments.get(library);
}

// Dress only the permanent rear ward, gate and corner towers of the
// large-city kit. Construction sites and their hit areas share the unmodified
// town coordinates. These profiles follow the location, never its owner.
const silhouettes=new Map([
 ['luoyang', {hall:1.45,wings:1.27,gate:1.07,corners:.92,upper:'galleryHall',eaves:'gold'}],
 ['town-18', {hall:1.12,wings:1.68,gate:1.19,corners:1.36,upper:'upper',eaves:'ridge'}],
 ['xuchang', {hall:1.26,wings:1.05,gate:1.13,corners:1.17,upper:'upper',eaves:'trim'}],
 ['ye',      {hall:1.55,wings:1.3, gate:.96,corners:1.28,eaves:'trim'}],
 ['town-23', {hall:1.17,wings:1.32,gate:.91,corners:1.04,upper:'lofted',eaves:'ridge'}],
 ['town-30', {hall:1.23,wings:1.21,gate:1.02,corners:1.45,eaves:'ridge'}],
 ['town-31', {hall:1.09,wings:1.43,gate:1.05,corners:1.09,eaves:'trim'}],
 ['town-40', {hall:1.22,wings:1.13,gate:.96,corners:1.11,upper:'storey',eaves:'trim'}]
]);
const roofline=(base,scale)=>(u,v,h)=>base(u,v,h*scale);

// Flatten a bounded hierarchy once per LOD and saved appearance. Faces use
// independent normals to retain cut stone edges and the folds of a tiled roof.
export function settlementMesh(library,model,lod=2,season='summer'){
 const colors=palette(library),{layout}=model,flip=layout.flip?-1:1;
 const {a,b,c,d}=townBasis(layout.angle||0);
 const root=(x,y,z)=>[a*x+c*y,b*x+d*y,z],foundation=(x,y,z)=>root(x*flip,y,z);
 const vertices=[],indices=[],ground=[],parts=library.parts;
 const kind=model.kind==='junction'?'prefecture':layout.kind;
 const style=kind==='large'?silhouettes.get(model.id):null;
 // The existing pass kit has a straight threshold but a stepped outer
 // curtain. Keep its foot buried, raising the walk and turrets together
 // as they run out to the two buttresses. Districts use the original root.
 const rampart=(x,y,z)=>{
  const climb=Math.max(0,Math.abs(x)-58)*.24;
  return foundation(x,y,z*1.18+climb*Math.min(1,Math.max(0,z/23)));
 };
 let fortress=kind==='gate',weather=1,mirrored=flip,serial=0,additionalRoof=false;
 function face(color,a,b,c,d){
  let x=b[0]-a[0],y=(b[1]-a[1])/aspect,z=b[2]-a[2];
  const u=c[0]-a[0],v=(c[1]-a[1])/aspect,w=c[2]-a[2];
  let nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
  const len=Math.hypot(nx,ny,nz);
  if(len<1e-6)return;
  const inv=mirrored/len;nx*=inv;ny*=inv;nz*=inv;
  const incidence=Math.max(0,-.53*nx+.32*ny+.78*nz);
  // Keep angular planes for the masonry. A crown reads as a single mass
  // with small dabs of foliage in the fragment shader.
  const light=color[3]===10?.86+.16*incidence+.04*nz:.69+.36*incidence+.085*nz;
  const k=weather*light,offset=vertices.length/7;
  if(offset>600000)throw Error('Strategic mesh exceeds vertex budget');
  // A negative material marks the centre of a ground wash. Interpolating
  // the edge weight costs no extra channel in the streamed vertex buffer.
  for(const p of d?[a,b,c,d]:[a,b,c])vertices.push(...p,color[0]*k,color[1]*k,color[2]*k,p===a&&color[3]>=11?-color[3]:color[3]);
  const target=color[3]>=11?ground:indices;
  target.push(offset,offset+1,offset+2);
  if(d)target.push(offset,offset+2,offset+3);
 }
 function skirt(color,a,b){
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length;
   face(color,a[i],a[j],b[j],b[i]);
  }
 }
 function cap(color,points){
  for(let i=2;i<points.length;i++)face(color,points[0],points[i-1],points[i]);
 }
 function wash(color,material,center,ring){
  const paint=[...color.slice(0,3),material];
  for(let i=0;i<ring.length;i++)face(paint,center,ring[i],ring[(i+1)%ring.length]);
 }
 function rect(t,w,d,h){
  return [t(-w/2,-d/2,h),t(w/2,-d/2,h),t(w/2,d/2,h),t(-w/2,d/2,h)];
 }
 function block(t,color,w,d,h,ratio=1){
  const top=rect(t,w*ratio,d*ratio,h);
  skirt(color,rect(t,w,d,0),top);face(color,...top);
 }
 function roof(t,color,w,d,h,r=.52,ridge){
  const n=lod===2?6:lod?2:1,lip=h*.12;
  // Raised corners, concave pitch and a narrower, capped ridge.
  const outline=(f,z)=>{
   const rim=[],a=w*(1-f*(1-r))/2,b=d*(1-f*.955)/2;
   for(let side=0;side<4;side++)for(let i=0;i<n;i++){
    const v=i/n*2-1,x=[v,1,-v,-1][side],y=[-1,v,1,-v][side];
    rim.push(t(a*x,b*y,z+h*(.055+.23*(1-f))*Math.pow(x*y,4)));
   }
   return rim;
  };
  let prev=outline(0,0);
  if(lod)skirt(colors.beam,outline(0,-lip),prev);
  for(const f of lod===2?[.33,.68,1]:[1]){
   const ring=outline(f,h*f*(.44+.56*f));
   skirt(color,prev,ring);prev=ring;
  }
  if(lod||ridge)block(transform(t,0,0,h*.97),ridge||colors.cap,w*r+2,d*(ridge?.12:.084),h*.12);
  if(lod){
   for(const dir of [-1,1])block(transform(t,dir*w*r/2,0,h),colors.trim,w*.046,d*.09,h*.23,.63);
  }
 }
 function round(t,color,w,d,h,ratio,type,seed){
  const jagged=type==='rock'||type==='tree',n=lod===2?(jagged?11:10):lod?6:4;
  const layers=!lod&&jagged?[[0,.82],[.36,1],[1,.24]]:jagged?type==='tree'?[[0,.5],[.22,1],[.64,.81],[1,.17]]:[[0,1],[.32,.93],[.73,.67],[.95,.39],[1,.19]]:[[0,1],[1,ratio]];
  let prev;
  for(const [z,s]of layers){
   const ring=[];
   for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,j=jagged?(.7+hash(seed+31*i+z)*.51):1;
    ring.push(t(w*(Math.cos(a)*s*j*.5+(jagged?.09*z:0)),d*Math.sin(a)*s*j*.5,z*h*(jagged?.89+.19*hash(i+seed):1)));
   }
   if(prev)skirt(jagged?tint(color,.77+.26*z):color,prev,ring);
   prev=ring;
  }
  cap(color,prev);
 }
 function wall(base,c,x,y,z,x2,y2,h,d){
  const dx=x2-x,dy=(y2-y)/aspect,w=Math.hypot(dx,dy);
  const t=transform(base,(x+x2)/2,(y+y2)/2,z,1,Math.atan2(dy,dx)/rad);
  block(t,c,w,d,h,.98);
  if(!lod)return;
  block(transform(t,0,0,h-.6),colors.cap,w,d+1,1.6);
  const count=Math.min(42,Math.max(2,Math.round(w/8)));
  for(let i=0;i<count;i++){
   const at=transform(t,((i+.5)/count-.5)*w,d*.39,h+1);
   block(at,c,w/count*.62,Math.min(3.6,d*.39),3.8);
   if(lod===2)block(transform(at,0,0,3.8),colors.cap,w/count*.68,Math.min(4,d*.44),.9);
  }
 }
 function arch(t,c,w,d,h){
  let last;
  const n=lod===2?16:lod?6:4;
  for(let i=0;i<=n;i++){
   const a=i/n*Math.PI,x=-w*Math.cos(a)*.5,z=h*(.53+.4*Math.sin(a));
   const edge=[t(x,d/2,z),t(x,d/2,h),t(x,-d/2,z),t(x,-d/2,h)];
   if(last){
    face(c,edge[0],last[0],last[1],edge[1]);face(c,last[2],edge[2],edge[3],last[3]);
    face(colors.char,last[0],edge[0],edge[2],last[2]);face(c,edge[1],last[1],last[3],edge[3]);
   }
   last=edge;
  }
 }
 function emit(key,base){
  for(const [op,name,x,y,z,w,d=0,h,a,b,step=0]of parts[key]){
   if(groups.has(op)){
    if((op==='+'&&!lod)||(op==='!'&&lod<2))continue;
    if(key==='gate'&&op==='@'){
     if(name==='passFoot'||name==='passCrown'){
      const tower=(u,v,h)=>foundation(u*1.19,v*1.14,h*1.28);
      emit(name,transform(tower,x,y,z,w,d));
      continue;
     }
     if(name==='bastion'||name==='spire'){
      emit(name,transform(rampart,x,y,z,w,d));
      continue;
     }
    }
    if(style&&op==='@'&&key==='ridgeWard'){
     const rear=transform(base,x,y,z,w,d);
     if(name==='terrace'){
      emit(name,roofline(rear,style.hall));
      // Seat the additional eaves in the existing roof, well behind
      // the service buildings. Smaller model libraries may omit them.
      if(!additionalRoof&&style.upper&&parts[style.upper]){
       additionalRoof=true;
       emit(style.upper,transform(rear,0,-2,31*style.hall,.9));
      }
      continue;
     }
     if(name==='storey'||name==='long'){emit(name,roofline(rear,style.wings));continue;}
    }
    if(style&&op==='@'&&key==='large'&&['grandGate','bastion','spire'].includes(name)){
     emit(name,roofline(transform(base,x,y,z,w,d),name==='grandGate'?style.gate:style.corners));
     continue;
    }
    for(let i=0;i<(op==='*'?h:1);i++)emit(name,transform(base,x+(a||0)*i,y+(b||0)*i,z+step*i,w,d));
    continue;
   }
   const t=transform(base,x,y,z),seed=++serial,c=colors[name];
   // Subpixel balusters, rafters and railing pins are invisible at this
   // distance. Keep the walls and roofs that define the town silhouette.
   if(!lod&&op==='box'&&Math.max(w,d,h)<12)continue;
   switch(op){
    case 'box':
     if(c[3]===0&&h<=.2)wash(c,12,t(0,0,h),rect(t,w,d,h));
     else block(t,c,w,d,h,a);
     break;
    case 'yard':{
     const ring=[];
     for(const [u,v] of [[-.34,-.5],[.34,-.5],[.5,-.3],[.5,.3],[.34,.5],[-.34,.5],[-.5,.3],[-.5,-.3]])ring.push(t(w*u,d*v,h));
     wash(c,11,t(0,0,h),ring);break;
    }
    case 'roof':{
     const accent=key==='upper'||key==='galleryHall'||key==='belvedere';
     const ridge=fortress?colors.gold:style&&colors[style.eaves];
     roof(t,c,w,d,h,a,accent&&ridge);
     break;
    }
    case 'pin':case 'rock':case 'tree':{
     // 10 is an internal surface code, outside the kit's 0..9 range.
     const col=op==='tree'?[...(season==='autumn'?[.63,.39,.14]:season==='winter'?[.37,.42,.34]:c.slice(0,3)),10]:c;
     round(t,op==='pin'?col:tint(col,.82+.32*hash(seed)),w,d,h,a??1,op,seed);break;
    }
    case 'wall':wall(key==='gate'?rampart:base,key==='gate'?tint(c,1.18):c,x,y,z,w,d,h,a);break;
    case 'arch':arch(t,c,w,d,h);break;
    case 'hull':{
     const rim=(scale,height)=>[[-.54,0],[-.29,-.5],[.34,-.5],[.52,-.29],[.52,.29],[.34,.5],[-.29,.5]].map(([u,v])=>t(u*w*scale,v*d*scale,height+h*Math.pow(u*1.72,4)*.64));
     const top=rim(1,h);skirt(c,rim(.79,0),top);cap(colors.beam,top);break;
    }
    case 'sail':{
     for(let i=0;i<6;i++){
      const u=i/6,v=(i+1)/6,p=(side,f)=>t(w*side*(1-f*.17),Math.sin(f*Math.PI)*d,h*f);
      face(c,p(.5,u),p(-.5,u),p(-.5,v),p(.5,v));
      if(lod)block(transform(t,0,Math.sin(u*Math.PI)*d,h*u),colors.beam,w*(1-u*.17),1,.8);
     }
     break;
    }
   }
  }
 }
 const damaged=model.gateCondition<.7;
 weather=damaged?.78:1;
 emit(kind,foundation);
 if(kind==='gate'&&parts.passCrown&&parts.flag&&!damaged){
  // Two small standards on the permanent stone shoulders, independent
  // of the owner and any undisclosed troops behind the gate.
  for(const side of [-1,1])emit('flag',transform(foundation,side*43,12,71,1.48,side*26));
 }
 if(damaged&&kind!=='prefecture')emit('rubble',transform(foundation,28,kind==='gate'?28:120,1,1.25));
 fortress=false;mirrored=1;
 for(const district of model.districts||[]){
  const {key,level,project,condition}=district,site=layout.sites[key];
  if(!site||!Object.hasOwn(parts,key)||(!level&&!project))continue;
  const size=townBuildingWidth(site,level)/100,t=transform(root,site.x,site.y,1,size);
  weather=condition<.7?.61:1;
  if(level){
   if(level>=3)emit('annex',transform(t,-32,-30,0,.65));
   if(level>=5)emit('annex',transform(t,32,-31,0,.59));
   emit(key,t);
   if(condition<.7)emit('rubble',transform(t,-6,0,1,.85));
  }
  if(project){
   weather=project.paused?.63:1;
   emit('works',transform(t,0,-2,0,.84+Math.max(0,Math.min(1,project.progress||0))*.16));
  }
 }
 const solidCount=indices.length;
 return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices.concat(ground)),solidCount};
}
