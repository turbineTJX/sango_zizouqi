import {art} from './art-assets.mjs';
import {drawOrderMotif,drawOrderImpact,orderStyle} from './battle-order-art.mjs';

const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>1-(1-clamp(n))**3;
const TAU=Math.PI*2;
const FONT='"Sango Serif","Noto Serif SC","Songti SC",serif';

// The portrait clears before the shared .52 impact. All movement uses the
// presentation clock, so pausing or changing speed cannot skip the reveal.
export function cinematicFrame(progress){
 const p=clamp(progress);
 return {p,enter:ease(p/.12),leave:ease((p-.34)/.16),
  banner:clamp(p/.055)*clamp((.51-p)/.12),
  shade:clamp(p/.08)*clamp((.55-p)/.2),
  impact:clamp((p-.52)/.48)};
}
export function cinematicViewport(fx){
 const stage=fx.canvas.parentElement?.parentElement;
 return {width:Math.min(fx.width,stage?.clientWidth||fx.width),left:stage?.scrollLeft||0,height:fx.height};
}
export function orderVisualKind(key){
 return ({fortify:'shield',invincible:'shield',ward:'shield','cao-wuchao':'shield',
  heal:'heal',cleanse:'cleanse','zhou-redcliffs':'fire',storm:'storm','zhuge-eight':'formation',
  disrupt:'control',blockade:'control',ambush:'stealth',swift:'haste',reinforce:'rally',refresh:'rally'})[key]||'rally';
}

export function drawBattleAtmosphere(fx,p,color){
 if(fx.reduced||fx.mode==='clear')return;
 const c=fx.ctx,f=cinematicFrame(p),v=cinematicViewport(fx);
 c.save();
 const shade=c.createLinearGradient(0,0,0,v.height);
 shade.addColorStop(0,'#0b0a1000');shade.addColorStop(.19,'#110e10');shade.addColorStop(.69,'#161415');shade.addColorStop(1,'#130e1000');
 c.globalAlpha=f.shade*.42;c.fillStyle=shade;c.fillRect(v.left,0,v.width,v.height);
 // Brief, soft light at the actual impact; no full-screen white flash.
 const pulse=Math.max(0,1-Math.abs(p-.54)/.055);
 c.globalAlpha=pulse*.08;c.fillStyle=color;c.fillRect(v.left,0,v.width,v.height);
 c.restore();
}

// A dry-brush silhouette with fixed bristle lengths. Varying the reveal
// instead of the contour keeps the ink stationary on repeated/paused frames.
function inkShape(c,w,h,top,bottom,seed){
 c.beginPath();
 for(let j=0;j<2;j++)for(let i=0;i<=64;i++){
  const u=j?1-i/64:i/64,fray=(Math.abs(u-.5)*2)**4;
  const edge=(Math.sin(i*2.37+seed)+Math.sin(i*7.4))*(.007+.025*fray);
  const y=(j?bottom:top)+edge-.086*u+.028*Math.sin(u*5+seed);
  const x=u+Math.sin(i*23+seed)*fray*.036;
  if(!i&&!j)c.moveTo(x*w,y*h);else c.lineTo(x*w,y*h);
 }
 c.closePath();
}

