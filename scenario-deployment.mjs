import {validFormations} from './battle-formations.mjs';
import {deployBattleUnit} from './battle-deployment.mjs';
import {appointBattleRoles} from './battle-appointments.mjs';
import {validReserveEntryPoint} from './reserve-entry.mjs';
import {validRetreatAt} from './battle-retreat.mjs';
import {learnedTacticIds} from './tactic-learning.mjs';

export function captureScenarioDeployment(b){
 return b.sides.map(side=>({
  tactic:side.tactic,formations:{...side.formations},appointments:structuredClone(side.appointmentEvents),
  units:side.units.map(u=>({
   id:u.id,cell:u.status==='active'?{x:u.x,y:u.y}:null,entry:u.reserveEntry&&{...u.reserveEntry},
   formation:u.formation,first:u.first,retreatAt:u.retreatAt,form:u.formType
  }))
 }));
}

export function scenarioSiege(draft){
 if(draft.battleKind==='field')return undefined;
 const side=draft.battleKind==='defense'?0:1;
 return {attackerSide:1-side,gate:{id:'siege-gate',name:'城门',type:'gate',side,x:side===0?1:12,y:4,hp:draft.gateHp,maxHp:draft.gateHp}};
}

export function validScenarioDeployment(plan,draft){
 if(!Array.isArray(plan)||plan.length!==2)return false;
 const board={terrain:draft.terrain,mapId:draft.mapId,mapData:draft.mapData,siege:scenarioSiege(draft)};
 return plan.every((side,index)=>{
  const team=draft[index?'enemyTeam':'ownTeam'],armies=new Map([[index?'a2':'a1',team]]);
  for(const [i,wave] of draft.reinforcements.entries())if(wave.side===index)armies.set('a'+(i+3),wave.team);
  const entries=new Map([...armies.values()].flat().map(u=>[u.id,u])),cells=new Set();
  if(!side||!['balanced','aggressive','defensive'].includes(side.tactic))return false;
  const initial=[...armies.keys()].filter(id=>id==='a1'||id==='a2'||draft.reinforcements[Number(id.slice(1))-3].tick===0);
  if(!validFormations(side.formations,initial.map(armyId=>({armyId}))))return false;
  if(!Array.isArray(side.appointments)||side.appointments.length>1000||!side.appointments.every(e=>e?.tick===0&&['leader','advisor'].every(role=>armies.get(e.armyId)?.some(u=>u.id===e.roles?.[role]))))return false;
  if(!Array.isArray(side.units)||side.units.length!==entries.size||new Set(side.units.map(u=>u?.id)).size!==entries.size)return false;
  for(const u of side.units){
   const source=entries.get(u?.id);
   if(!source)return false;
   const unit={side:index,equipment:source.equipment};
   if(!validReserveEntryPoint(board,unit,u.cell)||!validReserveEntryPoint(board,unit,u.entry)||!validRetreatAt(u.retreatAt)||typeof u.first!=='boolean'||!['front','middle','back','left','right'].includes(u.formation))return false;
   if(u.form!==null&&(!u.form||u.form!==source.equipment?.ship))return false;
   if(u.cell){const key=u.cell.x+','+u.cell.y;if(cells.has(key))return false;cells.add(key);}
  }
  return true;
 });
}

// Use the fresh battle's troops, equipment and arrival rules. Only restore council choices.
export function restoreScenarioDeployment(b,plan){
 for(const [index,side] of b.sides.entries()){
  const opening=plan[index],byId=new Map(side.units.map(u=>[u.id,u]));
  for(const change of opening.appointments){
   const error=appointBattleRoles(b,change.armyId,change.roles,index);if(error)throw Error(error);
  }
  side.tactic=opening.tactic;side.formations={...opening.formations};
  side.units=opening.units.map(row=>byId.get(row.id));
  for(const [i,row] of opening.units.entries()){
   const u=side.units[i];
   if(!u||!validReserveEntryPoint(b,u,row.entry))throw Error('原布阵的部队或补入位置无效');
   Object.assign(u,{status:'reserve',x:-1,y:-1,first:row.first,formation:row.formation,retreatAt:row.retreatAt,reserveEntry:row.entry&&{...row.entry}});
   if(!row.cell&&u.formType!==row.form){u.formType=row.form;u.tactics=learnedTacticIds(u);}
  }
  for(const row of opening.units)if(row.cell){
   const error=deployBattleUnit(b,row.id,row.cell.x,row.cell.y,index);if(error)throw Error(error);
  }
 }
}

