import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {COMMAND_RESOURCE,issueCommand,lockDeployment,validateSave,stepBattle} from '../engine.mjs';
import {battleStratagemProfile} from '../stratagems.mjs';
import {faceOff} from '../scripts/audit-player-lineups.mjs';
import {plans} from '../scripts/player-lineups.mjs';

const units=names=>names.map(name=>({
 id:OFFICER_CATALOG.find(u=>u.name===name).id,type:'crossbow',troops:4000,level:10,retreatAt:null
}));
function cast(targets,allies=[],seed=75523){
 const ownTeam=units(['诸葛亮',...allies]);
 const state=generateBattle({...defaultCustomBattle(),seed,terrain:'land',mapId:'plain-open',
  battleKind:'field',ownTroopBudget:ownTeam.length*4000,ownTeam,enemyTeam:units(targets),
  ownTeamRoles:{leader:ownTeam[0].id,advisor:ownTeam[0].id},limit:480,events:[],shieldPercent:0});
 const b=state.battle;
 assert.equal(lockDeployment(b),null);
 b.commandProgress=COMMAND_RESOURCE.capacity;
 const {x,y}=b.sides[1].units[0];
 assert.equal(issueCommand(b,'disrupt',{x,y,rotation:0}),null);
 return state;
}
function rejects(state,side,alter){
 const copy=structuredClone(state);
 alter(copy.battle.sides[side].units[0].statuses.stun,copy.battle);
 assert.throws(()=>validateSave(copy),/军略状态来源或时长无效/);
}

test('明镜可抵御整天眩晕，未抵御时持续完整一天，续战一致',()=>{
 for(const names of [['辛宪英'],['辛宪英','李典']]){
  const results=new Set();
  for(const i of [1,8,37]){
   const state=cast(names,[],Math.imul(i,2654435761)>>>0),b=state.battle;
   const {stun,resolve}=b.sides[1].units[0].statuses;
   results.add(!!stun);
   const copy=validateSave(structuredClone(state));
   if(!stun){assert.ok(!resolve);continue;}
   assert.equal(stun.until,25);assert.equal(resolve.until,49);
   rejects(state,1,t=>t.until++);rejects(state,1,t=>t.duration++);
   rejects(state,1,t=>t.sourceId='unknown');
   for(let j=0;j<25;j++){stepBattle(b);stepBattle(copy.battle);}
   assert.deepEqual(copy.battle,b);
   assert.ok(!b.sides[1].units[0].statuses.stun);
  }
  assert.equal(results.size,2);
 }
});

test('明镜反射军略要核对原施令者、反射者和满档记录',()=>{
 const s=cast(['辛宪英','李典','张春华'],['徐氏']);
 const status=s.battle.sides[0].units[0].statuses.stun;
 assert.ok(status.reflected);
 assert.equal(status.until,battleStratagemProfile(s.battle,'disrupt').duration+1);
 assert.equal(status.sourceSkillName,'明镜');
 validateSave(structuredClone(s));
 rejects(s,0,t=>t.sourceSkillName='攻心乱敌');
 rejects(s,0,t=>t.sourceId='unknown');
 rejects(s,0,t=>t.reflected=false);
 rejects(s,0,t=>t.until--);
 const forged=cast(['李典']);
 forged.battle.sides[0].units[0].statuses.stun={...status,sourceId:'person-610',sourceName:'李典'};
 assert.throws(()=>validateSave(forged),/军略状态来源或时长无效/);
 const wrongCaster=structuredClone(s);
 wrongCaster.battle.sides[0].units[1].statuses.stun={...status};
 assert.throws(()=>validateSave(wrongCaster),/军略状态来源或时长无效/);
});

test('双向对局中明镜掉点，受控部队退场后仍可通过存档检查',()=>{
 const plan=key=>plans.find(p=>p.key===key);
 for(const [a,b,seeds] of [['tao','sima-mirror',[75523,88103,982451]],['sima-mirror','phoenix',[88103]]]){
  for(const seed of seeds){
   const report=faceOff(plan(a),plan(b),seed);
   assert.ok([0,1].includes(report.winner));
  }
 }
});
