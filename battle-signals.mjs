import {hidden,statusOn} from './battle-status-rules.mjs';
import {inspectionStatuses} from './status-display.mjs';
import {isAreaStratagem,stratagemAreaContains} from './stratagem-area.mjs';
import {STRATAGEMS} from './engine.mjs';
import {drawTroopStatuses} from './battle-unit-motion.mjs';
import {drawFeaturedBanner,drawBattleAtmosphere,drawOrderField} from './battle-cinematic.mjs';
import {orderStyle} from './battle-order-art.mjs';

const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const THEMES={offense:['#ffdc80','#dc9a3f'],support:['#9cebcf','#45baaa'],control:['#e9b4ff','#ae69d3']};
const rank=s=>s.priority??(s.tone==='debuff'?10:22);
export function battlefieldStatuses(b,u){
 return inspectionStatuses(b,u).filter(s=>s.tone!=='neutral'&&!['blockadeUntil'].includes(s.key)).sort((a,b)=>rank(a)-rank(b));
}
// A unit inside the footprint may be immune, at full health or already
// protected. Snapshot the actual application before the next render/tick.
function receivedOrder(b,u,last,definition,added){
 const {key,tick,source}=last,states=u.statuses||{};
 const matches=s=>(s?.sources||[s]).some(v=>v?.sourceCommand===key&&v.castTick===tick&&v.sourceId===source?.id);
 switch(key){
  case 'fortify':return states.shield?.layers?.some(layer=>matches(layer)&&layer.amount>0);
  case 'swift':return matches(states.rapidAdvance);
  case 'disrupt':return matches(states.stun);
  case 'heal':return added.some(e=>e.from===source?.id&&e.to===u.id&&e.label==='救治伤兵'&&!e.ongoing&&e.healing>0);
  // When a weaker fire stacks the stronger origin keeps credit for damage.
  case 'zhou-redcliffs':return statusOn(b,u,'burn')&&states.burn.until>=tick+source.duration+1&&
   states.burn.origins?.some(o=>o.sourceSkillName===definition.name&&o.sourceName===source.name);
  default:return true;
 }
}
// A separate presentation channel: military orders never enter the tactic queue.
export class BattleSignals {
 constructor(){this.id=null;this.units=[];this.orders=[];this.serials=[0,0];this.intentSignals=[];this.effectBatch=null;this.effectCount=0;}
 update(b,clock){
  const fresh=this.id!==b.id;
  if(fresh){this.id=b.id;this.orders=[];this.intentSignals=[];this.effectBatch=null;this.effectCount=0;this.serials=[b.commandSerial||0,b.enemyCommand?.commandSerial||0];}
  const all=b.sides.flatMap(s=>s.units),unseen=new Set(all.filter(u=>u.status!=='active'||u.side===1&&hidden(b,u)).map(u=>u.id));
  this.units=all.filter(u=>!unseen.has(u.id)).map(u=>({id:u.id,x:u.x,y:u.y,side:u.side,type:u.type,statuses:battlefieldStatuses(b,u)}));
  const effects=b.effects||[],batch=b.id+':'+b.tick;
  if(batch!==this.effectBatch){this.effectBatch=batch;this.effectCount=0;}
  const added=effects.slice(this.effectCount);
  for(const e of added)if(!(fresh&&e.journaled)&&!unseen.has(e.to)&&(e.intentDrained>0||e.intentDenied>0)){
   this.intentSignals.push({id:e.to,x:e.x,y:e.y,denied:!!e.intentDenied,start:clock});
  }
  this.effectCount=effects.length;this.intentSignals=this.intentSignals.filter(e=>!unseen.has(e.id)).slice(-24);
  for(const side of [0,1]){
   const resource=side?b.enemyCommand:b,last=resource?.lastCommand,serial=resource?.commandSerial||0;
   if(!fresh&&last&&serial!==this.serials[side]&&STRATAGEMS[last.key]){
    const definition=STRATAGEMS[last.key],targetSide=definition.side===2?2:definition.side===0?side:1-side;
    const event=b.sides[side].stratagemEvents?.find(e=>e.key===last.key&&e.castTick===last.tick),ids=event?.key==='reinforce'?event.units:event?.key==='storm'?event.strikes.flatMap(s=>s.hits.map(h=>h.id)):null;
    const targets=all.filter(u=>!unseen.has(u.id)&&(targetSide===2||u.side===targetSide)&&(!ids||ids.includes(u.id))&&
     (!isAreaStratagem(definition)||stratagemAreaContains(definition,last.target,u))&&receivedOrder(b,u,last,definition,added))
     .map(u=>({id:u.id,x:u.x,y:u.y}));
    const source=last.source&&b.sides[side].units.find(u=>u.id===last.source.id);
    const visibleSource=source&&(side===0||!hidden(b,source))?{id:last.source.id,name:last.source.name}:null;
    this.orders.push({key:last.key,side,targetSide,name:definition.name,group:definition.group,targets,
     source:visibleSource,scope:definition.scope?{...definition.scope}:null,point:last.target?{...last.target}:null,
     strikes:event?.key==='storm'?event.strikes.map(s=>({point:{...s.point}})):[],
     start:clock,duration:1800,serial});
   }
   this.serials[side]=serial;
  }
  this.orders=this.orders.slice(-4);
 }
 draw(fx,cell){
  this.orders=this.orders.filter(e=>fx.clock-e.start<e.duration);
  const c=fx.ctx,t=fx.reduced?0:fx.clock/1000;
  // The feedback canvas sits above the UI. Cut the portraits out of this
  // layer only, so a rear rank's flames cannot light a neighbour's face.
  c.save();
  if(fx.captionPositions?.size&&this.units.some(u=>u.statuses.length)){
   c.beginPath();c.rect(0,0,fx.width,fx.height);
   for(const {x,y,portraitWidth} of fx.captionPositions.values()){
    if(!portraitWidth)continue;
    const r=portraitWidth/2;
    c.moveTo(x+portraitWidth,y+r);c.arc(x+r,y+r,r,0,Math.PI*2);
   }
   c.clip('evenodd');
  }
  for(const u of this.units){
   if(!u.statuses.length)continue;
   const visual=fx.unitPosition?.(u.id),point=visual?{x:visual.x*fx.width,y:visual.y*fx.height}:fx.point(u.x,u.y);
   this.drawUnit(fx,u,point,cell,t);
  }
  c.restore();
  this.intentSignals=this.intentSignals.filter(e=>fx.clock-e.start<1100);
  if(!fx.paused)for(const e of this.intentSignals){const p=fx.point(e.x,e.y),age=(fx.clock-e.start)/1100,y=p.y+cell*.42+age*cell*.12;c.save();c.strokeStyle='#62b5ff';c.lineWidth=2;c.globalAlpha=1-age;
   for(const offset of [-5,2]){c.beginPath();c.moveTo(p.x-5,y+offset);c.lineTo(p.x,y+offset+4);c.lineTo(p.x+5,y+offset);c.stroke();}
   if(fx.focusedUnit===e.id)fx.label(e.denied?'战意获取受阻':'战意削减',p.x,y+14,'#80b2c7',1-age,10);c.restore();}
  c.globalAlpha=1;
 }
 drawOrders(fx,cell){for(const order of this.orders)this.drawOrder(fx,order,cell);}
 drawUnit(fx,u,p,cell,t){drawTroopStatuses(fx,u,p,cell,t);}

