import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {momentField} from '../scripts/officer-moments-lab.mjs';
import {sideGame,playerOrder,counters} from '../scripts/audit-officer-counterplay.mjs';
import {lockDeployment,stepBattle,validateSave,issueCommand} from '../engine.mjs';
import {setStatus} from '../battle-status-effects.mjs';
import {battleInspectionBriefMarkup} from '../battle-inspection-view.mjs';
import {pinningSpear} from '../engagement.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {resolveBranch} from '../branch-effects.mjs';
import {personalTactic} from '../tactics.mjs';

const options=key=>({key,seed:8913,swapped:true,heavy:true});
const get=(b,name)=>b.sides.flatMap(a=>a.units).find(u=>u.name===name);
function at(key,tick,p=options(key)){
 const s=sideGame(p),b=s.battle;
 assert.equal(lockDeployment(b),null);
 while(b.tick<tick){
  assert.ok(!b.result);
  stepBattle(b);
  if(b.tick<tick)playerOrder(b,p);
 }
 return s;
}

test('换边后只调整玩家，敌方保持默认首发、位置、任职和羁绊，双方总兵力不变',()=>{
 for(const key of Object.keys(counters)){
  const p=options(key),base=sideGame({...p,mode:'default'}).battle,player=sideGame(p).battle;
  assert.deepEqual(player.sides[1],base.sides[1]);
  assert.deepEqual(player.enemyCommand,base.enemyCommand);
  assert.equal(base.seed,player.seed);
  const budget=a=>a.units.reduce((n,u)=>n+u.initial,0);
  assert.equal(budget(base.sides[0]),budget(player.sides[0]));
  assert.equal(budget(player.sides[0]),budget(player.sides[1]));
  assert.deepEqual(player.sides[0].units.map(u=>u.id),base.sides[0].units.map(u=>u.id));
 }
});

test('张飞列阵强拦，吕布仍能打出横冲。枪阵被控后，无双可以再次发挥',()=>{
 const p={...options('melee'),seed:1};
 const s=at('melee',1,p),b=s.battle,lu=get(b,'吕布'),zhang=get(b,'张飞');
 // 固定为两军正面接触，避免依赖首发隐蔽改变后的行军路径。
 Object.assign(zhang,{x:6,y:7});Object.assign(lu,{x:7,y:7});
 zhang.intent=100;lu.cooldown=3;stepBattle(b);
 const formation=zhang.statuses.phalanx;
 delete zhang.statuses.phalanx;
 assert.equal(pinningSpear(b,lu),zhang);
 assert.equal(pinningSpear(b,lu,{braced:true}),undefined);
 zhang.statuses.phalanx=formation;
 assert.equal(pinningSpear(b,lu,{braced:true}),zhang);
 const original=JSON.stringify(b);
 assert.match(battleInspectionBriefMarkup(b,lu),/应对建议.*张飞.*无双/);
 assert.equal(JSON.stringify(b),original);
 validateSave(structuredClone(s));
 const speed=()=>unitAttributes(lu,b).attackInterval,base=speed();
 setStatus(b,lu,'rapidAdvance',4);
 setStatus(b,lu,'shield',4,{amount:500});
 setStatus(b,zhang,'armorBreak',4);
 assert.equal(speed(),base);
 // Isolate the same impact with and without a live interception. No changes
 // to combat state are made by the full-match runs above.
 function strike(){
  let damage=0,ward=false;
  lu.cooldown=2;
  resolveBranch(b,lu,personalTactic(lu,'breakout'),zhang,{targets:[zhang]},{
   eligible:()=>true,hit:(t,k)=>damage+=k,status:(t,k)=>{ward=k==='ward';},signal:()=>{},advance:()=>{},
  });
  return {damage,ward,remaining:lu.cooldown};
 }
 const blocked=strike();
 assert.ok(blocked.damage>0);assert.equal(blocked.ward,false);assert.equal(blocked.remaining,2);
 delete zhang.statuses.resolve;
 setStatus(b,zhang,'stun',2);
 assert.equal(pinningSpear(b,lu,{braced:true}),undefined);
 assert.equal(speed(),base*.6);
 assert.deepEqual(strike(),{damage:blocked.damage,ward:true,remaining:0});
});

