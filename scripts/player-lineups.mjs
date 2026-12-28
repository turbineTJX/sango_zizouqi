// Playable examples. This module is never loaded by either army planner.
import {parseLineupRoster} from '../data/design/player-lineups.mjs';
export {parseLineupRoster,lineups,plans} from '../data/design/player-lineups.mjs';
import {sideCell} from '../hex-grid.mjs';
import {defaultCustomBattle,swapCustomBattle} from '../custom-battle.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {planBattleCouncilsAI,deployUnit,reserveDeploymentUnit} from '../engine.mjs';
import {appointBattleRoles} from '../battle-appointments.mjs';
import {chooseBattleFormation} from '../battle-formations.mjs';

export const opponent=parseLineupRoster('袁绍/枪/4.5/43 颜良/骑/6/40 文丑/骑/5/41 张郃/枪/4.5/42 沮授/弩/3/32 田丰/弓/3/33 审配/弩/2 高览/戟/2');
const entry=naval=>({id,type,troops,ship})=>({id,type,troops,level:10,retreatAt:null,...(naval?{equipment:{siege:null,ship:ship||'ship'}}:{})});
export function lineupDraft(plan,seed=198198,rival=null){
 const naval=plan.naval||rival?.naval;
 return {...defaultCustomBattle(),seed,terrain:naval?'river':'land',mapId:naval?'river-crossing':'plain-open',battleKind:'field',limit:480,shieldPercent:0,events:[],
   ownTroopBudget:30000,ownTeam:plan.roster.map(entry(naval)),enemyTeam:(rival?.roster??opponent).map(entry(naval))};
}
function check(error){if(error)throw Error(error);}
export const counterPlan={
 roster:[1,2,0,3,4,5,7,6].map(i=>opponent[i]),roles:[3,2],form:'wedge',orders:'reinforce fortify'
};
export function prepareLineup(plan,seed,reverse=false,rival=null){
 const draft=lineupDraft(plan,seed,rival);
 const auto=generateBattle(reverse?swapCustomBattle(draft):draft);
 if(reverse)plan=counterPlan;
 planBattleCouncilsAI(auto.battle,[0,1]);
 const player=structuredClone(auto);
 arrangeLineup(player.battle,plan);
 return {auto,player};
}
export function arrangeLineup(b,plan,side=0){
 const r=plan.roster,armyId=b.sides[side].units[0].armyId;
 check(appointBattleRoles(b,armyId,{leader:r[plan.roles[0]].id,advisor:r[plan.roles[1]].id},side));
 check(chooseBattleFormation(b,armyId,plan.form,side));
 for(const u of r)check(reserveDeploymentUnit(b,u.id,null,side));
 for(const u of r.slice(0,6)){
  const {x,y}=sideCell(u,side);
  check(deployUnit(b,u.id,x,y,side));
 }
}