export function drawFeaturedBanner(fx,{id,name,title,side=0,kind='战法',subtitle='',orderKey,color='#ffe0a0',accent='#c59a55'},progress){
 if(fx.reduced||fx.mode==='clear')return;
 const f=cinematicFrame(progress);if(f.banner<=0)return;
 const c=fx.ctx,v=cinematicViewport(fx),w=Math.min(1020,v.width*.98);
 const order=kind==='军略',style=orderStyle(orderKey);
 const h=order?Math.min(148,v.height*.36,w*.29):Math.min(300,v.height*.49,w*.36),left=v.left+(v.width-w)/2;
 const entry=art.resolvePortrait(id,'battle'),portrait=art.image(entry?.url),view=entry?.view;
 const press=ease((f.p-.038)/.13),lift=ease((f.p-.376)/.124);
 c.save();c.translate(left,v.height*(order?.17:.26)-h*.09*lift);
 c.beginPath();c.rect(-w*.07,-h*.3,w*(.05+1.07*f.enter),h*1.65);c.clip();
 const base=c.createLinearGradient(0,0,w,0);
 base.addColorStop(0,'#16131800');base.addColorStop(.12,side?'#6f2820':'#234441');
 base.addColorStop(.42,'#1b1919');base.addColorStop(.8,style?.ink||'#141516f8');base.addColorStop(1,'#18141400');
 c.globalAlpha=f.banner*.56;c.fillStyle=base;inkShape(c,w,h,.09,1.1,1.5);c.fill();
 c.globalAlpha=f.banner;c.fillStyle=base;inkShape(c,w,h,.06,1.01,3);c.fill();
 for(let i=0;i<13;i++){
  const y=h*(i%2?.047:1.045)+Math.sin(i*11)*h*.035;
  c.strokeStyle=i%3?'#201b18':'#deb677';c.globalAlpha=f.banner*(i%3?.68:.48);
  c.lineWidth=i%3?1.75:.85;
  c.beginPath();c.moveTo(w*(.05+.13*Math.sin(i)),y);
  c.quadraticCurveTo(w*.36,y+h*.058,w*(.86+.12*Math.sin(i*1.8)),y-h*.13);c.stroke();
 }
 c.save();c.globalAlpha=f.banner;
 inkShape(c,w,h,.06,1.01,3);c.clip();
 const px=w*((order?.237:.286)-(1-f.enter)*.083+f.p*.023);
 if(portrait&&view){
  const [x,y,cw,ch]=view.crop,sw=portrait.width*cw,sh=portrait.height*ch;
  const wide=view.width>view.height*1.15;
  const scale=Math.min(h*(order?1.25:1.42)/sh,w*(wide?.43:.365)/sw);
  const iw=sw*scale,ih=sh*scale;
  // Legacy portrait plates are opaque. Feather their edges into the
  // same ink, including the lower edge of short, wide compositions.
  const x0=px-iw*(wide?.35:.5),y0=ih>h?(order?-.025:.015)*h:(h-ih)/2;
  c.drawImage(portrait,portrait.width*x,portrait.height*y,sw,sh,x0,y0,iw,ih);
  const wash=c.createLinearGradient(x0,0,x0+iw,0);
  wash.addColorStop(0,side?'#602621':'#213c39');wash.addColorStop(.24,'#19171800');
  wash.addColorStop(.68,'#19171800');wash.addColorStop(1,'#1b1919');
  c.fillStyle=wash;c.fillRect(x0-1,y0,iw+2,ih);
  const heel=c.createLinearGradient(0,h*.74,0,h);
  heel.addColorStop(0,'#17151700');heel.addColorStop(1,'#171517ba');
  c.fillStyle=heel;c.fillRect(x0,h*.74,iw,h*.29);
 }else if(!order||name){
  c.font=`700 ${h*.79}px ${FONT}`;c.fillStyle='#f7dfa4';c.textAlign='center';c.textBaseline='middle';
  c.fillText((name||'军令')[0],px,h*.5);
 }
 c.restore();
 if(style){
  // The emblem on the silk anticipates the same shape on the battlefield.
  const scale=Math.min(h*.94,w*.145)/100;
  c.save();c.translate(w*(.805+.04*press),h*.61);c.scale(scale,scale);
  drawOrderMotif(c,style,.12+f.p*.84,f.banner*press*.86,0,side);
  c.restore();
 }
 for(let i=1;i<=38;i++){
  const u=(i*.618+f.p*.22)%1,r=h*(.003+i%3*.002);
  c.globalAlpha=f.banner*(.22+.46*Math.sin(i+f.p*6)**2);c.fillStyle=i%3?'#e5bf77':accent;
  c.fillRect(u*w,h*((i*.372)%1-f.p*.2),r*1.9,r);
 }
 c.translate(w*((order?.604:.63)+.04*(1-press)+lift*.05),0);
 c.textAlign='center';c.textBaseline='middle';c.globalAlpha=f.banner*press;
 c.fillStyle=side?'#ffc3a2':'#baddce';
 c.font=`600 ${Math.max(13,h*(order?.122:.15))}px ${FONT}`;
 if(order){
  if(name)c.fillText(name,0,h*.293,w*.28);
 }else c.fillText(`${side?'敌军':'我军'}　${name||'军令'}`,0,h*.18,w*.39);
 const titleSize=Math.min(h*.305,w*.393/Math.max(1,title.length),order?(v.width<850?22:30):Infinity);
 const gold=c.createLinearGradient(0,h*.35,0,h*.7);
 gold.addColorStop(0,'#fffae9');gold.addColorStop(.6,style?color:'#fbe0a8');gold.addColorStop(1,style?accent:'#d7a75d');
 c.fillStyle=gold;c.shadowColor='#050304';c.shadowOffsetY=2;c.shadowBlur=4;
 c.font=`700 ${titleSize}px ${FONT}`;c.letterSpacing=titleSize*.1+'px';
 c.fillText(title,titleSize*.04,h*(order&&name?.583:.488),w*.41);
 if(order){c.restore();return;}
 c.shadowBlur=0;c.shadowOffsetY=0;
 c.letterSpacing='0px';c.font=`600 ${Math.max(12,h*.092)}px ${FONT}`;c.fillStyle='#e4cb9d';
 c.fillText(subtitle||kind,0,h*.793,w*.24);
 for(const dir of [-1,1]){
  c.strokeStyle='#ba955c';c.lineWidth=.9;c.beginPath();c.moveTo(w*.115*dir,h*.79);c.lineTo(w*.18*dir,h*.79);c.stroke();
 }
 const seal=Math.min(h*.14,w*.037),stamp=ease((f.p-.08)/.08);
 c.globalAlpha=f.banner*stamp;c.translate(w*.246,h*.465);c.rotate(.07);c.scale(1.35-.35*stamp,1.35-.35*stamp);
 c.fillStyle='#942c1f';c.fillRect(-seal*.7,-seal*1.32,seal*1.4,seal*2.64);
 c.strokeStyle='#e8ad7c';c.strokeRect(-seal*.62,-seal*1.24,seal*1.24,seal*2.48);
 c.fillStyle='#fff2ce';c.font=`700 ${seal*.9}px ${FONT}`;
 [...kind].slice(0,2).forEach((s,i)=>c.fillText(s,0,(i-.5)*seal));
 c.restore();
}

