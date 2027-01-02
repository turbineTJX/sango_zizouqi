import {timeLeft} from './skill-time.mjs';
import {roundResult,integerText,attributeScale} from './number-rules.mjs';
import {STATUS_DEFINITIONS,ARMY_STATUS_DEFINITIONS} from './data/design/battle-statuses.mjs';
import {STRATAGEMS,stratagemEffectText} from './stratagems.mjs';
import {ATTACK_ORBS,attackOrbDescription} from './attack-orbs.mjs';
import {COMBAT} from './combat-rules.mjs';
import {unitAttributes,ATTRIBUTE_LABELS} from './unit-stats.mjs';
import {passiveDamageTaken} from './passives.mjs';
import {fireTerrainFactor} from './terrain-rules.mjs';
import {hasStatus,shieldLayers,shieldAmount} from './tactics.mjs';
import {bondBlocksEffect} from './bonds.mjs';
import {effectiveStatus} from './battle-status-rules.mjs';

const entry=(name,icon,tone,priority,description)=>({name,icon,tone,priority,description});
export function statusDescription(key,state={}){
  if(key==='attackOrb')return attackOrbDescription(state.skillId);
  const factor=state.potency??1,p=n=>roundResult(state.fraction!==undefined&&['powerDown','weaken','armorBreak','disciplineDown'].includes(key)?state.fraction*100:n*factor);
  const dynamic={
    hunger:`攻击、武技威力、谋略威力与营务威力降低 ${Math.round((state.fraction??0)*100)}%；按事件期限结束，无法镇静`,
    despair:`持续流失战意`,intentSuppression:`攻击与受击战意获取减少 ${integerText((state.fraction??.3)*100)}%`,decoy:`幻象耐久 ${state.hp??0}，承受200%伤害；不能攻击、不占上场名额`,
    attackHaste:`普攻间隔缩短 ${integerText((state.fraction??.2)*100)}%`,longRange:`远程普攻最大射程 +${state.amount??1}`,shortRange:`远程普攻最大射程 −${state.amount??1}`,
    powerDown:`武技威力与谋略威力降低 ${p(20)}%；可整军解除`,armorBreak:`防御降低 ${p(20)}%`,weaken:`攻击降低 ${p(20)}%`,valor:`攻击提高 ${p(25)}%`,
    disciplineDown:`军纪降低 ${p(20)}%，削弱谋略抗性与控制时长减免；可整军解除`,
    phalanx:`减伤 ${p(30)}%，停止移动并免疫击退`,anchored:`停止移动，普攻最大射程 +1`,
    bulwark:`防御 +${p(30)}%、军纪 +${p(20)}%，移动减半`,camp:`防御提高 ${p(25)}%`,
    nexus:`谋略威力与军纪提高 ${p(20)}%`,emplaced:`攻击 +${p(20)}%、普攻与投石射程 +1，停止移动`,
    attackSlow:`普攻间隔增加 ${integerText((state.fraction??.25)*100)}%`,
    plague:`持续损失兵力，受到救治降低 ${p(50)}%；可救护解除`,
    ward:`减少所受直接伤害 ${integerText(state.percent??0)}%`,
  };
  return (dynamic[key]||STATUS_DISPLAY[key]?.description||'')+(state.sourceBond?'；羁绊满足条件时一次施加，可驱散':'');
}
export const STATUS_DISPLAY=STATUS_DEFINITIONS;
// One mark per status ID. Family names in the design table are not unique.
const effectMarks={
  anchored:'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM12 8v13M7 10h10M3 15q9 12 18 0m-18 4v-4h4m10 0h4v4',
  armorBreak:'M9 3 3 6v6q0 5 8 10l3-9H9l6-11 6 4v6q0 4-5 7',
  attackHaste:'M2 7h6m-6 5h4m-4 5h3M6 21 18 4l4-1-1 5L6 21ZM6 14l7 6',
  attackOrb:'M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM12 2v4m0 12v4M2 12h4m12 0h4M9 12h6m-3-3v6',
  attackSlow:'M3 3h12M3 21h12M5 3v5l8 8v5M13 3v5l-8 8v5M19 6v12m-3-3 3 3 3-3',
  blockadeUntil:'M3 20 9 4m6 0 6 16M3 10h18v5H3ZM7 15l3-5m3 5 3-5',
  bulwark:'M2 6h5V3h3v3h4V3h3v3h5v7l-10 9L2 13ZM7 12h10M12 9v7',
  burn:'M13 2c1 6 6 7 6 13a7 7 0 0 1-14 0c0-3 1-5 4-8 0 5 2 6 3 3 1-3 1-5 1-8Z',
  burningAttack:'M3 21 17 7l4-1-1 4L6 21M3 14l7 7M6 10Q2 7 9 2q-1 3 2 5l-2 3',
  camp:'M2 20 12 4l10 16ZM8 20l4-7 4 7M12 4V2h6',
  confuse:'M5 7c1-6 14-6 14 2 0 7-13 8-13 2 0-4 8-4 8 0 0 2-2 3-3 3M12 18v3',
  decoy:'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-2a6 6 0 0 1 12 0v2M15 5q5 0 3 5l-2 2v2m0 3v.1',
  despair:'M12 21 4 13C-1 7 6 1 12 7c6-6 13 0 8 6ZM12 7l-2 5h4l-2 5',
  disarm:'M3 3l18 18M6 14l-3 3m1-6 8 8m-4-3-5 5M11 8l6-6h5v5l-6 6',
  disciplineDown:'M5 22V3l7 2-2 4 4 1-2 4-7-1M16 5l5 1v9l-6-1M12 18l4 4 5-5',
  disrupted:'M3 4h6v6H3ZM3 15h6v6H3ZM16 14l5 3-3 5-5-3ZM14 4l6 6m0-6-6 6',
  emplaced:'M3 13 19 3l3 5L6 17ZM11 14 6 22m7-9 5 9M4 22h16',
  guard:'M10 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-3q0-5 6-5M16 8l6 3v5l-6 6-6-6v-5Z',
  haste:'M3 6l6 6-6 6M12 6l6 6-6 6',
  heavyAttack:'M3 7l4-5 14 10-4 5zM10 12 4 21M13 21h9',
  hunger:'M3 3l18 18M12 21v-6M12 9c-3-3-2-6 0-8 2 2 3 5 0 8Zm3 2c0-3 2-5 5-5 0 3-2 5-5 5Zm-4 6c-4 0-7-2-7-6 4 0 7 3 7 6Z',
  insight:'M2 13Q12-1 22 13 12 27 2 13ZM15 13a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM12 2v2M4 4l2 2m12 0 2-2',
  intentSuppression:'M2 4h20M6 8l6 6 6-6M6 15l6 6 6-6',
  invincible:'M12 2 3 6v6q0 5 9 10 9-5 9-10V6ZM12 6l1.5 4L17 11.5 13.5 13 12 17l-1.5-4L7 11.5l3.5-1.5Z',
  link:'M9 15l6-6M7 10l-4 4a5 5 0 0 0 7 7l4-4M10 7l4-4a5 5 0 0 1 7 7l-4 4',
  longRange:'M2 12h20l-5-5m5 5-5 5M7 7l5 5-5 5M2 7l5 5-5 5',
  magicImmune:'M3 3l18 18M13 3l-3 5m-3 4-3 3h7l-1 6 4-5m4-4 2-3h-7l1-6',
  nexus:'M12 7l5 5-5 5-5-5zM12 2v5m0 10v5M2 12h5m10 0h5M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  phalanx:'M2 5h6v9l-3 3-3-3ZM16 5h6v9l-3 3-3-3ZM9 9h6v9l-3 3-3-3Z',
  phase:'M5 4v5m0 6v5M12 4v5m0 6v5M2 12h20l-4-4m4 4-4 4',
  plague:'M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13ZM9 14l6 4m0-4-6 4',
  powerDown:'M3 14 14 3h4v4L7 18M3 11l7 7m-8 2 3-3M17 12v10m-4-4 4 4 4-4',
  pursuit:'M3 6l6 6-6 6M10 6l6 6-6 6M21 4v16',
  rapidAdvance:'M3 8h11a3 3 0 1 0-3-3M3 12h16a2 2 0 1 0-2-2M5 16h9a3 3 0 1 1-3 3',
  regrowth:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  resolve:'M12 2 3 12l9 10 9-10ZM12 7v10M8 12h8',
  riposte:'M4 4l16 16M4 4h7M4 4v7M3 20l6-6m6-6 5-5m-6 1 6 6',
  root:'M12 2v12M6 5l6 6 6-6M3 14h18M12 14l-6 7m6-7 6 7m-6-7v8',
  seal:'M5 10h14v11H5ZM8 10V6a4 4 0 0 1 8 0v4M12 14v3',
  shield:'M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6ZM8 12l3 3 5-6',
  shortRange:'M2 5v14M22 5v14M4 12h6l-3-3m3 3-3 3M20 12h-6l3-3m-3 3 3 3',
  slow:'M5 2h14M5 22h14M7 2v5l10 10v5M17 2v5L7 17v5',
  stasis:'M3 12 12 3l9 9-9 9ZM10 10v4m4-4v4',
  stasisLock:'M10 20a9 9 0 1 1 10-10M11 6v5l-4 3M13 16h9v6h-9ZM15 16v-2a2.5 2.5 0 1 1 5 0v2',
  stealth:'M3 3l18 18M2 12q2-4 5-5m3-1q7-2 12 6l-3 4m-3 2Q7 21 2 12M9 9a4 4 0 0 0 6 6',
  strategyAttack:'M12 21 2 7q10-9 20 0ZM12 21 8 5m4 16 4-16M6 13q6-5 12 0',
  stun:'M12 2l2 7 7 1-6 4 2 7-5-4-6 4 2-7-6-4 7-1Z',
  taunt:'M3 4h18v13H10l-5 4v-4H3ZM12 7v4m0 3v.1',
  valor:'M3 20 15 8l1-5 5-1-1 5-5 1M3 13l8 8M3 8l4-5 4 5M7 3v9',
  ward:'M12 2 3 6v6q0 5 9 10 9-5 9-10V6ZM8 11h8',
  weaken:'M3 6l5 5 4-3 4 7 5 4M14 19h7v-7',
};
export const statusIconNames=Object.freeze(Object.keys(effectMarks));
export function statusIcon(key){
  return `<svg class="status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${Object.hasOwn(effectMarks,key) ? effectMarks[key] : 'M9 8a3 3 0 1 1 5 2l-2 2v2m0 4v.1'}"/></svg>`;
}
// until is exclusive. A newly applied N-step status expires after N future ticks.
export function statusRemaining(until,tick){return Math.max(0,until-tick-1);}
export function statusTimeLabel(until,tick){
  const steps=statusRemaining(until,tick);
  return timeLeft(steps);
}
export function visibleStatuses(b,u){
  const statuses=Object.entries(u.statuses||{}).filter(([key])=>hasStatus(b,u,key)).map(([key,stored])=>{const s=effectiveStatus(b,u,key)||stored;return ({key,...STATUS_DISPLAY[key],description:statusDescription(key,s),state:key==='shield'?{...s,amount:shieldAmount(b,u),layers:shieldLayers(b,u)}:s,...(key==='heavyAttack'?{remaining:s.charges,time:'剩余 '+s.charges+' 次物理主动普攻'}:key==='attackOrb'?{remaining:s.charges,time:'剩余 '+s.charges+' 次部队普攻 · 不随时间消耗'}:{remaining:statusRemaining(s.until,b.tick),time:statusTimeLabel(s.until,b.tick)})});});
  return statuses.sort((a,c)=>a.priority-c.priority);
}

