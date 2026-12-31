import {capacityLine} from './visual-metrics.mjs';
import {mapTargetField} from './map-target-picker.mjs';
import {benchBattleUnit} from './battle-deployment.mjs';
import {BATTLE_FORMATIONS,canChooseFormation,formationCommander,formationId} from './battle-formations.mjs';
import {battleAppointmentCandidates} from './battle-appointments.mjs';
import {appointmentFields} from './army-appointments-view.mjs';
import {armyFrontlineCapacity,frontlineCapacity,validFrontline} from './army-trait-rules.mjs';
import {isBattleCouncil,isDeploying,isReinforcementCouncil,fillSlots,reserveDeploymentUnit} from './engine.mjs';
import {shieldLayers,refreshShield,setStatus} from './tactics.mjs';
import {validRetreatAt} from './battle-retreat.mjs';
import {battleLabelMarkup} from './battle-labels.mjs';
import {battleArrivalLabel,hasArrivedAtBattle} from './reinforcement-arrival.mjs';
import {councilArrivals} from './battle-experience-view.mjs';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function reserveBenchUnitMarkup(u,b,armies,index){
 const waiting=!hasArrivedAtBattle(b,u),p=u.reserveEntry;
 const arrival=waiting?`待援（${battleArrivalLabel(b,u,armies)}）`:p?`入场位置 ${p.x+1}列 ${p.y+1}行`:'自动入场';
 return `<div class="reserve-card${waiting?' reserve-waiting':''}${councilArrivals(b).some(v=>v.id===u.id)?' reserve-new-arrival':''}"><button type="button" class="council-unit unit-nameplate side-0" draggable="true" data-council-unit="${esc(u.id)}" data-action="unit-stats" data-inspect="${esc(u.id)}" title="${esc(u.name+'，'+arrival)}" aria-label="后备第${index+1}队，${esc(u.name)}，兵力 ${Math.round(u.hp)}，${esc(arrival)}，查看部队属性"><small class="reserve-order" aria-hidden="true">${index+1}</small>${battleLabelMarkup(u,b)}${waiting?'<small class="reserve-waiting-label">待援</small>':''}</button></div>`;
}
export function battleReserveBenchMarkup(b,{armies=[]}={}){
 if(!isBattleCouncil(b))return '';
 const units=b.sides[0].units.filter(u=>u.status==='reserve'&&u.hp>0);
 return `<span class="reserve-bench-heading"><b>后备</b><small>${units.length}</small></span><div class="reserve-bench" data-reserve-bench aria-label="后备部队，按入场顺序排列">${units.map((u,i)=>reserveBenchUnitMarkup(u,b,armies,i)).join('')}<span class="reserve-empty-slot" aria-hidden="true"></span></div>`;
}
// The battle saves its exact lineup. Copy starters to the army's reusable
// roster only when that roster can represent the opening deployment.
export function syncCouncilDeployment(state,originalArmies=state.armies){
 const b=state.battle,side=b.sides[0],draft=state.testScenario?.customBattle;
 const deploying=isDeploying(b)&&validFrontline(b,0);
 const teams=new Map();
 if(draft){
  draft.ownTeamTactic=side.tactic;
  teams.set('a1',draft.ownTeam);
  draft.reinforcements?.forEach((wave,i)=>{if(wave.side===0)teams.set('a'+(i+3),wave.team);});
 }
 for(const army of state.armies){
  const members=side.units.filter(u=>u.armyId===army.id);
  if(!members.length)continue;
  const byId=new Map(members.map((u,i)=>[u.id,{unit:u,index:i}]));
  const count=members.filter(u=>u.status==='active').length;
  const original=originalArmies.find(a=>a.id===army.id)||army;
  const arrived=members.some(u=>u.arrivalConfirmed!==false&&(u.arrivalTick||0)<=b.tick);
  const copyStarters=deploying&&arrived&&count<=armyFrontlineCapacity(original);
  army.tactic=side.tactic;
  army.units.sort((a,b)=>(byId.get(a.id)?.index??-1)-(byId.get(b.id)?.index??-1));
  for(const u of army.units){
   const live=byId.get(u.id)?.unit;
   if(copyStarters)u.first=live?.status==='active';
   if(live)u.retreatAt=live.retreatAt;
  }
  for(const entry of teams.get(army.id)||[]){
   const live=byId.get(entry.id)?.unit;
   if(!live)continue;
   // Custom battle setup requires a starter in its main army even while
   // the player has everyone on the bench to rearrange this battle.
   if(copyStarters&&(army.id!=='a1'||count>0))entry.first=live.status==='active';
   entry.retreatAt=live.retreatAt;
  }
 }
}
export function retreatCouncilMarkup(b,{selected=[],retreatOpen=false,destinations=[]}={}){
 const units=b.sides[0].units.filter(u=>u.hp>0&&['active','reserve'].includes(u.status)&&!u.withdrawing),picked=new Set(selected);
 return `<details class="retreat-council" ${retreatOpen?'open':''}><summary>撤离设置</summary>
 ${b.strategicRetreat?`<div>撤离地点 ${mapTargetField('retreat',destinations.find(n=>n.id===b.sides[0].retreatDestination)?.name||'选择撤离地点',{disabled:!destinations.length})}</div>`:'<p>撤至本方战场出口</p>'}
 <div class="retreat-toolbar"><label><input type="checkbox" data-retreat-all ${units.every(u=>picked.has(u.id))?'checked':''}> 全选</label><label>兵力下限 <input type="number" min="0" step="1" data-retreat-batch aria-label="批量撤离人数" placeholder="留空不自动撤离"></label><button data-action="retreat-batch-apply">应用</button><span>已选 ${units.filter(u=>picked.has(u.id)).length} 队</span></div>
 <p>兵力≤下限时撤离</p><div class="retreat-units">${units.map(u=>`<div class="retreat-unit"><label><input type="checkbox" data-retreat-pick="${esc(u.id)}" ${picked.has(u.id)?'checked':''}> ${esc(u.name)} <small>${u.status==='active'?'首发':'后备'} ${Math.round(u.hp)} 人</small></label><input type="number" min="0" step="1" data-unit-retreat="${esc(u.id)}" aria-label="${esc(u.name)}撤离人数" placeholder="不自动撤离" value="${u.retreatAt??''}"></div>`).join('')}</div></details>`;
}
export function configureCouncilRetreat(b,ids,policy,side=0){
 if(!isBattleCouncil(b))return '只能在战前军议或援军军议调整撤离';
 if(![0,1].includes(side))return '请选择本方军团';
 if(!validRetreatAt(policy))return '撤离设置无效';
 if(!Array.isArray(ids)||!ids.length)return '请先选择部队';
 const units=ids.map(id=>b.sides[side].units.find(u=>u.id===id&&u.hp>0&&['active','reserve'].includes(u.status)&&!u.withdrawing));
 if(units.some(u=>!u))return '请选择本方部队';
 for(const u of units)u.retreatAt=policy;
 return null;
}
function formationChoices(b,armies){
 return [...new Set(battleAppointmentCandidates(b,0).map(u=>u.armyId))].map(id=>{
  const commander=formationCommander(b,id),current=formationId(b.sides[0],id);
  if(!commander||!canChooseFormation(b,id))return '';
  const name=armies.find(a=>a.id===id)?.name||'本军';
  const options=Object.entries(BATTLE_FORMATIONS).map(([key,plan])=>
   `<button class="formation-option" type="button" data-action="battle-formation" data-army-id="${esc(id)}" data-formation="${key}" aria-pressed="${current===key}" title="${plan.description}">${plan.name}</button>`).join('');
  return `<section class="formation-choice"><header><strong>阵法</strong><span>${esc(name)}</span><span>军团长 ${esc(commander.name)}</span></header>
   <div role="group" aria-label="${esc(name)}选阵">${options}</div><p>${BATTLE_FORMATIONS[current].description}</p></section>`;
 }).join('');
}
export function battleCouncilMarkup(b,{selected=[],retreatOpen=false,destinations=[],armies=[],appointments={},appointmentsOpen=false}={}){
 if(!isBattleCouncil(b))return '';
 const units=b.sides[0].units;
 const deployed=units.filter(u=>u.status==='active').length,limit=frontlineCapacity(b,0);
 const reinforcement=isReinforcementCouncil(b);
 const siegeHint=b.siege?.attackerSide===0
  ?'<p class="siege-hint">前锋接敌。中军和殿后在射程内优先攻门，携带器械时会主动寻找攻门位置。</p>':'';
 const appointmentMarkup=[...new Set(battleAppointmentCandidates(b,0).map(u=>u.armyId))].map(id=>{
  const army=armies.find(a=>a.id===id)||{id,name:'军团'},roles=Object.fromEntries(['leader','advisor'].map(role=>[role,b.sides[0].commanders.find(c=>c.armyId===id&&c.role===role)?.id??null]));
  return appointmentFields(army,battleAppointmentCandidates(b,0,id),appointments[id]||roles);
 }).join('');
 return `<section class="battle-council"><h3>${reinforcement?'援军军议':'战前军议'}<small>出阵 ${deployed} / ${limit}${capacityLine(deployed,limit)}</small></h3>${siegeHint}${formationChoices(b,armies)}<details class="council-appointments" ${appointmentsOpen?'open':''}><summary>任命</summary>${appointmentMarkup}</details>${retreatCouncilMarkup(b,{selected,retreatOpen,destinations})}</section>`;

}
export function changeBattleCouncil(b,{tactic,id,offset,toId}={}){
 if(!isBattleCouncil(b))return '只能在战前军议或援军军议调整';
 if(tactic!==undefined)return '不支持此调整';
 if(isReinforcementCouncil(b)){
  const queue=b.sides[0].units.filter(u=>u.status==='reserve'&&u.hp>0),i=queue.findIndex(u=>u.id===id);
  if(i<0)return '在场部队不能重新布置';
  if(toId)return reserveDeploymentUnit(b,id,toId);
  if(![-1,1].includes(offset)||!queue[i+offset])return '出阵顺序无效';
  return reserveDeploymentUnit(b,offset<0?id:queue[i+offset].id,offset<0?queue[i+offset].id:id);
 }
 const units=b.sides[0].units,i=units.findIndex(u=>u.id===id),j=toId?units.findIndex(u=>u.id===toId):i+offset;
 if((!toId&&![-1,1].includes(offset))||i<0||j<0||j>=units.length)return '出阵顺序无效';
 const shieldUnit=units.find(u=>shieldLayers(b,u).some(l=>l.source==='siege:opening'));const opening=shieldUnit&&shieldLayers(b,shieldUnit).find(l=>l.source==='siege:opening');const ratio=opening?opening.amount/shieldUnit.initial:0;
 if(i===j)return null;const [moved]=units.splice(i,1);units.splice(j,0,moved);
 for(const u of units)if(u.status==='active'||u.status==='reserve')benchBattleUnit(b,u);
 fillSlots(b,0);
 if(opening)for(const u of units){refreshShield(b,u,shieldLayers(b,u).filter(l=>l.source!=='siege:opening'));if(u.status==='active')setStatus(b,u,'shield',opening.until-b.tick,{amount:Math.round(u.initial*ratio),source:'siege:opening',label:'守城首发护盾'});}
 return null;
}
