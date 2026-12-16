import {AREA_HEIGHT} from './stratagem-area.mjs';
import {HEX_GRID} from './hex-grid.mjs';
import {troopBodyAnchors} from './battle-unit-motion.mjs';

const styles={
 fortify:{colors:['#ffe4a1','#eba94a'],ink:'#4a2f18',draw:rampart},
 heal:{colors:['#beffce','#53daa9'],ink:'#124637',draw:spring},
 disrupt:{colors:['#efd1ff','#c893fc'],ink:'#3f234e',draw:shatter},
 'zhou-redcliffs':{colors:['#ffdc8d','#ff8345'],ink:'#611f12',draw:blaze},
 swift:{colors:['#dcffff','#6dd9f6'],ink:'#134054',draw:gale},
 reinforce:{colors:['#fff3ba','#f9bf68'],ink:'#4e291e',draw:standard},
};
export const orderStyle=key=>styles[key];
const clamp=x=>Math.min(1,Math.max(0,x));
const out=x=>1-(1-clamp(x))**3;
const wave=x=>Math.sin(Math.PI*clamp(x));

// Local coordinates are hundredths of one cell, with the origin at the feet.
// No random draws or incremental particles. The same instant always repaints.
function polygon(c,points,fill,edge,width=1.5){
 c.beginPath();c.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function wash(c,x,y,r,color,opacity){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,color);g.addColorStop(1,color+'00');
 c.save();c.globalAlpha*=opacity;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.restore();
}
function glint(c,x,y,r,color){
 polygon(c,[x,y-r,x+r*.21,y-r*.19,x+r*.74,y,x+r*.2,y+r*.14,x,y+r,x-r*.2,y+r*.14,x-r*.74,y,x-r*.21,y-r*.19],color);
}
function ribbon(c,x,y,w,h,bend,color){
 c.beginPath();c.moveTo(x,y);
 c.bezierCurveTo(x+w*.26,y+bend,x+w*.59,y-bend*.47,x+w,y-h);
 c.bezierCurveTo(x+w*.64,y-bend*.13+h*.13,x+w*.28,y+bend*1.35,x,y);
 c.fillStyle=color;c.fill();
}

function rampart(c,q,seed){
 const rise=out(q/.31);
 // A stepped parapet springs up from the ground. The stone silhouette
 // recedes first, leaving the gilded upper edge just before it fades.
 c.translate(0,19);
 const stone=c.createLinearGradient(0,-39,0,7);
 stone.addColorStop(0,'#ffe089');stone.addColorStop(.3,'#b97527d9');stone.addColorStop(1,'#562b0b0a');
 for(let j=-1;j<=1;j++){
  c.save();c.translate(j*27,-Math.abs(j)*5);
  c.transform(1,-j*.28,0,.12+.88*out((q-Math.abs(j)*.055)/.26),0,0);
  const top=j===0?-39:-29;
  const teeth=[-14,top,-7,top,-7,top+6,-2,top+6,-2,top,4,top,4,top+6,9,top+6,9,top,14,top];
  polygon(c,[-14,4,...teeth,14,4],stone);
  polygon(c,teeth,null,'#713919',4);
  polygon(c,teeth,null,'#fff4b4',2.3);
  polygon(c,[-14,top+11,14,top+11],null,'#ffe699',1.5);
  for(let k=0;k<2;k++){
   const y=top+12+k*8,x=k?6:-5;
   polygon(c,[x,y,x,y+7],null,'#ffdf9066');
   polygon(c,[-14,y+7,14,y+7],null,'#ffdf9066');
  }
  c.restore();
 }
 const y=-12*rise;
 polygon(c,[0,y-10,9,y-5,7,y+7,0,y+14,-7,y+7,-9,y-5],'#733914','#ffdb74',2);
 glint(c,0,y,8,'#fff9bf');
 const x=88*clamp((q-.13)/.55)-44;
 wash(c,x,-19,22,'#ffcd44',wave((q-.13)/.55));
 glint(c,x,-17,12*wave((q-.13)/.55),'#ffffec');
 for(let i=0;i<9;i++)glint(c,Math.sin(i*13+seed)*39,-(18+q*(38+i%3*9)),2.6*wave(q*1.2-i*.035),'#ffe397');
}