// As the portrait recedes, expose the real impact point and let the rest
// of the field recede. No camera movement or changes to hit testing.
export function drawTacticFocus(fx,cast,cell){
 if(fx.reduced||fx.mode==='clear'||fx.focusedUnit)return;
 const p=(fx.clock-cast.start)/cast.duration;
 const v=cinematicViewport(fx),c=fx.ctx,e=cast.events[0];
 const hit=cast.events.find(h=>h.to===cast.results?.[0]?.id)||e;
 const pos=fx.unitPosition?.(hit.to);
 const point=pos?{x:pos.x*fx.width,y:pos.y*fx.height}:fx.point(hit.x,hit.y);
 const shade=c.createRadialGradient(point.x,point.y,cell*.72,point.x,point.y,cell*3.1);
 shade.addColorStop(0,'#08101a00');shade.addColorStop(1,'#08101a99');
 c.save();c.globalAlpha=clamp(p/.12)*clamp((1-p)/.17);
 c.fillStyle=shade;c.fillRect(v.left,0,v.width,v.height);c.restore();
}

export function drawTacticReceipt(fx,cast,p){
 const e=cast.events[0],hit=p>=.52&&cast.results?.[0];
 const v=cinematicViewport(fx),c=fx.ctx,small=v.height<360||v.width<520;
 const size=small?15:23,h=small?32:48;
 const fields=[
  [e.name,e.side?'#ffbaa0':'#b0e8e3'],[e.label,'#ffe0a2'],
  ...(hit?[[hit.name,'#fffae9'],[hit.amount,'#ffe1a0'],[hit.detail,'#ffbc88']]:[])
 ].filter(([text])=>text);
 c.save();c.font=`700 ${size}px ${FONT}`;c.textBaseline='middle';c.textAlign='left';
 const widths=fields.map(([s])=>c.measureText(s).width),gap=size*.7;
 const length=widths.reduce((a,b)=>a+b,0)+(fields.length-1)*gap+(hit?gap:0);
 const scale=Math.min(1,(v.width-32)/length),w=length+size*2;
 const center=v.left+v.width/2;
 const top=Math.max((fx.headerInset||0)+h*.7,v.height*.12);
 const occupied=[e.from,hit?.id].some(id=>{
  const flag=fx.captionPositions?.get(id);
  return flag&&flag.y<top+h&&Math.abs(flag.x+flag.width/2-center)<(w*scale+flag.width)/2;
 });
 c.translate(center,occupied?v.height-Math.max(h*.8,v.height*.11):top);c.scale(scale,1);
 c.globalAlpha=fx.reduced?1:clamp((1-p)/.08);
 const bg=c.createLinearGradient(-w/2,0,w/2,0);
 for(const [x,color]of [[0,'#10161600'],[.06,'#101616f5'],[.94,'#101616f5'],[1,'#10161600']])bg.addColorStop(x,color);
 c.fillStyle=bg;c.fillRect(-w/2,-h/2,w,h);
 let x=-length/2;
 fields.forEach(([text,color],i)=>{
  if(i===2){c.fillStyle='#b59563';c.fillRect(x+gap/2,-size/2,1,size);x+=gap;}
  c.fillStyle=color;c.fillText(text,x,1);x+=widths[i]+gap;
 });
 c.restore();
}

