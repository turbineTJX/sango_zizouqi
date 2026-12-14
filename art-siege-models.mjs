import * as T from './vendor/three/three.module.js';
import {part,profileGeometry,vehicleBanner,plank} from './art-model-parts.mjs';

const wood='#74442a',oak='#a06b3c',pine='#bd9056',iron='#404549',rim='#797c73',bronze='#cf9d52',rope='#cfb37e';
const boards=['#956239','#835333','#a26d3d','#916339','#855133'];

function wheel(heavy){
 const wheel=part('wheel',({add,beam})=>{
  const ring=(r,w,z,color)=>add(new T.TorusGeometry(r,w,6,20),color,0,0,z);
  for(const sign of [-1,1]){
   ring(.216,.033,sign*.033,wood);ring(.215,.015,sign*.059,oak);
   ring(.252,.018,sign*.027,iron);
  }
  ring(.252,.018,0,rim);
  for(let i=0;i<(heavy?6:4);i++){
   const a=i*Math.PI/(heavy?6:4),x=Math.cos(a)*.214,y=Math.sin(a)*.214;
   beam(i%2?oak:pine,[-x,-y,0],[x,y,0],.021);
  }
  beam(wood,[0,0,-.079],[0,0,.079],.073);
  beam(iron,[0,0,-.096],[0,0,.096],.053);
  beam(bronze,[0,0,-.106],[0,0,.106],.026);
 });
 return wheel;
}

function carriage({add,box,beam},heavy){
 for(let i=0;i<9;i++)add(plank(1.72,.072,.104,i),boards[i%5],0,.425,(i-4)*.108);
 for(const z of [-.39,.39]){
  box(wood,0,.336,z,1.8,.137,.15);
  for(const x of [-.74,-.47,.47,.74])box(iron,x,.354,z,.054,.18,.17);
 }
 for(const x of [-.59,.59])beam(iron,[x,.27,-.58],[x,.27,.58],.062);
 if(heavy)for(const z of [-.5,.5])box(iron,0,.447,z,1.78,.097,.066);
}

function ramCover(heavy){
 return part('covered-roof',({add,box,beam,sphere})=>{
  for(const sign of [-1,1]){
   const eave=sign*.595;
   for(let i=0;i<11;i++){
    const x=(i-5)*.168;
    add(plank(.164,.074,.738,i),boards[i%5],x,1.245,eave/2,1,1,1,sign*.582);
   }
   box(heavy?iron:wood,0,1.032,eave,1.885,.105,.085);
   for(const x of [-.84,-.53,0,.53,.84]){
    add(new T.BoxGeometry(heavy?.087:.049,.04,.738),iron,x,1.301,eave/2,1,1,1,sign*.582);
    sphere(bronze,x,1.041,sign*.641,.026);
    if(heavy)for(let j=1;j<4;j++)sphere(rim,x,1.5-j*.099,sign*j*.151,.023);
   }
   if(heavy)for(let i=0;i<3;i++){
    box(i===1?rim:iron,0,.647+i*.128,sign*.469,1.615,.116,.067);
    for(const x of [-.709,-.18,.18,.709])sphere(bronze,x,.65+i*.128,sign*.507,.025);
   }
   for(const x of [-.866,.866])beam(heavy?iron:wood,[x,1.046,eave],[x,1.439,0],.038);
  }
  box(heavy?rim:wood,0,1.485,0,1.927,.076,.109);
 });
}

function tower({add,box,beam,sphere}){
 for(const x of [-.542,.542])for(const z of [-.355,.355]){
  box(wood,x,1.31,z,.116,1.82,.119);
  for(const y of [.53,1.209,1.899,2.215])box(iron,x,y,z,.138,.081,.142);
 }
 for(const y of [.511,1.19,1.866]){
  for(let i=0;i<8;i++)box(boards[i%5],(i-3.5)*.17,y,0,.165,.082,1.002);
  for(const z of [-.48,.48])box(wood,0,y,z,1.45,.097,.078);
 }
 for(const sign of [-1,1]){
  for(const y of [.559,1.232]){
   for(const dir of [-1,1])box(oak,0,y+.3,sign*(.414+dir*.02),1.242,.067,.051,dir*.531);
   beam(pine,[sign*.57,y,-.33],[sign*.57,y+.583,.33],.041);
  }
  for(let i=-4;i<=4;i++){
   const h=i%2?.28:.423;
   add(plank(.149,h,.054,i),boards[(i+4)%5],i*.153,1.908+h/2,sign*.494);
   sphere(bronze,i*.153,2.024,sign*.53,.023);
  }
  for(let i=-3;i<=3;i++)box(i%2?oak:wood,sign*.669,2.074,i*.136,.065,i%2?.414:.306,.131);
  box(iron,0,1.98,sign*.523,1.423,.056,.035);
  box(iron,sign*.7,1.98,0,.04,.056,1.071);
  beam(pine,[sign*.214,.4,.641],[sign*.214,1.92,.576],.033);
 }
 for(let i=0;i<8;i++)beam(oak,[-.217,.59+i*.177,.639-i*.0076],[.217,.59+i*.177,.639-i*.0076],.024);
}