 drawOrder(fx,e,cell){
  if(fx.clock<e.start)return;
  const style=orderStyle(e.key);
  const c=fx.ctx,p=clamp((fx.clock-e.start)/e.duration),fade=Math.min(1,(1-p)*4),[color,accent]=style?.colors||THEMES[e.group]||THEMES.support,stage=fx.canvas.parentElement?.parentElement;
  const width=Math.min(fx.width,stage?.clientWidth||fx.width),offset=stage?.scrollLeft||0;
  if(fx.mode==='full'&&!fx.reduced){
   drawBattleAtmosphere(fx,p,color);
   drawOrderField(fx,e,cell,p);
   drawFeaturedBanner(fx,{id:e.source?.id,name:e.source?.name,title:e.name,side:e.side,kind:'军略',orderKey:e.key,color,accent},p);
   return;
  }
  c.save();
  // A compact command flag remains visible even when issued during pause.
  const bandW=Math.min(width-16,320),bandH=44,left=offset+(width-bandW)/2,top=8;
  c.globalAlpha=fade;c.fillStyle=e.side?'#382333f5':'#132e34f5';c.beginPath();c.moveTo(left,top);c.lineTo(left+bandW,top);c.lineTo(left+bandW-12,top+bandH);c.lineTo(left,top+bandH);c.closePath();c.fill();
  c.strokeStyle=color;c.lineWidth=2;c.stroke();c.fillStyle=accent;c.fillRect(left,top,5,bandH);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.font='700 14px "Sango Serif",serif';c.fillText('令',left+22,top+22);
  c.textAlign='left';c.font='600 11px "Sango Serif",serif';c.fillText(`${e.side?'敌军':'我军'}军略`,left+42,top+12);
  c.font='14px "Microsoft YaHei",sans-serif';c.fillStyle='#e3d4b5';c.fillText(e.name,left+42,top+30);
  c.restore();
 }
}
