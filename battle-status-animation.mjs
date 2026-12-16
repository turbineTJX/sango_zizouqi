// Only live status keys and their intensity, soldier positions and the presentation
// clock belong here. The order channel independently owns titles and impacts.
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
function mark(c,x,y,x2,y2,color,alpha,width=1.4){
 c.globalAlpha=clamp(alpha);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();
}
// Sustained effects use the same clock and soldier positions as the poses.
// Spread the larger accents across ranks so they don't obscure a whole squad.
function shieldEdge(c,x,y,s,d,t){
 const light=.5+.5*Math.cos(t*4.8),r=s*.205;
 x+=d*s*.24;y-=s*.34;
 c.beginPath();c.moveTo(x,y-r*1.32);c.lineTo(x+r,y-r*.94);c.lineTo(x+r*.8,y+r*.43);
 c.lineTo(x,y+r*1.23);c.lineTo(x-r*.8,y+r*.43);c.lineTo(x-r,y-r*.94);c.closePath();
 c.fillStyle='#125577';c.globalAlpha=.34+light*.24;c.fill();
 c.lineJoin='round';c.strokeStyle='#87e3ff';c.lineWidth=1.25+light*.55;c.globalAlpha=.72+light*.25;c.stroke();
 // A moving reflection follows the metal rim, not the entire unit.
 const q=Math.sin(t*2.4),ty=y+r*(-1.32+.38*Math.abs(q));
 mark(c,x+(q-.27)*r,ty,x+(q+.27)*r,ty,'#fffbe0',.65+light*.35,2);
 mark(c,x,y-r*.83,x,y+r*.85,'#d8f8ff',.36+light*.46,1.15);
}
function burningArmor(c,x,y,s,t,stacks,detail){
 const heat=1+.12*(stacks-1),wind=Math.sin(t*7)*.12;
 const height=s*heat*(.61+.12*Math.sin(t*11)+.07*Math.sin(t*17));
 for(let j=0;j<3;j++){
  const w=s*(.21-j*.055),h=height*(1-j*.245),tip=x+s*(wind+.08*Math.sin(t*13+j));
  c.globalAlpha=[.61,.89,.94][j];c.fillStyle=['#bd3615','#ff801d','#fff3a4'][j];
  c.beginPath();c.moveTo(x-w,y);
  c.bezierCurveTo(x-w*1.3,y-h*.43,tip+w*.8,y-h*.58,tip,y-h);
  c.bezierCurveTo(tip+w*1.8,y-h*.47,x+w*.75,y-h*.39,x+w,y);
  c.quadraticCurveTo(x,y+w*.65,x-w,y);c.fill();
 }
 if(detail&&stacks>1){
  for(let i=1;i<stacks;i++){
   const q=(t*.88+i*.42)%1,xx=x+s*.15*Math.sin(t*3+i*2),yy=y-height*.79-q*s*.54;
   c.globalAlpha=.36*Math.sin(q*Math.PI);c.fillStyle='#493230';
   c.beginPath();c.moveTo(xx,yy);
   c.bezierCurveTo(xx-s*.31,yy-s*.15,xx+s*.32,yy-s*.42,xx+s*.08,yy-s*.54);
   c.quadraticCurveTo(xx+s*.38,yy-s*.2,xx,yy);c.fill();
  }
 }
 for(let i=0;detail&&i<stacks;i++){
  const q=(t*1.42+i/stacks)%1,xx=x+s*.19*Math.sin(t*5+q+i*2),yy=y-s*(.43+.66*q);
  mark(c,xx,yy,xx+s*.055,yy-s*.105,'#ffdb6c',Math.sin(q*Math.PI),1.65);
 }
}
function dizzyStar(c,x,y,s,t,hot){
 const a=t*4.1,r=s*(.158+.028*Math.cos(a));
 if(hot)for(let i=1;i<=4;i++){
  const angle=a-i*.32,xx=x+s*.25*Math.sin(angle),yy=y-s*(.91+.09*Math.cos(angle));
  mark(c,xx,yy,xx-s*.07*Math.cos(angle),yy-s*.04*i,i>2?'#ff6d1b':'#ffcc4c',1-i*.14,3-i*.4);
 }
 x+=Math.sin(a)*s*.25;y-=s*(.91+.09*Math.cos(a));
 c.beginPath();
 for(let j=0;j<8;j++){
  const angle=a*.37+j*Math.PI/4,len=j%2?r*.36:r;
  const xx=x+len*Math.cos(angle),yy=y+len*Math.sin(angle);
  if(j)c.lineTo(xx,yy);else c.moveTo(xx,yy);
 }
 c.closePath();c.globalAlpha=.98;c.strokeStyle='#662b8d';c.lineWidth=2.1;c.lineJoin='round';c.stroke();
 c.fillStyle='#fff5a5';c.fill();
}
function slipstream(c,x,y,s,d,t,detail){
 for(let j=0;j<(detail?2:1);j++){
  const q=(t*1.85+j*.44)%1,head=x+d*s*(q*.64-.4),h=y-s*(.12+j*.23+.11*q);
  const length=d*s*(.44+.41*Math.sin(q*Math.PI));
  c.globalAlpha=Math.sin(q*Math.PI)*.94;c.fillStyle=j?'#eaffff':'#5de3ff';
  c.beginPath();c.moveTo(head-length,h+s*.16);
  c.quadraticCurveTo(head-length*.45,h+s*.13,head,h);
  c.quadraticCurveTo(head-length*.35,h+s*.23,head-length,h+s*.16);c.fill();
  mark(c,head-d*s*.2,h+s*.065,head,h,'#e7fdff',Math.sin(q*Math.PI),1.3);
 }
}