export function createSiegeModel(type){
 const root=new T.Group();root.name='siege-'+type;root.userData.nativeVehicle=true;
 const heavy=type==='heavyRam',ram=type==='ram'||heavy;
 const flagX=ram?-.69:-.477,flagY=ram?1.368:type==='tower'?2.514:1.431,flagZ=ram?-.48:-.329;
 root.add(part('carriage',kit=>{
  const {box,beam,sphere}=kit;
  carriage(kit,heavy);
  if(ram){
   for(const z of [-.393,.393]){
    for(const x of [-.594,0,.594]){
     box(oak,x,.757,z,.109,.61,.106);
     for(const y of [.528,.971])box(iron,x,y,z,.131,.067,.122);
    }
    for(const x of [-.303,.303])box(wood,x,.755,z,.787,.053,.064,Math.sign(x)*.716);
   }
   for(const x of [-.47,.474])beam(rope,[x,1.25,0],[x,.757,0],.027);
  }else if(type==='siege'){
   for(const sign of [-1,1]){
    const z=sign*.302;
    for(const dir of [-1,1])box(oak,.288*dir,.839,z,.111,.992,.108,dir*.632);
    box(wood,0,.729,z,.902,.085,.129);
    box(iron,0,1.204,z,.203,.179,.148);
    sphere(bronze,0,1.204,sign*.455,.054);
    for(let i=0;i<3;i++)sphere('#737067',-.717+i*.162,.526,z,.083);
   }
   beam(iron,[0,1.2,-.443],[0,1.2,.443],.071);
  }else if(type==='tower')tower(kit);
  beam(wood,[flagX,.43,flagZ],[flagX,flagY+.177,flagZ],.021);
  sphere(bronze,flagX,flagY+.19,flagZ,.036);
 }));
 const source=wheel(heavy);
 for(const x of [-.59,.59])for(const z of [-.574,.574]){
  const w=source.clone();w.position.set(x,.272,z);root.add(w);
 }
 if(ram){
  root.add(ramCover(heavy));
  root.add(part('ram-striker',({beam})=>{
   const r=heavy?.161:.111;
   beam(oak,[-.916,.753,0],[1.08,.753,0],r);
   for(const x of [-.8,-.55,.548,.861])beam(iron,[x-.034,.753,0],[x+.034,.753,0],r+.017);
   beam(iron,[.981,.753,0],[1.222,.753,0],r+.048,r+.016);
   beam(bronze,[1.027,.753,0],[1.053,.753,0],r+.053);
   if(heavy)beam(rim,[1.22,.753,0],[1.374,.753,0],r+.024,.069);
  }));
 }else if(type==='siege'){
  const arm=part('siege-arm',({box,beam,add})=>{
   box(oak,.137,.124,0,1.899,.128,.132,.733);
   box(iron,-.545,-.489,0,.363,.352,.327,.1);
   for(const x of [-.64,-.451])box(rim,x,-.49,0,.044,.371,.349,.1);
   for(const x of [.38,.421,.462,.71])box(rope,x,x*.9,0,.032,.151,.148,.733);
   add(profileGeometry([[-.09,.091,.081],[-.053,.182,.146],[.034,.228,.187],[.06,.23,.19]]),wood,.826,.754,0);
   add(new T.TorusGeometry(.218,.022,6,16),pine,.826,.816,0,1,.86,1,Math.PI/2);
  });
  arm.position.set(0,1.2,0);root.add(arm);
 }
 root.add(vehicleBanner(flagX,flagY,flagZ));return root;
}
