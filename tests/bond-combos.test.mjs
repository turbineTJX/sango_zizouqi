import './helpers/library-tactics.mjs';
import './helpers/library-bonds.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,stepBattle,validateSave,makeOfficer} from '../engine.mjs';
import {BOND_DESIGNS as D} from '../data/design/bonds.mjs';
import {OFFICER_DESIGNS as O} from '../data/design/officers.mjs';
import {sideBonds,bondDamage,bondDefenseIgnore,bondFinisherCritical,bondAttributes,bondProtection} from '../bonds.mjs';
import {hasStatus,setStatus,shieldAmount,unitTactics} from '../tactics.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {validBondState} from '../bond-events.mjs';
import {intentIncome} from '../passives.mjs';
import {INTENT_STATE} from '../combat-rules.mjs';
import {primeTactic} from './helpers/prime-tactic.mjs';

const id=n=>Object.values(O).find(o=>o.name===n).id;
const teams={
 midFinisher:['张郃','华雄','阎行'],
 song:['曹操','袁术','袁谭','大乔','甄氏','小乔'],
 crusher:['徐晃','阎行','郭汜','华雄','鄂焕','周仓'],
 doubt:['贾诩','尹大目','郭图','桓范','魏讽','沮鹄'],
 lure:['陈宫','袁胤','郝萌','牛辅','王门','郭马'],
 fire:['周瑜','虞翻','阚泽','朱然','全琮','黄盖'],
 escort:['鲁肃','周泰','凌统','庞德','许褚','赵云'],
 finisher:['严颜','张郃','华雄','韩当','孙礼','马忠'],
 volley:['韩当','黄忠','甘宁','魏讽','严颜','蒋钦'],
 skirmish:['陈宫','张绣','王门','韩遂','孟达','袁熙'],
 chain:['尹默','庞统','阚泽','朱然','全琮','王浑'],
};
function scene(key,side=0,type='archer',foes=['刘禅','刘璋','韩玄','刘度','孔伷','张鲁']){
 const team=ns=>ns.map(name=>({id:id(name),type,troops:4000,level:10}));
 // Keep the Escort fixture focused on its bond; Lu Su's role-based remedy
 // otherwise adds a second shield to the injured recipient.
 const roles=key==='escort'?{[side?'enemyTeamRoles':'ownTeamRoles']:{leader:id('赵云'),advisor:id('赵云')}}:{};
 const state=createScenario('custom-battle',9501,20,null,{seed:9501,terrain:'land',ownTeam:team(side?foes:teams[key]),enemyTeam:team(side?teams[key]:foes),...roles}),b=state.battle;lockDeployment(b);
 for(const u of b.sides.flatMap(s=>s.units)){u.intent=0;u.cooldown=999;u.retreatAt=null;u.statuses.root={until:999};u.skillReady=Object.fromEntries(unitTactics(u).map(s=>[s.id,999]));}
 const us=b.sides[side].units,es=b.sides[1-side].units;us.forEach((u,i)=>Object.assign(u,{x:i?0:4,y:i?i:3}));es.forEach((u,i)=>Object.assign(u,{x:i?13:6,y:i?i:3}));
 return {state,b,us,es,u:us[0],enemy:es[0],side};
}
const hp=(u,n)=>{u.hp=n;u.battleDamage=u.initial-n;u.healed=0;};
const basic=(x,u=x.u)=>{u.cooldown=0;stepBattle(x.b);return x.b.effects.filter(e=>e.from===u.id&&!e.skill&&!e.ongoing&&e.damage>0);};
function findProc(key,status,modify=()=>{}){for(let seed=1;seed<=80;seed++){const x=scene(key);modify(x);x.b.seed=Math.imul(seed,134775813)>>>0;basic(x);if(hasStatus(x.b,x.enemy,status))return x;}assert.fail(key+' must actually proc');}
const source=u=>({sourceId:u.id,sourceName:u.name,sourceSkillName:'火攻'});

