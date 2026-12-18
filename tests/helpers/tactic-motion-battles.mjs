import assert from 'node:assert/strict';
import {generateBattle} from '../../battle-generator.mjs';
import {defaultCustomBattle} from '../../custom-battle.mjs';
import {lockDeployment,planBattleCouncilsAI,validateSave} from '../../engine.mjs';
import {OFFICER_CATALOG} from '../../officer-catalog.mjs';
import {BOND_ASSIGNMENTS} from '../../data/design/bond-assignments.mjs';
const entry=([name,type])=>({id:OFFICER_CATALOG.find(o=>o.name===name).id,type,level:10,troops:3000,retreatAt:null});
const ownTeam=[['张辽','cavalry'],['关平','spear'],['典韦','halberd'],['法正','archer'],['费祎','archer'],['黄忠','archer']].map(entry);
const enemyTeam=[['丁奉','spear'],['张任','halberd'],['韩当','archer'],['严颜','archer'],['陈登','archer'],['马超','cavalry']].map(entry);
export const participants=[...ownTeam,...enemyTeam].map(u=>u.id);

const ships=(u,i)=>({...u,equipment:{ship:['mengchong','ship','fightingShip'][i%3],siege:null}});
const siege=(u,i)=>({...u,type:i<3?'spear':'halberd',equipment:{ship:null,siege:['ram','ram','ram','siege','tower','siege'][i]}});
const fixtures={
  land:{ownTeam,enemyTeam},
  river:{mapId:'chibi',terrain:'river',ownTeam:ownTeam.map(ships),enemyTeam:enemyTeam.map(ships)},
  // A separate assault reaches the gate even if the relief column in the
  // mixed siege stops the attackers before their rams can strike.
  breach:{battleKind:'siege',gateHp:30000,ownTeam:ownTeam.map(u=>({...u,equipment:{ship:null,siege:'ram'}})),enemyTeam:enemyTeam.slice(0,2)},
  siege:{battleKind:'siege',gateHp:65000,ownTeam:ownTeam.map(siege),enemyTeam:[enemyTeam[1],enemyTeam[3],enemyTeam[5]],
    reinforcements:[{side:1,name:'援军',tick:63,team:[enemyTeam[0],enemyTeam[2],enemyTeam[4]]}]},
};

// Synchronous, so the isolated test process sees the same roster through
// generation, deployment and combat, and restores it even on failure.
export function withMotionBattle(kind,inspect,seed=2) {
  const original=participants.map(id=>BOND_ASSIGNMENTS[id]);
  try{
    for(const id of participants)BOND_ASSIGNMENTS[id]={};
    const state=generateBattle({...defaultCustomBattle(),seed,limit:480,mapId:'plain-open',shieldPercent:0,events:[],ownTroopBudget:18000,...fixtures[kind]});
    planBattleCouncilsAI(state.battle,[0,1]);
    assert.equal(lockDeployment(state.battle),null);
    validateSave(state);
    for(const side of state.battle.sides)for(const unit of side.units)assert.deepEqual(unit.bondGrowth.levels,{});
    return inspect(state);
  }finally{
    participants.forEach((id,i)=>BOND_ASSIGNMENTS[id]=original[i]);
  }
}
