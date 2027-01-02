import test from 'node:test';
import assert from 'node:assert/strict';
import {marchFactor} from '../strategic-traits.mjs';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,issueCommand,COMMAND_RESOURCE} from '../engine.mjs';
import {currentBattle,readyCurrent}from './helpers/current-battle.mjs';
import {stepBattle,validateSave} from '../engine.mjs';
import {unitTactics,setStatus,shieldAmount} from '../tactics.mjs';
import {UPGRADES,PERSONAL_UPGRADES as defs}from '../data/design/battle-branches.mjs';
for(const [holder,p] of Object.entries(defs))test(p.officer+'的'+p.advanced+'继承原招并触发个人效果',()=>{
 const skill=UPGRADES[holder],type=({吕布:'cavalry',黄忠:'archer',周瑜:'archer',典韦:'halberd',关羽:'cavalry',孙策:'cavalry'})[p.officer]||'spear';
 const x=currentBattle(skill,type,{holder,allyType:p.officer==='孙策'?'cavalry':'spear',enemyTypes:['archer','archer']}),{b,u,ally,target,rear}=x;
 Object.assign(rear,{x:5,y:4});
 if(skill==='rush'||skill==='snipe'||skill==='wildfire'){target.x=skill==='wildfire'?7:8;rear.x=target.x;}
 if(skill==='phalanx'){ally.hp-=1000;ally.battleDamage=1000;}
 if(skill==='cleave'){u.hp-=1600;u.battleDamage=1600;}
 if(skill==='pursuitCut'){target.hp=1;target.battleDamage=target.initial-1;}
 if(skill==='snipe')setStatus(b,target,'shield',30,{amount:2500,source:'test',label:'护盾'});
 readyCurrent(x,skill);
 stepBattle(b,{aiSides:[]});for(let i=0;i<20&&(u.tacticAim||u.movementAim);i++)stepBattle(b,{aiSides:[]});
 assert.equal(unitTactics(u).find(t=>t.id===skill).name,p.advanced);
 assert.equal(u.tacticCasts[skill],1);
 const check={
  典韦:()=>assert.equal(shieldAmount(b,u),668),
  关羽:()=>assert.ok(u.statuses.rapidAdvance.until>b.tick),
  张飞:()=>assert.equal(ally.intent,8),
  赵云:()=>assert.equal(ally.healed,100),
  黄忠:()=>assert.ok(b.effects.some(e=>e.shieldRemoved>0)),
  孙策:()=>assert.ok(ally.statuses.rapidAdvance.until>b.tick),
  周瑜:()=>assert.equal(ally.intent,10),
  吕布:()=>assert.equal(shieldAmount(b,u),360),
  高顺:()=>assert.equal(ally.intent,10)
 };
 check[p.officer]();
 const copy=validateSave(structuredClone(x.state));
 for(const battle of [b,copy.battle])stepBattle(battle,{aiSides:[]});
 assert.deepEqual(copy.battle,b);
});
test('驭骑、驭舟、开道按军团长、路线与实际携装决定速度',()=>{
 const u={id:'person-516',troops:1000,type:'cavalry',equipment:{}},v={...u,id:'dun',equipment:{}};
 const a={units:[u,v],leader:u.id,travel:{terrain:'land'}};
 assert.equal(marchFactor(a),1.25);
 v.type='spear';assert.equal(marchFactor(a),1);
 v.type='cavalry';v.equipment.siege='ram';assert.equal(marchFactor(a),1);
 a.leader=u.id='person-291';assert.equal(marchFactor(a),1.2);
 a.travel.terrain='water';assert.equal(marchFactor(a),1);
 a.leader=u.id='person-246';u.equipment.ship='ship';assert.equal(marchFactor(a),1);
 v.equipment.ship='ship';assert.equal(marchFactor(a),1.3);
 a.leader=v.id;assert.equal(marchFactor(a),1);
});
test('陆抗任军团长时，己方军略触发督阵',()=>{
 const entry=id=>({id,type:'spear',level:1,troops:3000});
 const state=createScenario('custom-battle',91,20,null,{seed:91,terrain:'land',ownTeam:['person-601','dun','jin'].map(entry),enemyTeam:['shao','tian'].map(entry),ownTeamRoles:{leader:'person-601',advisor:'jin'}});
 const b=state.battle;lockDeployment(b);
 const [u,ally]=b.sides[0].units;
 b.commandProgress=COMMAND_RESOURCE.capacity;
 assert.equal(issueCommand(b,'fortify',{x:ally.x,y:ally.y}),null);
 assert.equal(ally.statuses.shield.layers.find(l=>l.label.includes('督阵')).amount,180);
 assert.equal(u.traitState['fieldCommand:0'].uses,1);
 validateSave(structuredClone(state));
});