test('single primary maxima require six actual holders, and secondary bonds remain at their attainable tiers',()=>{
 const pairs={song:['bondSong','bondValor'],crusher:['bondCrusher','bondFinisher'],doubt:['bondDoubt','bondVolley'],lure:['bondLure','bondSkirmish'],fire:['bondFire','bondChain'],escort:['bondEscort','bondLastStand']};
 for(const [key,ids]of Object.entries(pairs))for(const side of [0,1]){const x=scene(key,side);assert.equal(sideBonds(x.b,side)[ids[0]].tier,3,key);assert.ok((sideBonds(x.b,side)[ids[1]]?.tier||0)<3,key+' cannot freely max both');assert.ok(x.us.length<=6);assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));}
});

test('Song uses real basic hits, feeds available tactic thresholds and preserves low-source support',()=>{
 for(const side of [0,1]){const x=scene('song',side),recipient=x.us[4];Object.assign(recipient,{x:4,y:2});recipient.intent=90;x.u.intent=20;basic(x);assert.equal(recipient.intent,100);assert.equal(x.b.effects.filter(e=>e.text?.startsWith('战歌 ·')).length,1);assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));}
 const x=scene('song'),recipient=x.us[4];Object.assign(recipient,{x:4,y:2});recipient.intent=98;x.u.intent=20;basic(x);assert.equal(recipient.intent,100);assert.equal(shieldAmount(x.b,recipient),320);assert.equal(recipient.hp,4000);
 const shielded=scene('song');Object.assign(shielded.us[4],{x:4,y:2});setStatus(shielded.b,shielded.enemy,'shield',5,{amount:4000,source:'test',label:'护盾'});basic(shielded);assert.equal(shielded.us[4].intent,0);assert.ok(!shielded.b.effects.some(e=>e.label==='战歌'));
});

test('contact attacks trigger Song once rather than per target, and reserves cannot receive it',()=>{
 const x=scene('song',0,'spear'),recipient=x.us[4];Object.assign(recipient,{x:4,y:2});Object.assign(x.enemy,{x:5,y:3});Object.assign(x.es[1],{x:4,y:4});const hits=basic(x);assert.equal(hits.length,2);assert.equal(recipient.intent,10);assert.equal(x.b.effects.filter(e=>e.label==='战歌').length,1);
 recipient.status='reserve';recipient.arrivalTick=99;basic(x);assert.equal(recipient.intent,10);
});
test('Song settles a landed attack before retaliation can defeat its provider',()=>{
 const x=scene('song',0,'spear'),recipient=x.us[4];Object.assign(recipient,{x:4,y:2,intent:40});Object.assign(x.enemy,{x:5,y:3});hp(x.u,1);setStatus(x.b,x.enemy,'riposte',5,{...source(x.enemy),lastTick:0});basic(x);assert.equal(x.u.status,'defeated');assert.equal(recipient.intent,40+10-INTENT_STATE.defeatLoss-INTENT_STATE.nearbyDefeatLoss);assert.equal(x.b.effects.filter(e=>e.label==='战歌').length,1);assert.equal(x.b.effects.find(e=>e.label==='战歌').intentGained,10);
});

test('Crusher applies at opening and later hits neither drain intent nor refresh its duration',()=>{
 for(const side of [0,1]){const x=scene('crusher',side);assert.ok(x.es.every(u=>hasStatus(x.b,u,'armorBreak')));x.enemy.intent=40;const until=x.enemy.statuses.armorBreak.until;assert.equal(until,D.bondCrusher.debuffSteps+1);
 basic(x);assert.equal(x.enemy.intent,40+intentIncome(x.enemy).hit);basic(x);assert.equal(x.enemy.intent,40+2*intentIncome(x.enemy).hit);assert.equal(x.enemy.statuses.armorBreak.until,until);assert.ok(!x.b.effects.some(e=>e.label==='摧锋'&&e.intentDrained));assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));}
});

