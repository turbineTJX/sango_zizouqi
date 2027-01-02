import {timeLeft} from './skill-time.mjs';
import {percentText} from './number-rules.mjs';
import {battleBuildings} from './building-rules.mjs';
import {STATUS_DISPLAY, statusRemaining, statusDescription} from './status-display.mjs';
import {CHANCE_EFFECT_NAMES,POWER_RULES} from './tactic-power.mjs';

// Capture only this synchronous cast; later DOT, regeneration and retaliation
// stay separate and are never advertised as damage/healing already delivered.
export function snapshotTactic(b) {
  return new Map(b.sides.flatMap(s=>s.units).map(u=>[u.id, {
    intent:u.intent, x:u.x, y:u.y, statuses:structuredClone(u.statuses), ready:{...u.skillReady},
  }]));
}
export function tacticOutcome(b, caster, before, events, {includeOngoing=false}={}) {
  const hits=events.filter(e=>e.from===caster.id&&(includeOngoing||!e.ongoing)&&!e.combo);
  const traitResults=includeOngoing?[]:events.filter(e=>e.abilityKind==='trait'&&e.outcome).flatMap(e=>e.outcome);
  const units=[...b.sides.flatMap(s=>s.units),...battleBuildings(b)];
  return units.flatMap(u=>{
    const old=before.get(u.id),own=hits.filter(e=>e.to===u.id),changes=[];
    const sum=key=>own.reduce((n,e)=>n+(e[key]||0),0);
    const drained=sum('intentDrained'),intent=old?u.intent-old.intent:null;
    changes.push(...own.filter(e=>e.tacticCooperation||e.tacticUseChange||(e.openingTrigger&&!e.intentDrained)).map(e=>e.text));
    if(old){
      for(const [key,s] of Object.entries(u.statuses)){
        if(s.until<=b.tick || JSON.stringify(s)===JSON.stringify(old.statuses[key]))continue;
        if(old.statuses[key]?.until===s.until && ['illusion','riposte'].includes(key))continue;
        if(key==='attackOrb'){
          changes.push(s.sourceSkillName+' · 装填 '+s.charges+' 次强化普攻');
        }else if(key==='shield'){
          for(const layer of s.layers){
            const previous=old.statuses.shield?.layers.find(l=>l.source===layer.source);
            // Taking a hit only reduces an existing layer; that is not a shield grant.
            if(!previous||layer.until>previous.until||layer.amount>previous.amount)
              changes.push(`护盾 ${layer.amount}（${timeLeft(statusRemaining(layer.until,b.tick))}）`);
          }
        }else{
          const info=STATUS_DISPLAY[key];
          changes.push(`${info?.name||key}${s.stacks?' '+s.stacks+'层':''}（${timeLeft(statusRemaining(s.until,b.tick))}）：${statusDescription(key,s)}`);
        }
      }
      for(const key of Object.keys(old.statuses))if(old.statuses[key].until>b.tick&&!u.statuses[key])changes.push(['shield','illusion'].includes(key)?`${STATUS_DISPLAY[key].name}耗尽`:`解除${STATUS_DISPLAY[key]?.name||key}`);
      if(intent&&!drained)changes.push(`战意 ${intent>0?'+':'−'}${Math.abs(intent)}`);
      const reductions=Object.keys(old.ready).map(id=>old.ready[id]-(u.skillReady[id]??old.ready[id])).filter(n=>n>0);
      if(reductions.length)changes.push(`冷却缩短最多 ${timeLeft(Math.max(...reductions))}`);
      if(old.x!==u.x||old.y!==u.y)changes.push(`位移至 ${u.x+1},${u.y+1}`);
    }
    const damage=sum('damage'),healing=sum('healing'),repaired=sum('repaired'),absorbed=sum('shieldAbsorbed');
    for(const e of own.filter(e=>e.resolution)){
      const r=e.resolution;
      changes.push(`${CHANCE_EFFECT_NAMES[r.effect]}${r.immune?'免疫':r.success?'判定成功':'未成功'}（成功率 ${percentText(r.chance)}）`);
    }
    const crit=own.find(e=>e.critChance!==undefined);
    if(crit)changes.push(`${crit.critical?'暴击 '+percentText(POWER_RULES.criticalMultiplier):'未暴击'}（暴击率 ${percentText(crit.critChance)}${own.filter(e=>e.critical).length>1?'，多段共用判定':''}）`);
    if(sum('shieldRemoved'))changes.push('削去护盾 '+sum('shieldRemoved'));
    if(sum('intentOverflow'))changes.push('战意溢出 '+sum('intentOverflow'));
    if(drained){
      if(intent===null||intent===-drained)changes.push('扣减战意 '+drained);
      else{
        const net=intent===0?'不变':`净${intent>0?'增':'减'} ${Math.abs(intent)}`;
        changes.push(`战意${net}（战法扣减 ${drained}）`);
      }
    }
    if(sum('intentDenied'))changes.push(`${own.find(e=>e.intentBlock).intentBlock}：阻止受击战意 +${sum('intentDenied')}`);
    const traitChanges=new Set(traitResults.filter(t=>t.id===u.id).flatMap(t=>t.changes));
    const attributed=changes.filter(text=>!traitChanges.has(text));
    if(!own.length&&!attributed.length)return [];
    return [{id:u.id,name:u.name,damage,healing,repaired,absorbed,changes:attributed,defeated:damage>0&&u.hp<=0}];
  });
}
export function outcomeLines(events, compact=false, structureIds) {
  if(events[0]?.abilityKind==='trait'&&events[0].traitEffective===false)return events.map(e=>`${e.targetName||e.name}：${/未触发|未成功/.test(e.text||'')?e.text:'未产生新效果'}`);
  if(events.some(e=>e.commandRestored>0))return events.filter(e=>e.commandRestored>0).map(e=>`${e.name}：${e.text}`);
  const result=events.find(e=>e.outcome)?.outcome;
  if(result)return result.map(t=>{
    const parts=[];
    const structure=structureIds?.has(t.id);
    if(t.damage)parts.push((structure?'损失耐久 ':'实际损兵 ')+t.damage);
    if(t.repaired)parts.push(`修复耐久 ${t.repaired}`);
    if(t.healing)parts.push(`恢复 ${t.healing}`);
    if(t.absorbed)parts.push(`护盾吸收 ${t.absorbed}`);
    parts.push(...t.changes.map(s=>compact?s.split('：')[0]:s));
    if(t.defeated)parts.push(structure?'摧毁':'溃败');
    return `${t.name}：${parts.join('；')||'无即时数值变化'}`;
  });
  const targets=new Map();
  for(const e of events){
    const key=e.to||e.targetName||e.name;
    const t=targets.get(key)||{name:e.targetName||e.name||'目标',structure:structureIds?.has(e.to),damage:0,healing:0,absorbed:0,texts:new Set()};
    t.damage+=e.damage||0;t.healing+=e.healing||0;
    t.absorbed+=e.shieldAbsorbed||0;
    if(e.text&&!e.healing)t.texts.add(e.text);
    if(e.intentBlock)t.texts.add(e.intentBlock);
    targets.set(key,t);
  }
  return [...targets.values()].map(t=>`${t.name}：${[t.damage?(t.structure?'损失耐久 ':'实际损兵 ')+t.damage:'',t.healing?'恢复 '+t.healing:'',t.absorbed?'护盾吸收 '+t.absorbed:'',...t.texts].filter(Boolean).join('；')||'无即时数值变化'}`);
}
