import {LEAD_TYPES,LEAD_OFFICERS,LEAD_RULES} from './data/design/field-leads.mjs';
import {officerTemplate,scenarioOfficers} from './officer-catalog.mjs';
import {fieldUnits,inOrder,rank,controlBlocked,mirrorControlDuration,healLimit,opponent,ready} from './field-rules.mjs';
import {traitImmune} from './trait-mechanics.mjs';
import {bondBlocksEffect} from './bond-state.mjs';
import {battleWounded,COMBAT} from './combat-rules.mjs';
import {hasStatus,shieldAmount,setStatus} from './battle-status-effects.mjs';
import {hidden} from './battle-status-rules.mjs';
import {combatFamily} from './troop-equipment.mjs';
import {isTargetable} from './engagement.mjs';
import {hexDistance} from './hex-grid.mjs';
import {appendBattleLog} from './battle-log.mjs';
import {adjustedIntentLoss} from './passives.mjs';

const leads=new Map();
for(const [kind,rows] of Object.entries(LEAD_OFFICERS))for(const [id,name,variant] of rows){
 if(!LEAD_TYPES[kind]||leads.has(id))throw Error('点将配置重复或无效 '+id);
 leads.set(id,{kind,name,...LEAD_TYPES[kind],...variant});
}
// A battle rule for the historical roster, shared by both sides even when the
// other army consists entirely of the corresponding Three Kingdoms officers.
export function supportsLeads(b){
 return scenarioOfficers.length>0&&b.sides.some(s=>s.units.some(u=>u.id?.startsWith('s11-')&&officerTemplate(u.id)));
}
export function officerLead(id){
 if(!id?.startsWith('s11-'))return leads.get(id);
 const profile=officerTemplate(id);
 return profile&&leads.get(profile.counterpart??Number(id.slice(4))+profile.name);
}
export function leadWindow(b,side=0){
 const history=b.sides[side].field?.leads||[],last=history.at(-1);
 return {history,left:LEAD_RULES.limit-history.length,wait:Math.max(0,(last?last.tick+LEAD_RULES.interval:LEAD_RULES.first)-b.tick)};
}
const pct=u=>u.hp/u.initial;
const disabled=(b,u)=>hasStatus(b,u,'stun')||hasStatus(b,u,'confuse');
const reasonFor=(b,u,window)=>{
 if(b.result)return '战斗已结束';
 if(!b.deploymentLocked||b.reinforcementCouncil)return '军议中';
 if(b.sides[u.side].retreat)return '全军撤退中';
 if(window.history.some(e=>e.id===u.id))return '本场已领战';
 if(!window.left)return '本场次数已用完';
 if(window.wait)return '再等 '+window.wait+' 回合';
 if(u.withdrawing||u.disengage)return '撤离中';
 if(!ready(b,u)||opponent(b,u))return '受控、避战或单挑中';
 if(hidden(b,u))return '显形后可领战';
 return '';
};