test('Finisher guarantees real basic criticals only on broken armor at or below half strength',()=>{
 for(const side of [0,1])for(const amount of [2000,2001])for(const broken of [true,false]){const x=scene('finisher',side),u=x.us[1];Object.assign(x.u,{x:0,y:0});Object.assign(u,{x:4,y:3});hp(x.enemy,amount);if(!broken)delete x.enemy.statuses.armorBreak;if(broken)setStatus(x.b,x.enemy,'armorBreak',6,source(u));assert.equal(bondFinisherCritical(x.b,u,x.enemy),broken&&amount===2000?1:0);const hit=basic(x,u)[0];assert.equal(hit.bondCritical==='bondFinisher',broken&&amount===2000);if(hit.bondCritical){assert.equal(hit.critical,true);assert.equal(hit.critChance,1);}assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));}
 const x=scene('finisher',0,'spear'),u=x.us[1];Object.assign(x.u,{x:0,y:0});Object.assign(u,{x:4,y:3});Object.assign(x.enemy,{x:5,y:3});hp(x.enemy,2000);setStatus(x.b,x.enemy,'armorBreak',6,source(u));primeTactic(u,'thrust');let landed=false;for(let i=0;i<12&&!landed;i++){u.cooldown=999;stepBattle(x.b);landed=x.b.effects.some(e=>e.from===u.id&&e.skill&&e.damage>0);}assert.ok(x.b.effects.some(e=>e.from===u.id&&e.skill&&e.damage>0));assert.ok(!x.b.effects.some(e=>e.bondCritical));
});

test('three officers reach mid Finisher: seeded half-chance criticals use pre-hit armor and strength, and resume',()=>{
 for(const side of [0,1]){
  let critical=0,normal=0;
  for(let seed=1;seed<=24;seed++){
   const x=scene('midFinisher',side);assert.equal(sideBonds(x.b,side).bondFinisher.tier,2);
   hp(x.enemy,2000);setStatus(x.b,x.enemy,'armorBreak',6,source(x.u));
   assert.equal(bondFinisherCritical(x.b,x.u,x.enemy),.5);x.b.seed=Math.imul(seed,134775813)>>>0;
   x.u.cooldown=0;const copy=validateSave(structuredClone(x.state));const hit=basic(x)[0];stepBattle(copy.battle);assert.deepEqual(x.state,copy);
   if(hit.bondCritical){critical++;assert.equal(hit.critChance,.5);}else normal++;
   assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));
  }
  assert.ok(critical&&normal,'both seeded outcomes must occur');
  const high=scene('midFinisher',side);hp(high.enemy,2001);setStatus(high.b,high.enemy,'armorBreak',6,source(high.u));assert.equal(bondFinisherCritical(high.b,high.u,high.enemy),0);assert.ok(!basic(high)[0].bondCritical);
  const absent=scene('midFinisher',side);hp(absent.enemy,2000);assert.ok(!basic(absent)[0].bondCritical);
  const expired=scene('midFinisher',side);hp(expired.enemy,2000);expired.enemy.statuses.armorBreak={until:expired.b.tick};assert.equal(bondFinisherCritical(expired.b,expired.u,expired.enemy),0);
 }
 // Opening Crusher is already present before the first hit, so Finisher can use it.
 let observed=false;
 for(let seed=1;seed<=40&&!observed;seed++){const x=scene('midFinisher');Object.assign(x.u,{x:0,y:0});const u=x.us[1];Object.assign(u,{x:4,y:3});hp(x.enemy,2000);assert.ok(hasStatus(x.b,x.enemy,'armorBreak'));x.b.seed=Math.imul(seed,134775813)>>>0;observed=basic(x,u)[0].bondCritical==='bondFinisher';}
 assert.ok(observed);
});

