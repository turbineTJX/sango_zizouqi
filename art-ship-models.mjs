import * as T from './vendor/three/three.module.js';
import {part,profileGeometry,vehicleBanner,plank} from './art-model-parts.mjs';

const keel='#57372b',red='#8e4229',oak='#996539',gold='#dda65d',tile='#43535a',line='#d5b87f';
const planks=['#bc8c52','#ac7744','#bd824d','#a97446'];

// X runs from stern to bow. The same sheer line drives the raised boards,
// edging and railing so they follow the hull as its ends narrow and lift.
const sections=[[-1.45,.098,.52],[-1.22,.315,.414],[-.92,.428,.378],
 [-.4,.471,.357],[.34,.478,.357],[.88,.406,.385],[1.26,.235,.464],[1.54,.028,.624]];

function hull({add,curve,beam},fast){
 add(profileGeometry(sections.map(([x,w,h])=>{
  const depth=.215*Math.min(1,w/.325);
  return [x,depth,w,0,depth-h];
 }),16),keel,0,0,0,1,1,1,0,0,-Math.PI/2);
 for(let i=0;i<21;i++){
  const x=(i-10)*.131;
  const k=sections.findIndex(([node])=>node>x);
  const [a,wa,ha]=sections[k-1],[b,wb,hb]=sections[k],t=(x-a)/(b-a);
  add(plank(.128,.059,(wa+(wb-wa)*t)*1.88,i),planks[i%4],x,ha+(hb-ha)*t,0);
 }
 for(const side of [-1,1]){
  for(const [color,y,r] of [[red,-.115,.059],[oak,-.047,.042],[gold,.013,.019],[keel,.112,.031]]){
   curve(color,sections.map(([x,w,h])=>[x,h+y,side*w]),r);
  }
  for(const [x,w,h] of sections)beam(red,[x,h-.143,w*side],[x,h+.132,w*side],.029);
  const count=fast?7:5;
  for(let i=0;i<count;i++){
   const x=(i-(count-1)*.5)*(fast?.266:.34);
   beam(oak,[x,.467,side*.361],[x-.223,.058,side*.774],.018);
   beam(planks[i%4],[x-.223,.058,side*.774],[x-.292,.005,side*.867],.039,.044);
  }
 }
 beam(red,[1.341,.174,0],[1.557,.692,0],.063,.046);
 beam(gold,[1.536,.656,0],[1.578,.736,0],.056,.039);
}

function deckhouse({add,box,beam},x,y,w,d){
 box(keel,x,y,0,w,.064,d);
 box(red,x,y+.171,0,w*.86,.317,d*.81);
 for(const sign of [-1,1]){
  box('#302b25',x,y+.221,sign*d*.409,w*.789,.148,.018);
  for(let i=-3;i<=3;i++)box(oak,x+i*w*.13,y+.213,sign*d*.421,.032,.224,.029);
  box(gold,x,y+.134,sign*d*.419,w*.89,.026,.032);
  for(const end of [-1,1]){
   const post=x+end*w*.435;
   beam(red,[post,y,sign*d*.43],[post,y+.358,sign*d*.43],.041);
  }
  add(new T.BoxGeometry(w+.132,.055,d*.556),tile,x,y+.406,sign*d*.25,1,1,1,sign*.368);
  box(keel,x,y+.32,sign*d*.522,w+.158,.048,.052);
  for(let i=-5;i<=5;i++){
   const rib=x+i*w*.104;
   beam('#64716e',[rib,y+.528,0],[rib,y+.348,sign*d*.521],.014);
  }
 }
 box(gold,x,y+.527,0,w+.198,.042,.054);
}

function sail({add,beam}){
 beam(keel,[.164,.35,0],[.164,1.676,0],.037,.022);
 const at=(u,t)=>[.425+Math.sin(Math.PI*u)*.105-u*.72,.622+t*.926+u*.084,(u-.5)*(1.18-.348*t)];
 const g=new T.PlaneGeometry(1,1,10,6),p=g.attributes.position;
 for(let i=0;i<p.count;i++)p.setXYZ(i,...at(.5-p.getX(i),.5+p.getY(i)));
 g.computeVertexNormals();add(g,'#e1c695');
 const back=g.clone(),idx=back.index.array;
 for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
 back.computeVertexNormals();add(back,'#c4a676');
 for(let j=0;j<=6;j++)for(let i=0;i<5;i++)beam(oak,at(i/5,j/6),at((i+1)/5,j/6),.013);
 for(const end of [-1.21,1.282])beam(line,[.164,1.657,0],[end,.491,0],.008);
}

export function createShipModel(type){
 const root=new T.Group();root.name='vessel-'+type;root.userData.nativeVehicle=true;
 const fast=type==='mengchong',tower=type==='louShip',warship=type==='fightingShip';
 const x=warship?.164:-.793,y=tower?1.84:warship?1.798:fast?1.114:1.02;
 root.add(part('hull',kit=>{
  const {add,box,beam,sphere}=kit;
  hull(kit,fast);
  if(tower){
   deckhouse(kit,-.29,.45,1.69,.874);deckhouse(kit,-.445,.982,1.023,.698);
  }else if(warship){
   deckhouse(kit,-.731,.425,.689,.71);sail(kit);
  }else if(fast){
   for(const sign of [-1,1]){
    for(let i=-6;i<=6;i++)add(new T.BoxGeometry(.139,.061,.535),i%2?tile:'#526269',i*.145,.615,sign*.209,1,1,1,sign*.574);
    box(red,0,.474,sign*.428,1.948,.084,.051);
   }
   box(keel,0,.767,0,1.953,.061,.068);
  }else{
   for(let i=-2;i<=2;i++)box(oak,i*.342,.465,0,.113,.054,.79);
  }
  beam(keel,[x,.402,0],[x,y+.158,0],.021);
  sphere(gold,x,y+.17,0,.042);
 }));
 root.add(vehicleBanner(x,y,0));return root;
}