function effectFor(b,actor,t,d){
 const {kind}=d;
 if(d.enemy){
  if(!isTargetable(b,t,actor)||bondBlocksEffect(b,t,actor))return;
  const status={breach:'armorBreak',disrupt:'stun',fire:'burn'}[kind];
  if(status&&(hasStatus(b,t,'magicImmune')||traitImmune(t,status)))return;
  if((kind==='breach'||kind==='disrupt')&&rank(b,t.side,'bondMirror')===4)return;
  if(kind==='disrupt'){
   if(controlBlocked(b,t)||hasStatus(b,t,'resolve')||disabled(b,t))return;
   return {priority:t.tacticAim?1000:t.intent,steps:mirrorControlDuration(d.steps,rank(b,t.side,'bondMirror')),interrupt:!!t.tacticAim};
  }
  if(kind==='breach'){
   const strip=Math.min(shieldAmount(b,t),Math.round(t.initial*d.strip));
   const surrounded=d.encircle&&fieldUnits(b,actor.side).filter(u=>!hidden(b,u)&&hexDistance(t,u)===1).length>=2;
   const drain=surrounded?Math.min(t.intent,adjustedIntentLoss(t,d.encircle,actor)):0;
   if(!strip&&!drain&&hasStatus(b,t,'armorBreak'))return;
   return {priority:strip,strip,drain};
  }
  if(kind==='drain'){
   const amount=Math.min(t.intent,adjustedIntentLoss(t,d.intent,actor));
   if(amount)return {priority:t.intent,drain:amount};
   return;
  }
  const fire=Math.max(1,Math.round(t.initial*d.burn)),old=hasStatus(b,t,'burn')?t.statuses.burn:null;
  if(old?.stacks>=3&&old.baseAmount>=fire&&old.until>=b.tick+d.steps+1)return;
  return {priority:t.hp,fire,fireTotal:Math.max(old?.baseAmount||0,fire)*Math.min(3,(old?.stacks||0)+1)};
 }
 if(hidden(b,t))return;
 if(kind==='rescue'){
  const budget=Math.min(battleWounded(t),Math.round(t.initial*d.heal),t.maxHp-t.hp),heal=healLimit(b,t,budget);
  if(heal)return {priority:battleWounded(t),budget,heal,extinguish:hasStatus(b,t,'burn')};
  return;
 }
 const advance=kind==='charge'||kind==='volley';
 if(advance&&t!==actor&&!(kind==='charge'?combatFamily(t)==='cavalry':['archer','ship'].includes(combatFamily(t))))return;
 const cleanse=kind==='guard'&&disabled(b,t);
 const hard=kind==='rally'&&pct(t)<=d.threshold;
 const solo=d.solo&&!fieldUnits(b,t.side).some(u=>u!==t&&hexDistance(t,u)===1);
 const protect=kind==='guard'||hard||advance&&d.shield&&(!d.solo||solo);
 const shield=protect?Math.min(t.maxHp-shieldAmount(b,t),Math.round(t.initial*d.shield)):0;
 const intent=Math.min(COMBAT.intentCap-t.intent,(d.intent||0)+(hard?d.bonus:0));
 const reset=advance&&t.cooldown>0;
 if(!intent&&!shield&&!cleanse&&!reset)return;
 const priority=advance?Number(t===actor):kind==='drum'?-t.intent:2*Number(cleanse)-pct(t);
 return {priority,shield,intent,cleanse,reset,solo};
}
export function leadEffectText(e){
 return [e.cleanse?'解控':'',e.shield?(e.solo?'孤骑 ':'')+'护盾 +'+e.shield:'',e.intent?'战意 +'+e.intent:'',e.reset?'普攻就绪':'',
  e.heal?'救回 '+e.heal:'',e.extinguish?'扑火':'',e.strip?'破盾 '+e.strip:'',e.strip!==undefined?'破甲 '+e.d.steps+' 回合':'',
  e.steps?(e.interrupt?'打断 · ':'')+'眩晕 '+e.steps+' 回合':'',e.fire?'基础火势 '+e.fireTotal:'',e.drain?(e.d.encircle?'夹击 ':'')+'战意 −'+e.drain:''].filter(Boolean).join(' · ');
}
function planFor(b,actor,window){
 const d=officerLead(actor.id);
 if(!d)return;
 const reason=reasonFor(b,actor,window);
 const effects=[];
 if(!reason)for(const t of fieldUnits(b,d.enemy?1-actor.side:actor.side)){
  const distance=hexDistance(actor,t);
  if(distance>d.range||t.disengage||opponent(b,t))continue;
  const effect=effectFor(b,actor,t,d);
  if(effect)effects.push({t,d,distance,...effect});
 }
 effects.sort((a,c)=>c.priority-a.priority||a.distance-c.distance||inOrder(a.t,c.t));
 effects.splice(d.limit);
 const gain=Math.min(COMBAT.intentCap-actor.intent,d.kind==='drain'?effects.reduce((n,e)=>n+e.drain,0):effects.length*(d.gainPerHit||0));
 return {actor,d,effects,gain,reason:reason||(effects.length?'':d.enemy?'范围内无可影响的可见敌军':d.kind==='rescue'?'范围内暂无可救伤兵':'范围内暂无可受益友军')};
}
// Derived from the live board each time. The caller never provides recipients or amounts.
export function leadOptions(b,side=0){
 if(!supportsLeads(b))return [];
 const window=leadWindow(b,side);
 return b.sides[side].units.filter(u=>!u.isDecoy&&u.status==='active'&&u.hp>0)
  .map(u=>planFor(b,u,window)).filter(Boolean).sort((a,c)=>Number(!!a.reason)-Number(!!c.reason)||inOrder(a.actor,c.actor));
}
export function automaticLead(b,side){
 if(!supportsLeads(b))return;
 const {left,wait}=leadWindow(b,side);
 if(!left||wait||b.sides[side].retreat)return;
 // Fixed conditions, without looking at enemy reserves, other offers or bond recipes.
 const choices=leadOptions(b,side).filter(p=>!p.reason);
 const urgent=choices.find(p=>p.effects.some(e=>e.interrupt||e.cleanse||e.heal&&pct(e.t)<.5));
 if(urgent)return urgent.actor.id;
 const action=choices.find(p=>p.d.enemy&&p.effects.length>=2)
  ||choices.find(p=>p.effects.length>=2&&['charge','volley','drum'].includes(p.d.kind))
  ||choices.find(p=>p.effects.some(e=>e.shield&&pct(e.t)<.8||e.heal>=.1*e.t.initial));
 return (action??(b.tick>=10?choices[0]:null))?.actor.id;
}
export function resolveLead(b,id,side,api){
 if(!b||![0,1].includes(side))return '无效战场';
 if(!supportsLeads(b))return '本战无血色衣冠武将参战';
 const actor=b.sides[side].units.find(u=>u.id===id&&u.status==='active'&&u.hp>0&&!u.isDecoy);
 const plan=actor&&planFor(b,actor,leadWindow(b,side));
 if(!plan)return '请选择在场的己方名将';
 if(plan.reason)return plan.reason;
 const {d,effects,gain}=plan;
 const origin={sourceId:id,sourceName:actor.name,sourceSkillName:d.name};
 const record={id,tick:b.tick,targets:effects.map(e=>e.t.id)};
 (b.sides[side].field.leads??=[]).push(record);
 for(const e of effects){
  const t=e.t;
  if(e.cleanse){delete t.statuses.stun;delete t.statuses.confuse;}
  if(e.shield)setStatus(b,t,'shield',d.steps,{...origin,source:'lead:'+id,label:d.name,amount:e.shield});
  if(e.intent)api.gain(t,e.intent);
  if(e.reset)t.cooldown=0;
  if(e.heal){api.heal(b,t,e.budget,true,actor,d.name);if(e.extinguish)delete t.statuses.burn;}
  if(e.steps)api.control(t,d.steps,origin);
  if(e.strip!==undefined){
   if(e.strip)api.strip(t,e.strip);
   setStatus(b,t,'armorBreak',d.steps,{...origin,potency:1});
  }
  if(e.fire)setStatus(b,t,'burn',d.steps,{...origin,amount:e.fire});
  if(e.drain)api.lower(t,d.encircle||d.intent,actor,b);
  api.signal(actor,t,d.name,leadEffectText(e),e.heal);
  if(t!==actor&&!e.heal)api.credit(actor,d.enemy?'control':'support',1);
 }
 if(gain)api.gain(actor,gain);
 const detail=effects.map(e=>e.t.name+' '+leadEffectText(e)).join('，')+(gain?'，'+actor.name+'战意 +'+gain:'');
 const title=(side?'敌军':'我军')+'点将 · '+actor.name+'「'+d.name+'」';
 appendBattleLog(b,title+'　'+detail,'command',side,'officer',title+'　'+detail);
 return null;
}