test('Lure locks cells, permits escape and entry, caps targets and resumes without recursive slowing',()=>{
 for(const side of [0,1]){
  let x;
  for(let seed=1;seed<=80;seed++){
   const candidate=scene('lure',side);Object.assign(candidate.es[1],{x:7,y:3});candidate.b.seed=Math.imul(seed,134775813)>>>0;basic(candidate);
   if(candidate.u.lureAims?.length){x=candidate;break;}
  }
  assert.ok(x);assert.ok(!hasStatus(x.b,x.es[1],'slow'));x.u.cooldown=999;
  for(const corrupt of [a=>a.cells=[],a=>a.resolveAt++,a=>a.targetId='missing']){
   const bad=structuredClone(x.state);corrupt(bad.battle.sides[side].units[0].lureAims[0]);assert.throws(()=>validateSave(bad),/诱敌锁定范围/);
  }
  Object.assign(x.es[1],{x:12,y:7});Object.assign(x.enemy,{x:12,y:6});
  [[6,3],[7,3],[6,2]].forEach(([x0,y],i)=>Object.assign(x.es[i+2],{x:x0,y}));
  const copy=validateSave(structuredClone(x.state));stepBattle(x.b);stepBattle(copy.battle);assert.deepEqual(x.state,copy);
  assert.ok(!hasStatus(x.b,x.es[1],'slow'));assert.ok(!hasStatus(x.b,x.enemy,'slow'));
  assert.equal(x.es.slice(2,5).filter(u=>hasStatus(x.b,u,'slow')).length,2);
  assert.equal(x.u.lureAims.length,0);assert.ok(x.es.every(u=>!u.lureAims?.length));
  assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));
  stepBattle(x.b);assert.equal(x.u.lureAims.length,0);
 }
});

test('Lure does not chase an empty region, and cancels when the source exits or the full tier is lost',()=>{
 for(const mode of ['miss','withdraw','downgrade','immune']){
  const x=findProc('lure','taunt');x.u.cooldown=999;
  if(mode==='withdraw')x.u.withdrawing=true;
  if(mode==='downgrade')x.us.at(-1).status='reserve';
  if(mode==='immune'){Object.assign(x.es[1],{x:7,y:3});setStatus(x.b,x.es[1],'magicImmune',6);}
  stepBattle(x.b);assert.ok(x.es.every(u=>!hasStatus(x.b,u,'slow')));assert.equal(x.u.lureAims.length,0);
  if(mode==='miss'){
   assert.ok(x.b.effects.some(e=>e.label==='诱敌'&&e.missed&&e.bondSpread));
   validateSave(structuredClone(x.state));
  }
 }
});

test('Doubt waits six rounds, rolls nearby enemies independently and cannot act outside legal attack range',()=>{
 let found=false,independent=false;
 for(let seed=1;seed<=35;seed++){const x=scene('doubt');Object.assign(x.es[1],{x:7,y:3});x.b.seed=Math.imul(seed,134775813)>>>0;for(let i=0;i<5;i++)stepBattle(x.b);assert.ok(!hasStatus(x.b,x.enemy,'disrupted'));stepBattle(x.b);assert.equal(x.u.bondState.doubtReady,12);const a=hasStatus(x.b,x.enemy,'disrupted'),c=hasStatus(x.b,x.es[1],'disrupted');found||=a;independent||=a!==c;if(a)assert.equal(x.enemy.statuses.disrupted.until,8);assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));}
 assert.ok(found&&independent);
 const distant=scene('doubt');distant.enemy.x=12;for(let i=0;i<7;i++)stepBattle(distant.b);assert.equal(distant.u.bondState.doubtReady,undefined);assert.ok(!distant.es.some(u=>hasStatus(distant.b,u,'disrupted')));
});

test('Volley exploits effective control at distance and penetrates physical defense without reducing discipline',()=>{
 const x=scene('volley'),u=x.us[1];Object.assign(x.u,{x:0,y:0});Object.assign(u,{x:4,y:3});setStatus(x.b,x.enemy,'disrupted',8,source(x.u));assert.ok(Math.abs(bondDamage(x.b,u,x.enemy,'basic')-1.2*1.15)<1e-9);assert.equal(bondDefenseIgnore(x.b,u,x.enemy,'basic'),.35);assert.equal(bondDefenseIgnore(x.b,u,x.enemy,'intellect'),0);const hit=basic(x,u)[0];assert.ok(hit.damage>0);
 x.enemy.x=5;assert.equal(bondDefenseIgnore(x.b,u,x.enemy,'basic'),0);assert.equal(bondDamage(x.b,u,x.enemy,'basic'),1);
});