export const ARMY_STATUS_DISPLAY=Object.fromEntries(Object.entries(ARMY_STATUS_DEFINITIONS).map(([key,s])=>[key,[s.name,s.description]]));
export function statusSources(b,s){
  if(s.key==='hunger'&&s.state.sourceEvent===undefined)return ['军团补给'];
  if(s.army)return ['军略「'+(s.state.sourceSkillName||s.name)+'」'];
  if(s.key==='shield')return (s.state.layers||[]).filter(l=>l.until>b.tick&&l.amount>0).map(l=>l.label);
  const origins=s.state.sources?.length?s.state.sources:s.state.origins?.length?s.state.origins:[s.state];
  return [...new Set(origins.map(o=>{
    const actor=o.sourceName||b.sides?.flatMap(side=>side.units||[]).find(u=>u.id===o.sourceId)?.name;
    const source=(actor||'')+(o.sourceSkillName?'「'+o.sourceSkillName+'」':'');
    return [source,s.state.sourceNote].filter(Boolean).join('，')||'来源不明';
  }))];
}
export function inspectionStatuses(b,u){
  const personal=visibleStatuses(b,u);
  const army=Object.entries(ARMY_STATUS_DISPLAY).filter(([key])=>b.sides?.[u.side]?.[key]>b.tick&&!(['blockadeUntil'].includes(key)&&bondBlocksEffect(b,u,b.sides[u.side].stratagemEffects?.[key]))).map(([key,[name,description]])=>{
    const source=b.sides[u.side].stratagemEffects?.[key];
    return {key,name,description:source?stratagemEffectText(source):description,army:true,tone:['blockadeUntil'].includes(key)?'debuff':'buff',state:{until:b.sides[u.side][key],sourceSkillName:source?STRATAGEMS[source.key].name:undefined},remaining:statusRemaining(b.sides[u.side][key],b.tick),time:statusTimeLabel(b.sides[u.side][key],b.tick)};
  });
  return [...personal,...army].map(s=>({...s,sources:statusSources(b,s)}));
}
// Compare derived values while holding troops, terrain and all other effects constant.
// This is a marginal contribution, not an additive breakdown of multiplicative buffs.
export function statusAttributeChanges(b,u,s){
  const without={...u,statuses:{...u.statuses}},sides=b.sides.map(side=>({...side,units:(side.units||[]).map(v=>v.id===u.id?without:v)}));
  if(s.dynamic)return [];
  else if(s.army)delete sides[u.side][s.key];
  else if(s.key==='hunger'){without.supplyPenalty=0;delete without.statuses.hunger;}
  else delete without.statuses[s.key];
  const before=unitAttributes(without,{...b,sides}),after=unitAttributes(u,b);
  const labels={...ATTRIBUTE_LABELS,attackInterval:'普攻间隔',damageReduction:'直接减伤',controlResistance:'控制时长减免'};
  return Object.entries(labels).flatMap(([key,name])=>{
    const scale=['damageReduction','controlResistance'].includes(key)?100:key==='attackInterval'?COMBAT.stepMs:attributeScale(key);
    const delta=(after[key]-before[key])*scale;
    return Math.abs(delta)>1e-8?[{key,name,before:before[key]*scale,after:after[key]*scale,delta,unit:['damageReduction','controlResistance'].includes(key)?'百分点':key==='attackInterval'?'毫秒':key==='range'?'格':scale===100?'%':''}]:[];
  });
}
export function statusAmounts(b,u,s){
  const rows=[],v=s.state;
  if(s.key==='heavyAttack')rows.push(['剩余重击',v.charges+' 次物理主动普攻']);
  if(s.key==='attackOrb'){
    const stats=unitAttributes(u,b),profile=ATTACK_ORBS[v.skillId];
    rows.push(['剩余次数',v.charges+' 次（普攻命中敌方部队时消耗）']);
    rows.push(v.skillId==='curse'?['强化普攻基数',integerText(stats.strategyPower)+' 谋略威力，替代原普攻']:['每次附加基数',integerText(stats.martialPower*profile.bonus)+' 武技威力，再按目标抗性、地形等结算']);
  }
  if(['burn','burn','plague'].includes(s.key)){
    const amount=Math.round(v.amount*passiveDamageTaken(b,u,'dot')*(s.key==='plague'?1:fireTerrainFactor(b,u)));
    rows.push(['单次伤害',`${amount} 人（护盾吸收前）`]);
  }
  if(s.key==='regrowth')rows.push(['单次救治上限',`${Math.round(v.amount*(hasStatus(b,u,'plague')?1-.5*(u.statuses.plague.potency??1):1))} 人（受现有伤兵限制）`]);
  if(v.stacks!==undefined)rows.push(['叠层',`${v.stacks} / 3`]);
  if(v.hits!==undefined)rows.push(['剩余抵挡次数',`${v.hits} 次`]);
  if(s.key==='shield')for(const l of v.layers||[])if(l.until>b.tick&&l.amount>0)rows.push([l.label,`${l.amount} · ${statusTimeLabel(l.until,b.tick)}`]);
  return rows;
}