test('原局敌军张辽被丁奉拦下，凌统摧坚记录真实夹击。读档一致，撤走枪兵即失去加成',()=>{
 const s=at('charge',47),b=s.battle,liao=get(b,'张辽'),ding=get(b,'丁奉');
 assert.equal(pinningSpear(b,liao),ding);
 assert.match(battleInspectionBriefMarkup(b,liao),/丁奉.*摧坚/);
 const save=validateSave(structuredClone(s)),free=structuredClone(b);
 for(const u of free.sides[0].units)if(u.type==='baier')setStatus(free,u,'stun',2);
 assert.equal(pinningSpear(free,get(free,'张辽')),undefined);
 stepBattle(b);stepBattle(save.battle);assert.deepEqual(save.battle,b);
 assert.ok(b.moments.some(m=>m.tick===48&&m.text.includes('丁奉拦骑，摧坚夹击')));
 const hit=state=>state.effects.find(e=>e.from===get(state,'凌统').id&&e.to===liao.id&&e.label==='摧坚'&&e.damage>0);
 stepBattle(free);assert.ok(hit(b).damage>hit(free).damage);
 validateSave(structuredClone(s));
});

test('抚军安众只扑灭真正救回伤兵的队伍，地面火场仍在',()=>{
 const s=at('fire',32),b=s.battle,src=get(b,'周瑜'),point={x:6,y:2,rotation:0};
 const lit=b.sides[0].units.filter(u=>u.statuses.burn);
 assert.equal(lit.length,4);
 const copy=validateSave(structuredClone(s)),fire=structuredClone(b.sides[1].field.fire);
 assert.ok(fire.length>0);
 for(const state of [b,copy.battle])assert.equal(issueCommand(state,'heal',point),null);
 assert.deepEqual(b,copy.battle);
 assert.ok(lit.every(u=>!u.statuses.burn&&u.healed>0));
 assert.deepEqual(b.sides[1].field.fire,fire);
 validateSave(structuredClone(s));
 const other=at('fire',32).battle;
 const full=get(other,'李典');
 full.hp=full.maxHp;full.battleDamage=0;full.healed=0;
 const outside=get(other,'曹彰');
 setStatus(other,outside,'burn',4,{amount:10,sourceId:src.id,sourceName:src.name});
 assert.equal(issueCommand(other,'heal',point),null);
 assert.ok(full.statuses.burn&&outside.statuses.burn);
 assert.ok(!get(other,'曹洪').statuses.burn);
});

test('换回周瑜一方，电脑按原优先序自行救治，也能扑灭身上的火',()=>{
 const s=sideGame({...options('fire'),swapped:false,heavy:false}),b=s.battle;
 assert.equal(lockDeployment(b),null);
 while(b.tick<31)stepBattle(b);
 const target=get(b,'于禁'),source=get(b,'周瑜');
 assert.ok(target.hp<target.maxHp);
 setStatus(b,target,'burn',4,{amount:10,sourceId:source.id,sourceName:source.name});
 assert.ok(target.statuses.burn);
 stepBattle(b);
 assert.equal(b.enemyCommand.lastCommand.key,'heal');
 assert.ok(target.healed>0&&!target.statuses.burn);
 validateSave(structuredClone(s));
});

test('应对建议不透露隐蔽部队，也不会替玩家预判随机结果',()=>{
 const {draft}=momentField('melee',{side:1});
 draft.enemyTeam[5].id='person-610'; // 李典与陈宫协助张辽，满足奇兵四点
 const s=generateBattle(draft),b=s.battle,lu=get(b,'吕布');
 assert.match(battleInspectionBriefMarkup(b,lu),/应对建议.*枪兵/);
 assert.equal(lockDeployment(b),null);
 const before=b.seed;
 lu.field.ambush=true;
 assert.doesNotMatch(battleInspectionBriefMarkup(b,lu),/应对建议|无双|横冲/);
 assert.equal(before,b.seed);
});