test('Lure taunts immediately and slows nearby companions one tick later while isolated hits grant Skirmish phase',()=>{
 const x=findProc('lure','taunt',x=>Object.assign(x.es[1],{x:7,y:3}));assert.equal(x.enemy.statuses.taunt.sourceId,x.u.id);assert.ok(!hasStatus(x.b,x.es[1],'slow'));assert.equal(x.u.lureAims.length,1);x.u.cooldown=999;stepBattle(x.b);assert.ok(hasStatus(x.b,x.es[1],'slow'));assert.ok(!hasStatus(x.b,x.u,'phase'));
 const isolated=scene('skirmish');basic(isolated);assert.ok(hasStatus(isolated.b,isolated.u,'phase'));assert.equal(isolated.u.statuses.phase.until,isolated.b.tick+3);assert.doesNotThrow(()=>validateSave(structuredClone(isolated.state)));
 const protectedEnemy=scene('lure');setStatus(protectedEnemy.b,protectedEnemy.enemy,'resolve',8);for(let i=0;i<3;i++)basic(protectedEnemy);assert.ok(!hasStatus(protectedEnemy.b,protectedEnemy.enemy,'taunt'));
});

test('Fire procs use the shared bounded burn and top-tier spread preserves original per-layer power and attribution',()=>{
 const x=findProc('fire','burn');assert.equal(x.enemy.statuses.burn.sourceId,x.u.id);assert.equal(x.enemy.statuses.burn.stacks,1);assert.ok(x.enemy.statuses.burn.baseAmount>0);
 for(let i=0;i<12;i++)basic(x);assert.ok((x.enemy.statuses.burn?.stacks||0)<=3);assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));
 const y=scene('fire'),original=y.us[5];Object.assign(y.es[1],{x:7,y:3});for(let i=0;i<3;i++)setStatus(y.b,y.enemy,'burn',8,{...source(original),amount:50});for(let i=0;i<3;i++)stepBattle(y.b);assert.ok(!hasStatus(y.b,y.es[1],'burn'));stepBattle(y.b);const burn=y.es[1].statuses.burn;assert.equal(burn.baseAmount,50);assert.equal(burn.amount,50);assert.equal(burn.stacks,1);assert.equal(burn.sourceId,original.id);assert.ok(burn.until<=y.enemy.statuses.burn.until);assert.equal(y.u.bondState.fireSpreadReady,8);assert.doesNotThrow(()=>validateSave(structuredClone(y.state)));
});

test('Chain links burning enemies through actual hits then conserves one transmission budget without recursion or DOT transmission',()=>{
 for(const side of [0,1]){const x=scene('chain',side),u=x.us[1];Object.assign(x.u,{x:0,y:0});Object.assign(u,{x:4,y:3});Object.assign(x.es[1],{x:7,y:3});Object.assign(x.es[2],{x:6,y:4});setStatus(x.b,x.enemy,'burn',10,{...source(x.u),amount:1});basic(x,u);assert.ok(x.es.slice(0,3).every(v=>hasStatus(x.b,v,'link')));assert.equal(new Set(x.es.slice(0,3).map(v=>v.statuses.link.group)).size,1);assert.equal(u.bondState.linkReady,x.b.tick+5);
  assert.equal(u.contribution.control,3,'each of the three actual links earns one control contribution');
  const direct=basic(x,u).find(e=>e.to===x.enemy.id),transfers=x.b.effects.filter(e=>e.text==='连环传导');assert.equal(transfers.length,2);assert.equal(transfers.reduce((n,e)=>n+e.damage,0),Math.round(direct.damage*.4));assert.ok(Math.abs(transfers[0].damage-transfers[1].damage)<=1);
  assert.equal(u.contribution.control,3,'active links and damage transmissions earn no additional control');
  stepBattle(x.b);assert.ok(!x.b.effects.some(e=>e.text==='连环传导'));assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));
 }
});