function spring(c,q,seed){
 // A jade current lifts light, then unfurls into pairs of leaves.
 const h=out(q*.95);
 c.translate(0,15);
 const light=c.createLinearGradient(0,0,0,-75);
 light.addColorStop(0,'#71ffb5b8');light.addColorStop(1,'#4aefb000');
 for(let i=-2;i<=2;i++){
  const x=i*13,y=-h*(78-Math.abs(i)*11);
  polygon(c,[x-2,0,x-10,y,x+6,y,x+3,0],light);
 }
 for(let i=0;i<3;i++){
  const y=-h*(i*15+18),x=Math.sin(q*6+i)*7;
  ribbon(c,x-47,y,90,14,28-i*5,i===1?'#e3ffd6':'#65ffc2da');
 }
 for(let i=0;i<11;i++){
  const t=clamp(q*1.27-i*.028),a=seed+i*2.4+t*2,x=Math.sin(a)*(14+i%4*8),y=-t*(60+i%5*9);
  if(i%2){glint(c,x,y,8*wave(t),'#fffac2');continue;}
  c.save();c.translate(x,y);c.rotate(Math.cos(a)*1.13);c.scale(wave(t),wave(t));
  c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-10,-9,1,-17);c.quadraticCurveTo(9,-6,0,0);
  c.fillStyle='#92ffaf';c.fill();polygon(c,[0,0,1,-14],null,'#fffada');c.restore();
 }
}

function shatter(c,q,seed){
 // A split standard falls away in two pieces. Broken strokes linger
 // over the formation while the soldiers' own stun pose takes over.
 const split=out(q/.66);
 c.translate(0,-32);
 for(const d of [-1,1]){
  c.save();c.scale(d,1);c.translate(split*26,split*split*24);c.rotate(split*.97);
  polygon(c,[1,-25,21,-18,19,17,1,23,6,7,0,1,8,-11],'#39163ace','#e4abff',2);
  polygon(c,[3,-22,17,-15,15,12,6,18],null,'#ba6af5',2);c.restore();
 }
 c.save();c.globalAlpha*=1-out(q/.6);
 polygon(c,[8,-45,-14,2,-2,0,-13,40,13,-10,2,-8],'#fffcfa','#bf78ff',2);c.restore();
 for(let i=0;i<12;i++){
  const a=i*2.4+seed,t=clamp(q*1.55-i*.021),r=10+out(t)*(37+i%4*4);
  c.save();c.translate(Math.cos(a)*r,Math.sin(a)*r*.58-13*t+22*t*t);c.rotate(a+q*3);
  polygon(c,[0,-4*(1-t),13*(1-t),0,-5*(1-t),3*(1-t)],i%2?'#ffdefc':'#9938c5');c.restore();
 }
 for(let i=0;i<3;i++){
  const a=i*2.094+q*5.7,x=31*Math.cos(a),y=-15+9*Math.sin(a);
  wash(c,x,y,13,'#bb66ff',.86);glint(c,x,y,8+3*Math.sin(a),'#fff5cf');
 }
}

function blaze(c,q,seed,side,feet){
 const count=feet?.length||10;
 const flame=c.createLinearGradient(0,0,0,-1);
 flame.addColorStop(0,'#ff8b1b00');flame.addColorStop(.15,'#fff296d9');flame.addColorStop(.32,'#ffac21e6');
 flame.addColorStop(.67,'#ff480bb8');flame.addColorStop(1,'#b8190533');
 for(let i=0;i<count;i++){
  const x=feet?feet[i].x:(i-4.5)*8,y=feet?feet[i].y:15+6*Math.cos(i);
  const phase=seed+i*4.7+q*17;
  const grow=out((q-.0013*(x+44))/.22),shrink=1-clamp((q-.55)/.44);
  const height=(feet?47:72-Math.abs(x)*.85)*(1+.32*Math.sin(phase))*grow*shrink;
  if(height<=0)continue;
  wash(c,x,y-height*.65,height*.52,'#52200e',.48);
  wash(c,x,y-height*.18,27*grow,'#ff630f',.68*shrink);
  for(let j=0;j<3;j++){
   const sway=8+Math.cos(phase+j*1.7)*12,w=(10-j*3)*grow*shrink;
   c.save();c.translate(x+(j-1)*5,y+Math.sin(phase)*5);c.scale(1,height*(1-j*.26));
   c.beginPath();c.moveTo(-w,0);
   c.bezierCurveTo(-w*1.6,-.39,sway*1.6,-.55,sway*.65,-1);
   c.bezierCurveTo(sway*1.6+w,-.58,w*.38,-.41,w,0);
   c.quadraticCurveTo(0,.2,-w,0);c.fillStyle=flame;c.fill();c.restore();
  }
 }
 for(let j=0;j<18;j++){
  const t=(q*1.4+j*.377)%1,x=Math.sin(seed+j*9)*39+28*t,y=-t*(49+j%6*11);
  polygon(c,[x,y,x+2,y-6*wave(t)],null,j%2?'#ff9b25':'#fff4a3',2.4*wave(t)+.1);
 }
}

