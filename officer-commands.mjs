import {hexDistance} from './hex-grid.mjs';
import {canStrikeFrom,isTargetable} from './engagement.mjs';
import {unitAttributes} from './unit-stats.mjs';
import {unitTactics,hasStatus,intentSupportNeed,setStatus} from './tactics.mjs';
import {tacticUsesLeft} from './tactic-tempo.mjs';
import {bondBlocksEffect} from './bonds.mjs';

export const personalOrder=key=>['fireSignal','sowDiscord','holdFirm','shareIntent'].includes(key);
const controls=['stun','confuse','seal'];
const remaining=u=>unitTactics(u).filter(t=>t.threshold>0&&tacticUsesLeft(u,t)>0);
const scaled=(p,n)=>Math.round(n*p.power);
export function orderSummary(p){
 switch(p.key){
  case 'fireSignal':return '燃击 '+p.duration+' 回合，射程内有火势时延长 2 回合';
  case 'sowDiscord':return '削减 '+scaled(p,4)+' 至 '+scaled(p,12)+' 战意，至多两队';
  case 'holdFirm':return '减伤 35% 持续 '+p.duration+' 回合，解控后减伤 50% 并坚定 '+scaled(p,4)+' 回合';
  case 'shareIntent':return '转出至多 '+scaled(p,30)+' 战意，支援至多两队';
 }
}

// Preview, AI placement and execution all use the same immutable pre-cast plan.
export function orderPlan(b,p,units,side,{ai=false}={}){
 if(!p||!units.length)return [];
 const enemies=b.sides[1-side].units.filter(e=>e.status==='active'&&e.hp>0&&isTargetable(b,e));
 if(p.key==='fireSignal'){
  const plan=units.map(u=>{
   const {range,minRange}=unitAttributes(u,b);
   const shots=enemies.filter(e=>hexDistance(u,e)>=(minRange||1)&&hexDistance(u,e)<=range&&canStrikeFrom(b,u,e));
   return {u,ready:shots.length>0,steps:p.duration+(shots.some(e=>hasStatus(b,e,'burn'))?2:0)};
  });
  return ai&&!plan.some(r=>r.ready)?[]:plan;
 }
 if(p.key==='holdFirm'){
  const plan=units.map(u=>{
   const remove=controls.filter(k=>hasStatus(b,u,k));
   return {u,remove,steps:remove.length?scaled(p,4):p.duration};
  });
  return plan.some(r=>r.remove.length||enemies.some(e=>hexDistance(e,r.u)===1))?plan:[];
 }
 if(p.key==='sowDiscord'){
  return units.filter(u=>u.intent>0&&remaining(u).length&&!hasStatus(b,u,'magicImmune')&&!bondBlocksEffect(b,u,p))
   .map(u=>{
    const gap=u.intent-Math.min(u.intent,...units.filter(v=>hexDistance(v,u)===1).map(v=>v.intent));
    return {u,gap,delta:-Math.min(u.intent,scaled(p,12),scaled(p,4)+gap)};
   }).sort((a,c)=>c.gap-a.gap||c.u.intent-a.u.intent||a.u.id.localeCompare(c.u.id)).slice(0,2);
 }
 if(p.key!=='shareIntent')return [];
 const candidates=units.filter(u=>!u.withdrawing&&!u.disengage&&!u.tacticAim&&!u.movementAim).map(u=>{
  const skills=remaining(u);
  return {u,surplus:u.intent-Math.max(0,...skills.map(t=>t.threshold)),gap:intentSupportNeed(u,skills)};
 });
 const donor=candidates.filter(a=>a.surplus>0).sort((a,c)=>c.surplus-a.surplus||a.u.id.localeCompare(c.u.id))[0];
 if(!donor)return [];
 let budget=Math.min(donor.surplus,scaled(p,30));
 const plan=[];
 for(const {u,gap} of candidates.filter(r=>Number.isFinite(r.gap)).sort((a,c)=>a.gap-c.gap||a.u.id.localeCompare(c.u.id))){
  if(!budget||plan.length===2||plan.length&&gap>budget)break;
  const delta=Math.min(gap,budget);plan.push({u,delta});budget-=delta;
 }
 return plan.length?[{u:donor.u,delta:-plan.reduce((n,r)=>n+r.delta,0)},...plan]:[];
}
export function applyOrder(b,p,design,plan,notify){
 for(const {u,steps,delta,remove} of plan){
  const source={sourceId:p.id,sourceName:p.name,sourceSkillName:design.name,sourceCommand:p.key,castTick:b.tick,duration:steps};
  if(delta!=null){u.intent+=delta;notify(u,'战意 '+(delta>0?'+':'')+delta);continue;}
  if(p.key==='fireSignal'){
   if((u.statuses.burningAttack?.until||0)<b.tick+steps+1)
    setStatus(b,u,'burningAttack',steps,{...source,rate:6/280+.04,powerStat:'strategyPower'});
   notify(u,'燃击 '+steps+' 回合');
  }else{
   for(const key of remove)delete u.statuses[key];
   const percent=remove.length?50:35;
   setStatus(b,u,'ward',steps,{...source,percent});
   if(remove.length)setStatus(b,u,'resolve',steps,source);
   notify(u,(remove.length?'解控并坚定，':'')+'减伤 '+percent+'%');
  }
 }
}
export function validOrderStatus(b,key,v,p,design){
 if(!p||v.sourceSkillName!==design.name||!Number.isInteger(v.castTick)||v.castTick<0||v.castTick>b.tick||v.until!==v.castTick+v.duration+1)return false;
 if(p.key==='fireSignal')return key==='burningAttack'&&v.powerStat==='strategyPower'&&v.rate===6/280+.04&&[p.duration,p.duration+2].includes(v.duration);
 return p.key==='holdFirm'&&(key==='resolve'&&v.duration===scaled(p,4)||key==='ward'&&(v.percent===35&&v.duration===p.duration||v.percent===50&&v.duration===scaled(p,4)));
}