// Only recorded areas, strike points and visible recipients are passed here.
// These are announcing effects, not an alternative simulation of the order.
export function drawOrderField(fx,e,cell,p){
 if(fx.reduced||fx.mode==='clear'||p<.52||p>=1)return;
 const c=fx.ctx,q=clamp((p-.52)/.48),fade=Math.min(1,(1-p)*5);
 const style=orderStyle(e.key);
 if(style)return drawOrderImpact(fx,e,style,cell,q);
 c.save();
 // Formation ground marks belong to the recorded emplacement, not every troop.
 if(e.key==='zhuge-eight'&&e.point){
  const pos=fx.point(e.point.x,e.point.y),r=cell*(e.scope?.radius||2);
  for(let i=0;i<8;i++){const a=i*TAU/8;fx.line(pos.x+Math.cos(a)*r*.78,pos.y+Math.sin(a)*r*.78,pos.x+Math.cos(a)*r*.92,pos.y+Math.sin(a)*r*.92,'#b7a989',2,fade*.3);}
 }
 for(const [i,strike]of (e.strikes||[]).entries()){
  const t=clamp((q-i*.025)/.68);if(t<=0||t>=1)continue;
  const pos=fx.point(strike.point.x,strike.point.y),a=Math.sin(t*Math.PI);
  c.globalAlpha=a*.7;c.strokeStyle='#d4dce0';c.lineWidth=2;
  c.beginPath();c.moveTo(pos.x-cell*.15,pos.y-cell*1.9);c.lineTo(pos.x+cell*.12,pos.y-cell*1.1);c.lineTo(pos.x-cell*.17,pos.y-cell*.65);c.lineTo(pos.x,pos.y);c.stroke();
  if(t<.5)fx.glow(pos.x,pos.y-cell*.15,cell*.28,'#d8b084',a*.2);
 }
 // Persistent protection, fire and control come from each body's actual state.
 c.restore();
}
