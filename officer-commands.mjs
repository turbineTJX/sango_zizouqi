import {DAY,dayCount} from './skill-time.mjs';
import {hexDistance} from './hex-grid.mjs';
import {canStrikeFrom,holdsLine,isTargetable} from './engagement.mjs';
import {canFight} from './field-rules.mjs';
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
  case 'fireSignal':return '燃击 '+dayCount(p.duration)+' 天，射程内有火势时延长 1 天';
  case 'sowDiscord':return '削减 '+scaled(p,4)+' 至 '+scaled(p,12)+' 战意，至多两队';
  case 'holdFirm':return '直接减伤 45% 持续 '+dayCount(p.duration)+' 天，被至少两队敌方近战贴住或解控时改为减伤 60% 持续 1 天。解除眩晕、混乱或封技的部队另获坚定 1 天';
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
   return {u,ready:shots.length>0,steps:p.duration+(shots.some(e=>hasStatus(b,e,'burn'))?DAY:0)};
  });
  return ai&&!plan.some(r=>r.ready)?[]:plan;
 }
 if(p.key==='holdFirm'){
  const plan=units.map(u=>{
   const remove=controls.filter(k=>hasStatus(b,u,k));
   const adjacent=enemies.filter(e=>hexDistance(e,u)===1);
   const strong=remove.length>0||adjacent.filter(e=>holdsLine(b,e)&&canFight(b,e,u)).length>=2;
   return {u,remove,contact:adjacent.length>0,percent:strong?60:45,steps:strong?DAY:p.duration};
  });
  return plan.some(r=>r.remove.length||r.contact)?plan:[];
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
 for(const {u,steps,delta,remove,percent} of plan){
  const source={sourceId:p.id,sourceName:p.name,sourceSkillName:design.name,sourceCommand:p.key,castTick:b.tick,duration:steps};
  if(delta!=null){u.intent+=delta;notify(u,'战意 '+(delta>0?'+':'')+delta);continue;}
  if(p.key==='fireSignal'){
   if((u.statuses.burningAttack?.until||0)<b.tick+steps+1)
    setStatus(b,u,'burningAttack',steps,{...source,rate:6/280+.04,powerStat:'strategyPower'});
   notify(u,'燃击 '+dayCount(steps)+' 天');
  }else{
   for(const key of remove)delete u.statuses[key];
   setStatus(b,u,'ward',steps,{...source,percent});
   if(remove.length){
    const duration=DAY;
    setStatus(b,u,'resolve',duration,{...source,duration});
   }
   notify(u,(remove.length?'解控并坚定，':'')+'减伤 '+percent+'%');
  }
 }
}
// A pending pre-balance cast retains its original expiry, including its last-command snapshot.
export const legacyHoldFirmDuration=(p,duration)=>p.key==='holdFirm'&&duration===scaled(p,3);
export function validOrderStatus(b,key,v,p,design){
 if(!p||v.sourceSkillName!==design.name||!Number.isInteger(v.castTick)||v.castTick<0||v.castTick>b.tick||v.until!==v.castTick+v.duration+1)return false;
 if(p.key==='fireSignal')return key==='burningAttack'&&v.powerStat==='strategyPower'&&v.rate===6/280+.04&&[p.duration,p.duration+DAY].includes(v.duration);
 if(p.key!=='holdFirm')return false;
 if(key==='resolve')return v.duration===DAY;
 return key==='ward'&&(v.percent===45&&v.duration===p.duration||v.percent===60&&v.duration===DAY
  ||v.percent===35&&legacyHoldFirmDuration(p,v.duration)||v.percent===50&&v.duration===scaled(p,4));
}
