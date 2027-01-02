import './helpers/library-statuses.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {unitTactics,TACTICS_BOOK,setStatus} from '../tactics.mjs';
import {currentBattle,readyCurrent} from './helpers/current-battle.mjs';
import {battleUnitSummary,battleTacticConditions,battleTacticDetailMarkup} from '../battle-info.mjs';
const unit=(id,type,troops=3000)=>({id,type,troops,level:10});
export const scenario=()=>createScenario('custom-battle',73000009,20,null,{seed:73000009,terrain:'land',ownTeam:[unit('person-396','cavalry',6000),unit('person-646','spear',1500),unit('person-123','halberd',1500)],enemyTeam:[unit('jin','spear'),unit('yuanxia','archer'),unit('person-610','crossbow')]});
test('inspection during real combat is read-only and preserves deterministic continuation',()=>{
 const s=scenario(),b=s.battle;lockDeployment(b);let exhausted=false,cooldown=false,action=false,exhaustionSummary=false;
 for(let i=0;i<100&&!b.result;i++){
  stepBattle(b);const before=JSON.stringify(s);
  for(const u of b.sides.flatMap(side=>side.units)){
   const rows=battleUnitSummary(b,u);action||=rows.some(([key])=>key==='最近作用对象');assert.ok(!rows.some(([key])=>key==='在场羁绊'));
   const skills=unitTactics(u).filter(skill=>!skill.passive);
   if(u.status==='active'&&!b.result&&skills.length&&skills.every(skill=>battleTacticConditions(b,u,skill).includes('本场次数已用尽'))){assert.match(rows.find(([key])=>key==='战法')[1],/次数已用尽.*继续普攻/);exhaustionSummary=true;}
   for(const skill of unitTactics(u)){const reasons=battleTacticConditions(b,u,skill).join(' ');exhausted||=reasons.includes('次数已用尽');cooldown||=reasons.includes('冷却还剩');assert.doesNotMatch(battleTacticDetailMarkup(b,u,skill),/NaN|undefined/);}
  }
  assert.equal(JSON.stringify(s),before);
 }
 assert.ok(exhausted);assert.ok(cooldown);assert.ok(action);assert.ok(exhaustionSummary);const copy=validateSave(structuredClone(s));for(let i=0;i<10&&!b.result;i++){stepBattle(b);stepBattle(copy.battle);}assert.deepEqual(copy.battle,b);
});
test('deployment and reserve inspection never claims a live grid position or cast readiness',()=>{
 const s=scenario(),u=s.battle.sides[0].units[0];assert.match(battleTacticConditions(s.battle,u,unitTactics(u)[0]).join(' '),/战前布阵/);
 const reserve={...u,status:'reserve',x:-1,y:-1,arrivalTick:20};assert.equal(battleUnitSummary(s.battle,reserve).find(([k])=>k==='战场位置')[1],'场外预备区');assert.match(battleUnitSummary(s.battle,reserve).find(([k])=>k==='入场条件')[1],/援军尚未抵达/);
 assert.ok(!battleUnitSummary(s.battle,reserve).some(([key])=>key==='在场羁绊'));
});
test('recent targets only name visible recipients of the unit’s own resolved actions',()=>{
 const s=scenario(),b=s.battle;lockDeployment(b);
 const [fallen,hiddenPeer]=b.sides[1].units,[opponent]=b.sides[0].units;
 setStatus(b,hiddenPeer,'stealth',20);
 const impact={from:fallen.id,phase:'impact'};
 b.effects=[{...impact,to:opponent.id},{...impact,to:hiddenPeer.id},{...impact,to:fallen.id,label:'友军溃败'},{...impact}];
 assert.equal(new Map(battleUnitSummary(b,fallen)).get('最近作用对象'),opponent.name);
});
test('inspection reports an ongoing area cast even after the last use was spent',()=>{
 const scene=currentBattle('bombard','siege'),{b,u}=scene;
 readyCurrent(scene,'bombard');
 stepBattle(b,{aiSides:[]});
 assert.equal(u.tacticAim?.skillId,'bombard');
 const skill=TACTICS_BOOK.bombard;
 const before=JSON.stringify(b);
 assert.match(Object.fromEntries(battleUnitSummary(b,u))['战法'],new RegExp(skill.name+'.*蓄势'));
 assert.match(battleTacticConditions(b,u,skill).join(' '),/蓄势/);
 const detail=battleTacticDetailMarkup(b,u,skill);
 assert.match(detail,/<dt>施放条件<\/dt><dd>[^<]*蓄势/);
 assert.match(detail,/<dt>剩余次数<\/dt><dd>0 \/ 1/);
 assert.equal(JSON.stringify(b),before);
 while(u.tacticAim)stepBattle(b,{aiSides:[]});
 assert.ok(!battleTacticConditions(b,u,skill).some(r=>r.includes('蓄势')));
});
test('a controlled unit shows the actual reason it cannot use a ready tactic',()=>{
 for(const [status,label]of [['stasis','避战'],['stun','眩晕'],['confuse','混乱']]){
  const scene=currentBattle('cleave','halberd'),{b,u}=scene;
  readyCurrent(scene,'cleave');
  setStatus(b,u,status,10);
  assert.match(Object.fromEntries(battleUnitSummary(b,u))['战法'],new RegExp(label));
  assert.match(battleTacticDetailMarkup(b,u,TACTICS_BOOK.cleave),new RegExp('<dt>施放条件</dt><dd>'+label));
 }
});