const escortShield=Math.floor(4000*D.bondEscort.shieldFraction.at(-1));
function guardScene(side=0){const x=scene('escort',side),recipient=x.us[1];Object.assign(recipient,{x:4,y:3});Object.assign(x.u,{x:4,y:2});hp(recipient,1600);x.enemy.intent=100;return {...x,recipient};}
test('Escort shields actual adjacent low-strength allies without healing them or disabling Backwater, and observes cooldown',()=>{
 for(const side of [0,1]){const x=guardScene(side);x.u.intent=20;x.recipient.intent=90;stepBattle(x.b);assert.equal(shieldAmount(x.b,x.recipient),escortShield);assert.equal(x.recipient.hp,1600);assert.equal(x.u.bondState.escortReady,7);assert.ok(bondAttributes(x.b,x.recipient).attack.some(a=>a.label==='背水反击'));stepBattle(x.b);assert.equal(shieldAmount(x.b,x.recipient),escortShield);assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));}
 const x=guardScene();hp(x.recipient,1601);stepBattle(x.b);assert.equal(shieldAmount(x.b,x.recipient),0);hp(x.recipient,1600);x.u.statuses.confuse={until:10};stepBattle(x.b);assert.equal(shieldAmount(x.b,x.recipient),0);
});

test('a surviving top-tier broken shield grants actionable damage immunity exactly once, including DOT, and resumes',()=>{
 for(const side of [0,1]){const x=guardScene(side);stepBattle(x.b);setStatus(x.b,x.recipient,'burn',2,{...source(x.enemy),amount:escortShield+50});stepBattle(x.b);assert.equal(x.recipient.hp,1550);assert.equal(x.recipient.bondState.escortInvincibleUsed,true);assert.ok(hasStatus(x.b,x.recipient,'invincible'));const copy=validateSave(structuredClone(x.state));x.recipient.cooldown=0;copy.battle.sides[side].units[1].cooldown=0;stepBattle(x.b);stepBattle(copy.battle);assert.deepEqual(x.state,copy);assert.equal(x.recipient.hp,1550);assert.ok(x.b.effects.some(e=>e.from===x.recipient.id&&!e.skill&&!e.ongoing&&e.damage>0));
  for(let i=0;i<4;i++)stepBattle(x.b);assert.equal(x.b.tick,7);assert.ok(!hasStatus(x.b,x.recipient,'invincible'));assert.equal(shieldAmount(x.b,x.recipient),escortShield);setStatus(x.b,x.recipient,'burn',2,{...source(x.enemy),amount:escortShield+50});stepBattle(x.b);assert.ok(!hasStatus(x.b,x.recipient,'invincible'));assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));
 }
});

test('shield expiry and lethal damage batches cannot award invulnerability or resurrect troops',()=>{
 const expired=guardScene();for(let i=0;i<5;i++)stepBattle(expired.b);assert.equal(shieldAmount(expired.b,expired.recipient),0);assert.equal(expired.recipient.bondState.escortInvincibleUsed,undefined);
 const dead=guardScene();stepBattle(dead.b);setStatus(dead.b,dead.recipient,'burn',3,{...source(dead.enemy),amount:escortShield+50});setStatus(dead.b,dead.recipient,'plague',3,{...source(dead.enemy),amount:1600});stepBattle(dead.b);assert.equal(dead.recipient.status,'defeated');assert.equal(dead.recipient.hp,0);assert.equal(dead.recipient.bondState.escortInvincibleUsed,undefined);assert.ok(!hasStatus(dead.b,dead.recipient,'invincible'));assert.doesNotThrow(()=>validateSave(structuredClone(dead.state)));
});