function gale(c,q,seed){
 const x=out(q)*91-54;
 for(let i=0;i<5;i++){
  const t=(q*1.7+i*.31)%1,y=9-i*12+Math.sin(q*7+i+seed)*4;
  c.save();c.globalAlpha*=wave(t);
  ribbon(c,t*78-106,y,98,10+i*2,18,'#56ddff');
  ribbon(c,t*78-100,y,95,10+i*2,10,'#effffe');
  c.restore();
 }
 c.save();c.translate(x,0);c.globalAlpha*=clamp((.87-q)*4);
 const bolt=[-41,-4,-7,-32,-12,-21,26,-51,5,-25,21,-28,-24,4,-16,-11];
 polygon(c,bolt,'#edfcff','#37baf2',3);
 polygon(c,bolt,'#fcffdc');c.restore();
}

function standard(c,q,seed,side){
 const rise=out(q/.34),wind=Math.sin(q*11+seed)*5;
 for(let i=0;i<10;i++){
  const t=clamp(q*1.2-i*.032);
  wash(c,18-(24+i*9)*t,8-t*(12+8*Math.sin(i)),8+24*t,'#efbd72',.74*wave(t));
 }
 c.translate(-19,13);c.rotate(.1+(.3-.3*rise));
 const y=-rise*71;
 polygon(c,[0,5,0,y],null,'#673616',5);
 polygon(c,[0,5,0,y],null,'#ffe29c',2.8);
 glint(c,0,y,8,'#fff2ba');
 c.translate(0,y+7);c.scale(rise,1);
 const silk=c.createLinearGradient(0,0,-49,0);
 silk.addColorStop(0,side?'#902624':'#134252');silk.addColorStop(.45,side?'#ef613d':'#39ada8');silk.addColorStop(1,side?'#691826':'#183750');
 polygon(c,[0,0,-25,wind-4,-50,wind+4,-38,wind+16,-54,wind+30,-28,wind+25,0,31],silk,'#ffdb85',2);
 polygon(c,[-6,4,-25,wind+1,-39,wind+4],null,'#fff2b8');
 polygon(c,[-11,14,-22,wind+5,-32,wind+13,-22,wind+21],'#ffe6a1');
 for(let i=0;i<3;i++)ribbon(c,-68,wind+i*9+6,28,6,8,'#ffd16e');
}

export function drawOrderMotif(c,style,q,opacity,seed,side,feet){
 c.save();c.lineJoin='round';c.lineCap='round';c.globalAlpha=opacity;
 wash(c,0,-14,61,style.colors[1],.54);
 style.draw(c,q,seed,side,feet);
 c.restore();
}

// Wind drives sparks along the long axis of the saved rectangle. Only the
// genuine burn recipients below develop flames, including at its edges.
function fireFront(fx,e,q){
 if(!e.point||e.scope?.shape!=='rectangle')return;
 const c=fx.ctx,p=fx.point(e.point.x,e.point.y),vertical=e.point.rotation===90;
 const dx=fx.width/HEX_GRID.width,dy=fx.height/AREA_HEIGHT;
 c.save();c.translate(p.x,p.y);c.scale(dx,dy);
 if(vertical)c.rotate(Math.PI/2);
 if(e.side)c.scale(-1,1);
 const {width:w,height:h}=e.scope;
 c.beginPath();c.rect(-w/2,-h/2,w,h);c.clip();
 for(let i=0;i<42;i++){
  const t=clamp(q*1.68-(i%9)*.038),x=(out(t)-.5)*w,y=((i*.618)%1-.5)*h;
  c.globalAlpha=wave(t)*.87;
  ribbon(c,x-.55,y,.51,.06,.04,i%3?'#ff9c48':'#fff3ba');
 }
 c.restore();
}

export function drawOrderImpact(fx,e,style,cell,q){
 if(cell<=0)return;
 const c=fx.ctx,dir=e.side?-1:1;
 if(e.key==='zhou-redcliffs'&&e.targets.length)fireFront(fx,e,q);
 for(const t of e.targets){
  if(e.key==='heal'&&!(t.healing>0))continue;
  const live=fx.unitPosition?.(t.id);
  const p=live?{x:live.x*fx.width,y:live.y*fx.height}:fx.point(t.x,t.y);
  const seed=t.x*13+t.y*31,scale=cell/100;
  const feet=e.key==='zhou-redcliffs'?troopBodyAnchors(fx,t.id,p,cell).slice(0,9)
   .map(b=>({x:dir*(b.x-p.x)/scale,y:(b.y-p.y)/scale})):null;
  // Keep impact simultaneous, vary only the pace of the follow-through.
  const phase=q+.065*Math.sin(seed)*wave(q);
  c.save();c.translate(p.x,p.y);c.scale(scale*dir,scale);
  drawOrderMotif(c,style,phase,clamp((1-q)*3.8),seed,e.side,feet);
  c.restore();
 }
}
