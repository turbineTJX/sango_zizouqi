import {appendBattleLog} from './battle-log.mjs';
import {outcomeLines} from './tactic-outcomes.mjs';
import {hidden} from './battle-status-rules.mjs';
import {battleBuildings} from './building-rules.mjs';

const concealed=(b,u)=>u?.side===1&&hidden(b,u);

export function recordRoutIntent(b,fallen,losses){
 const affected=losses.filter(({unit})=>!concealed(b,unit));
 if(!affected.length)return;
 const army=fallen.side?'敌军':'我军',source=concealed(b,fallen)?army+'一队':army+fallen.name+'所部';
 const changes=affected.map(({unit,amount})=>unit.name+' −'+amount+'（'+(unit.intent+amount)+'→'+unit.intent+'）');
 appendBattleLog(b,source+'溃败 · 战意下降 '+changes.join('、'),'event',fallen.side,'rout'+fallen.side);
}

// Capture resolved events once, independently of rendering or simulation speed.
export function recordBattleEffects(b){
 if(!b.effects?.some(e=>!e.journaled))return;
 const units=b.sides.flatMap(s=>s.units),structures=battleBuildings(b),structureIds=new Set(structures.map(a=>a.id)),groups=new Map();
 const targets=new Map([...units,...structures].map(u=>[u.id,u]));
 for(const e of b.effects||[]){
  if(e.journaled)continue;e.journaled=true;
  if(e.phase==='cast')continue;
  const source=targets.get(e.from),target=targets.get(e.to);
  const marker=e.decoyDamage!==undefined?'疑兵':e.tacticGeometry&&(e.missed||e.bondSpread)?'锁定区域':null;
  if(concealed(b,source))continue;
  const outcome=e.outcome?.filter(row=>!concealed(b,targets.get(row.id)));
  if(!marker&&concealed(b,target)&&!outcome?.length)continue;
  const kind=e.abilityKind==='trait'?'trait':e.damageKind==='dot'||e.ongoing?'ongoing':e.skill?'tactic':'attack';
  const key=[kind,e.side,e.from,kind==='attack'?e.to:e.label,!!e.combo,kind==='attack'?marker:''].join(':');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({...e,kind,marker,outcome,targetName:marker||target?.name||e.targetName||'目标'});
 }
 for(const events of groups.values()){
  const e=events[0],title=e.kind==='attack'?'普攻':e.upgrade?e.label+'（'+e.baseName+'，'+e.upgrade+'）':e.label||'持续效果';
  const header=`${e.side?'敌军':'我军'} · ${e.name||targets.get(e.from)?.name||'部队'}「${title}」`;
  const result=events.find(e=>e.outcome),markers=events.filter(e=>e.marker);
  if(result&&markers.length){
   // A proxy can share its owner's ID. Preserve real hits and show the marker separately.
   const real=events.filter(e=>!e.marker);
   result.outcome=result.outcome.filter(row=>!markers.some(m=>m.to===row.id)||real.some(e=>e.to===row.id));
   for(const m of markers)result.outcome.push({name:m.marker,changes:[m.text||'']});
  }
  // Reuse the visible, resolved results. The report never participates in combat.
  const rows=outcomeLines(events,false,structureIds);
  const summary=e.kind==='tactic'&&e.upgrade&&result?.outcome.some(t=>t.damage>0||t.healing>0||t.changes.length)
   ?(header+' → '+outcomeLines(events,true,structureIds).join('，')).slice(0,999):null;
  rows.forEach((line,i)=>appendBattleLog(b,header+' → '+line,e.kind,e.side,i===0&&summary?'officer':null,summary));
 }
}