test('all new offensive statuses respect full Valor while saved cooldowns and guard provenance reject corruption',()=>{
 for(const key of ['doubt','lure','fire','crusher']){const x=scene(key,0,'archer',['吕布','赵云','典韦','许褚','马超']);x.enemy.intent=90;for(let i=0;i<7;i++)basic(x);assert.ok(!['disrupted','taunt','burn','armorBreak'].some(k=>hasStatus(x.b,x.enemy,k)));}
 const x=guardScene();stepBattle(x.b);const bad=structuredClone(x.state);bad.battle.sides[0].units[1].statuses.shield.layers[0].bondGuardTier=4;assert.throws(()=>validateSave(bad));x.u.bondState.escortReady=x.b.tick+7;assert.equal(validBondState(x.u,x.b.tick),false);assert.throws(()=>validateSave(structuredClone(x.state)));
});

test('six combinations continue identically from real battle saves with their trigger records intact',()=>{
 for(const key of Object.keys(teams)){const x=scene(key);for(const u of x.b.sides.flatMap(s=>s.units)){delete u.statuses.root;u.cooldown=0;u.skillReady=Object.fromEntries(unitTactics(u).map(s=>[s.id,0]));}for(let i=0;i<18&&!x.b.result;i++)stepBattle(x.b);const copy=validateSave(structuredClone(x.state));for(let i=0;i<20&&!x.b.result;i++){stepBattle(x.b);stepBattle(copy.battle);}assert.deepEqual(x.state,copy);}
});

import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {pulseBondCombos} from '../bond-combos.mjs';
test('stronger Chain can replace Pang Tong strength, without stacking or inheriting the old lifetime',()=>{
 const x=scene('chain'),u=x.us[1];Object.assign(x.u,{x:0,y:0});Object.assign(u,{x:4,y:3});Object.assign(x.es[1],{x:7,y:3});
 for(const v of [x.enemy,x.es[1]])setStatus(x.b,v,'link',20,{group:'previous',fraction:.2});
 setStatus(x.b,x.enemy,'burn',10,{...source(u),amount:1});basic(x,u);
 assert.equal(x.enemy.statuses.link.fraction,.4);assert.equal(x.enemy.statuses.link.until,x.b.tick+4);
 assert.equal(x.enemy.statuses.link.group,x.es[1].statuses.link.group);assert.notEqual(x.enemy.statuses.link.group,'previous');
 const original=structuredClone(x.enemy.statuses.link);setStatus(x.b,x.enemy,'link',20,{group:'weaker',fraction:.2});assert.deepEqual(x.enemy.statuses.link,original);
 assert.doesNotThrow(()=>validateSave(structuredClone(x.state)));
});

test('Escort support stops outside its radius and ignores withdrawing sources',()=>{
 const ids=Object.entries(BOND_ASSIGNMENTS).filter(([,a])=>a.bondEscort).slice(0,3).map(([id])=>id),units=ids.map((id,i)=>({...makeOfficer(id,3000,0,10),side:0,hp:3000,maxHp:3000,status:'active',x:i+2,y:3,statuses:{},bondState:{}}));
 const b={tick:0,sides:[{units},{units:[]}]},target={...makeOfficer('person-1',3000,0,1),side:0,hp:1200,maxHp:3000,status:'active',x:3,y:4,statuses:{},bondState:{}};b.sides[0].units.push(target);assert.ok(sideBonds(b,0).bondEscort?.tier);assert.equal(bondProtection(b,target,'basic'),1);
 const api={signal:()=>{}};for(const u of units.filter(u=>u!==target))pulseBondCombos(b,u,null,api);assert.ok(shieldAmount(b,target)>0);assert.equal(target.hp,1200);
 target.statuses={};target.x=13;b.tick=6;for(const u of units.filter(u=>u!==target))pulseBondCombos(b,u,null,api);assert.equal(shieldAmount(b,target),0);
 target.x=3;for(const u of units.filter(u=>u!==target)){u.withdrawing=true;pulseBondCombos(b,u,null,api);}assert.equal(shieldAmount(b,target),0);
});
