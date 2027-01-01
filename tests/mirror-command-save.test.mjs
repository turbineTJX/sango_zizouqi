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
function cast(targets,allies=[]){
 const ownTeam=units(['诸葛亮',...allies]);
 const state=generateBattle({...defaultCustomBattle(),seed:75523,terrain:'land',mapId:'plain-open',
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

test('明镜缩短眩晕，军略原时长及受控保护不变，读档后仍按相同回合解除',()=>{
 for(const [names,fraction] of [[['辛宪英'],.8],[['辛宪英','李典'],.6]]){
  const s=cast(names),b=s.battle;
  const nominal=battleStratagemProfile(b,'disrupt').duration,steps=Math.round(nominal*fraction);
  assert.ok(steps>0&&steps<nominal);
  const {stun,resolve}=b.sides[1].units[0].statuses;
  assert.equal(stun.duration,nominal);
  assert.equal(stun.until,steps+1);
  assert.equal(resolve.until,nominal+3+1);
  rejects(s,1,t=>t.until++);
  rejects(s,1,t=>t.duration++);
  rejects(s,1,t=>t.sourceId='unknown');
  rejects(s,1,t=>t.mirrorMembers.push(t.mirrorMembers[0]));
  rejects(s,1,t=>t.mirrorMembers[0]='unknown');
  rejects(s,1,t=>delete t.mirrorMembers);
  const copy=validateSave(JSON.parse(JSON.stringify(s)));
  for(let i=0;i<steps;i++){stepBattle(b);stepBattle(copy.battle);}
  assert.ok(b.sides[1].units[0].statuses.stun&&copy.battle.sides[1].units[0].statuses.stun);
  stepBattle(b);stepBattle(copy.battle);
  assert.deepEqual(copy.battle,b);
  assert.ok(!b.sides[1].units[0].statuses.stun);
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