// Body-local geometry. Each soldier is 24 units tall and faces right.
function path(c,color,width,...points){
 c.beginPath();c.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
 if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke();}
 else{c.closePath();c.fillStyle=color;c.fill();}
}
function plates(c,t){
 for(let i=0;i<3;i++){
  c.globalAlpha=.62+.34*Math.cos(t*4-i*1.2);
  const y=-14+i*3;
  path(c,'#aec8e3',2,-4,y,1,y+2,6,y);
  path(c,'#fffade',1,1,y+1,5,y-.5);
 }
}
function gild(c,t){
 const shine=Math.sin(4*t);
 c.globalAlpha=.74+shine*.22;
 path(c,'#ffbe38',3,-6,-9,-5,-16,0,-20,6,-16,7,-9);
 path(c,'#fff6ba',1.6,-6,-9,-5,-16,0,-20,6,-16,7,-9);
 path(c,'#ffd650',0,-6,-17,-9,-25,-2,-21,0,-28,2,-21,9,-25,6,-17,0,-21);
 const y=-13+shine*4;
 path(c,'#fffef1',2,-3,y,1,y+2,4,y);
}
function lockedRank(c,t){
 // A curved, foreshortened shield. Keep the lower tip planted as the
 // soldier leans into the line. Light rolls along the leading rim.
 c.translate(6,-.5);c.rotate(.12+.045*Math.sin(t*3));
 c.beginPath();c.moveTo(0,0);
 c.quadraticCurveTo(-5,-2,-5,-12);
 c.quadraticCurveTo(-2,-16,4,-14);
 c.quadraticCurveTo(7,-5,0,0);
 c.closePath();c.fillStyle='#34261c';c.globalAlpha=.89;c.fill();
 c.lineWidth=1.1;c.strokeStyle='#bc8846';c.stroke();
 c.fillStyle='#965b2d';c.beginPath();c.moveTo(0,-1);
 c.quadraticCurveTo(1,-8,-1,-14);c.lineTo(3,-13);
 c.quadraticCurveTo(6,-6,0,-1);c.fill();
 path(c,'#efbe69',0,-2,-8,0,-10,2,-8,0,-6);
 const light=.5+.5*Math.sin(t*3);
 mark(c,3.8,-13+light*5,4,-10+light*6,'#ffe4a0',.65+.3*light,1.45);
}
function confusion(c,t){
 for(const side of [-1,1]){
  const x=Math.sin(t*4)*3*side,y=-21+side*3;
  c.globalAlpha=.82+.17*Math.cos(t*4)*side;
  path(c,'#562b64',3.4,x-side*6,y,x+side*5,y);
  path(c,'#ffb2f3',1.7,x-side*6,y,x+side*5,y);
  path(c,'#ffe2fa',0,x+side*8,y,x+side*2,y-3,x+side*2,y+3);
 }
}
function sealed(c,t){
 c.translate(5,-16);c.rotate(Math.sin(t*4)*.24);
 path(c,'#ffdda2',0,-4,0,4,0,4,12,0,10,-4,12);
 path(c,'#941d2a',1.9,-2,2,2,8);
 path(c,'#941d2a',1.9,2,2,-2,8);
}
function resolve(c,t){
 const lift=1.4*Math.sin(t*3);
 // A jade glint on the chest, with light lifting from each shoulder.
 c.translate(0,-13);
 path(c,'#1b655d',0,-3,0,0,-7,3,0,0,5);
 path(c,'#d3ffeb',0,-1.8,0,0,-5-lift,1.8,0,0,3);
 for(const side of [-1,1]){
  const x=side*5;
  mark(c,x,2,x+side,-2-lift,'#96ffe0',.7+lift*.16,1.4);
 }
}
function cracked(c,t,mix){
 const q=.5+.5*Math.sin(t*4),edge=mix.has('burn')?'#ffb041':'#ff8d77';
 c.translate(-3,0);c.globalAlpha=.84;
 path(c,'#612125',3.5,2,-18,-2,-12,3,-11,-2,-4);
 path(c,edge,1.8,2,-18,-2,-12,3,-11,-2,-4);
 path(c,edge,0,-3,-10,-5-3*q,-6+q,-7,-13);
 path(c,edge,0,4,-15,8+2*q,-12,5,-9+q);
}
function litWeapon(c,t){
 const x=10+Math.sin(t*8)*1.5;
 path(c,'#fc962b',2.5,4,-7,10,-17);
 path(c,'#ff6722',0,7,-15,x-2,-20,x+3,-26,x+3,-16);
 path(c,'#fff4a0',0,8,-14,x,-20,12,-16);
}
function burning(c,t,mix,state,detail){
 const wind=mix.has('rapidAdvance');
 c.save();
 if(wind)c.transform(1,0,.46,1,0,0);
 burningArmor(c,-3,-1,24,t,clamp(state.stacks||1,1,3),detail);
 c.restore();
 if(wind||mix.has('shield')){
  // Wind carries sparks backwards; a shield deflects them up its rim.
  const q=(t*1.4)%1,y=-4-14*q;
  if(wind)mark(c,-4-17*q,-6-4*q,-11-17*q,-5-4*q,'#ff9c29',Math.sin(q*Math.PI),1.8);
  if(mix.has('shield'))mark(c,10,y,11+5*q,y-4,'#ffd25d',Math.sin(q*Math.PI),2);
 }
}
function protection(c,t,mix){
 if(mix.has('phalanx')){
  // The protective light traces the existing shield, sharing its pivot.
  c.save();c.translate(6,-.5);c.rotate(.12+.045*Math.sin(t*3));
  c.beginPath();c.moveTo(-5,-12);c.quadraticCurveTo(-2,-16,4,-14);
  c.quadraticCurveTo(7,-5,0,0);c.strokeStyle='#69dcff';c.lineWidth=2;c.stroke();
  const q=.5+.5*Math.sin(4.8*t);
  mark(c,4,-12+q*7,4-q*2,-9+q*7,'#e2ffff',.9,1.6);
  c.restore();
 }else shieldEdge(c,0,0,24,1,t);
 if(mix.has('armorBreak'))path(c,'#ffe5ba',1.3,3,-12,7,-10,5,-8,8,-6);
}
function wind(c,t,mix,state,detail){
 slipstream(c,0,0,24,1,t,detail);
 if(mix.has('burningAttack')){
  const q=(t*1.8)%1;
  mark(c,10-15*q,-17,2-18*q,-15,'#ffb443',Math.sin(q*Math.PI),2);
 }
}
export const STATUS_ANIMATIONS=Object.freeze({
 rapidAdvance:wind,phalanx:lockedRank,burn:burning,ward:plates,armorBreak:cracked,
 burningAttack:litWeapon,shield:protection,invincible:gild,resolve,seal:sealed,
 stun:(c,t,mix)=>dizzyStar(c,0,0,24,t,mix.has("burn")),confuse:confusion,
});
const order=Object.keys(STATUS_ANIMATIONS);
// Share the front rank for complementary effects; stagger competing marks
// across different soldiers. Repeated layers never multiply the draw count.
export function paintStatusAnimations(fx,u,anchors,cell,time){
 const c=fx.ctx,states=new Map(u.statuses.map(s=>[s.key,s.state||{}]));
 const active=order.filter(k=>states.has(k)),n=anchors.length;
 const detail=fx.mode!=='clear'&&!fx.reduced;
 const count=Math.min(n,Math.max(1,Math.ceil((detail?5:3)/Math.sqrt(active.length||1))));
 // Hold a single forward file. Never cover the depth of the formation
 // with a grid of repeated symbols. Use the current facing after a turn.
 const facing=anchors[0]?.facing||(u.side?-1:1);
 const front=states.has('phalanx')?anchors.map((b,i)=>i)
  .sort((a,b)=>facing*(anchors[b].x-anchors[a].x))
  .slice(0,Math.min(count,Math.ceil(n/3))).sort((a,b)=>anchors[a].y-anchors[b].y):null;
 const offset=(String(u.id||'').charCodeAt(0)||0)*.17;
 c.save();c.lineCap='round';c.lineJoin='round';
 for(const [index,key]of active.entries()){
  const shared=['shield','burn','rapidAdvance','phalanx','burningAttack','armorBreak'].includes(key);
  const file=key==='shield'||key==='phalanx'?front:null;
  for(let j=0;j<(file?.length??count);j++){
   const i=file?file[j]:(Math.floor(j*n/count)+(shared?0:index))%n,b=anchors[i];
   const t=(fx.reduced?0:time)+offset+i*.31;
   const size=clamp(b.size,cell*.32,cell*.54)/24;
   c.save();c.translate(b.x,b.y);c.scale((b.facing||(u.side?-1:1))*size,size);
   c.globalAlpha=.96;
   STATUS_ANIMATIONS[key](c,t,states,states.get(key),detail);
   c.restore();
  }
 }
 c.restore();
}
