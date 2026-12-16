import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {planBattleCouncilsAI,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {STATUS_DEFINITIONS,REMEDIES,CONTROL_STATUSES} from '../data/design/battle-statuses.mjs';
import {STATUS_BODY_CHANNELS} from '../battle-unit-motion.mjs';
import {STATUS_ANIMATIONS,paintStatusAnimations} from '../battle-status-animation.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {setStatus,unitTactics} from '../tactics.mjs';

const expected={shield:'护盾',ward:'减伤',invincible:'无敌',phalanx:'方阵',stun:'眩晕',confuse:'混乱',seal:'封技',resolve:'坚定',burn:'灼烧',armorBreak:'破甲',burningAttack:'燃击',rapidAdvance:'突进'};
function render(keys,time=1,reduced=false,state={}){
 const ops=[],ctx=new Proxy({},{
  get:(_,op)=>(...args)=>ops.push([op,...args]),
  set:(_,op,value)=>{ops.push([op,value]);return true;},
 });
 const statuses=keys.map(key=>({key,state}));
 paintStatusAnimations({ctx,reduced,mode:'full'},{id:'u',statuses},[{x:40,y:25,size:24}],60,time);
 return ops;
}
test('正式规则、逐兵动作和持续动画使用完全相同的十二种状态',()=>{
 assert.deepEqual(Object.fromEntries(Object.entries(STATUS_DEFINITIONS).map(([key,d])=>[key,d.name])),expected);
 for(const m of [STATUS_BODY_CHANNELS,STATUS_ANIMATIONS])assert.deepEqual(Object.keys(m).sort(),Object.keys(expected).sort());
 assert.deepEqual(CONTROL_STATUSES,['stun','confuse','seal']);
 assert.ok(Object.values(REMEDIES).flat().every(k=>Object.hasOwn(expected,k)));
 const marks=new Set();
 for(const key of Object.keys(expected)){
  const frame=render([key]);
  assert.ok(frame.some(([op])=>op==='stroke'||op==='fill'),key);
  assert.deepEqual(render([key],1,false,{sourceCommand:'swift',sourceName:'军略',layers:[{sourceCommand:'fortify'}]}),frame);
  assert.notDeepEqual(render([key],1.3),frame,key);
  assert.deepEqual(render([key],1,true),render([key],1.3,true),key);
  marks.add(JSON.stringify(frame));
 }
 assert.equal(marks.size,12);
});
test('同一批状态按固定次序绘制，叠加时产生独有的形状和火星',()=>{
 const count=(keys,op='stroke',stacks=1)=>render(keys,1,false,{stacks}).filter(([name])=>name===op).length;
 for(const [a,b] of [['burn','shield'],['burn','stun'],['armorBreak','shield'],['burningAttack','rapidAdvance']]){
  assert.deepEqual(render([a,b]),render([b,a]));
  assert.ok(count([a,b])>count([a])+count([b]),a+' + '+b);
 }
 const wall=render(['phalanx','shield']);
 assert.deepEqual(wall,render(['shield','phalanx']));
 assert.ok(wall.some(([op,v])=>op==='strokeStyle'&&v==='#69dcff'));
 assert.ok(!wall.some(([op,v])=>op==='strokeStyle'&&v==='#87e3ff'),'护盾沿方阵盾缘发光，不再叠画第二面盾');
 assert.equal(count(['burn','rapidAdvance'],'transform'),1);
 assert.equal(count(['burn'],'transform'),0);
 assert.deepEqual([1,2,3,4].map(n=>count(['burn'],'stroke',n)),[1,2,3,3]);
});
test('方阵只在当前迎敌一侧架盾，转向后换边，叠加护盾仍共用同一排',()=>{
 for(const facing of [1,-1]){
  const anchors=[0,1,2,3,4,5,6,7,8].map(i=>({x:100+i%3*20,y:60+Math.floor(i/3)*10,size:24,facing}));
  const before=structuredClone(anchors),positions=[];
  const ctx=new Proxy({}, {get:(_,op)=>(x,y)=>{if(op==='translate'&&x>=100)positions.push([x,y]);}});
  paintStatusAnimations({ctx},{id:'test',statuses:[{key:'phalanx'},{key:'shield'}]},anchors,60,1);
  const front=[60,70,80].map(y=>[120+20*facing,y]);
  assert.deepEqual(positions,[...front,...front]);
  assert.deepEqual(anchors,before);
 }
});
const teams=['246 290 433 99 636 668','shao tian liao 661 137 chu','366 54 186 40 45 181'].map(ids=>ids.split(' ').map((id,i)=>({
 id:/^[0-9]+$/.test(id)?'person-'+id:id,type:['archer','archer','cavalry','halberd','spear','spear'][i],troops:4000,level:10,retreatAt:null,
})));
const roles=team=>({leader:team[0].id,advisor:team[1].id});
function play(ownTeam,enemyTeam,seed){
 const s=createScenario('custom-battle',seed,0,null,{seed,terrain:'land',ownTeam,enemyTeam,ownTeamRoles:roles(ownTeam),enemyTeamRoles:roles(enemyTeam)});
 planBattleCouncilsAI(s.battle,[0,1]);lockDeployment(s.battle);return s;
}
test('已合并的状态不能从施加入口或战斗存档重新进入正式规则',()=>{
 const s=play(teams[0],teams[1],5119),b=s.battle,u=b.sides[0].units[0];
 validateSave(s);
 for(const key of ['phase','swiftRush','pursuit','attackSlow','hunger','camp','bulwark','escort','regrowth','constructor']){
  assert.equal(setStatus(b,u,key,2),false,key);
  u.statuses[key]={until:3};
  assert.throws(()=>validateSave(s),/状态/,key);
  delete u.statuses[key];
 }
 for(const key of ['rapidAdvance','invincible']){
  u.statuses[key]={until:3};
  assert.throws(()=>validateSave(s),/来源/,key);
  delete u.statuses[key];
 }
 const base=unitAttributes(u,b);
 setStatus(b,u,'rapidAdvance',3);
 const fast=unitAttributes(u,b);
 assert.ok(fast.move>base.move);assert.equal(fast.attackInterval,base.attackInterval);
 setStatus(b,u,'ward',3,{percent:20});assert.ok(unitAttributes(u).damageReduction>0);
});
test('燃击保留原普攻伤害类型，附加谋略伤害并叠火，不改变出手间隔',()=>{
 const row=(id,type)=>({id,type,level:10,troops:4000,retreatAt:null});
 const s=createScenario('custom-battle',222,0,null,{seed:222,terrain:'land',ownTeam:[row('person-246','archer')],enemyTeam:[row('shao','spear')]});
 lockDeployment(s.battle);
 const shoot=lit=>{
  const b=structuredClone(s.battle),[u,t]=b.sides.map(a=>a.units[0]);
  for(const a of [u,t]){
   a.skillReady=Object.fromEntries(unitTactics(a).map(x=>[x.id,999]));a.y=3;
  }
  u.cooldown=0;t.cooldown=10;u.x=5;t.x=7;setStatus(b,t,'phalanx',10);
  if(lit)setStatus(b,u,'burningAttack',12,{powerStat:'strategyPower',rate:6/280+.04});
  stepBattle(b,{aiSides:[]});
  return {hit:b.effects.find(e=>e.from===u.id&&e.to===t.id),cooldown:u.cooldown,burn:t.statuses.burn};
 };
 const plain=shoot(false),lit=shoot(true);
 assert.equal(plain.hit.damageKind,'force');assert.equal(lit.hit.damageKind,'force');
 assert.ok(lit.hit.damage>plain.hit.damage);assert.equal(lit.cooldown,plain.cooldown);
 assert.equal(plain.burn,undefined);assert.equal(lit.burn.stacks,1);assert.equal(lit.burn.sourceId,'person-246');
});

test('三组正式编队两两换边，整场只出现正式状态，中途存读后结算一致',()=>{
 let seed=5121;const seen=new Set(),step=b=>stepBattle(b,{aiSides:[0,1]});
 for(const own of teams)for(const enemy of teams)if(own!==enemy){
  const s=play(own,enemy,seed++),b=s.battle;
  while(!b.result&&b.tick<480){
   const before=b.tick;step(b);assert.ok(b.tick>before||b.result);
   for(const side of b.sides)for(const u of side.units)for(const key of Object.keys(u.statuses)){
    assert.ok(Object.hasOwn(expected,key),key);seen.add(key);
   }
   if(b.tick===30&&!b.result){
    const restored=JSON.parse(JSON.stringify(s));validateSave(restored);
    step(restored.battle);step(b);
    assert.equal(JSON.stringify(restored.battle)===JSON.stringify(b),true,'读档续战 '+s.seed);
   }
  }
  assert.ok(b.result);validateSave(s);
 }
 for(const k of ['burn','shield','rapidAdvance','stun'])assert.ok(seen.has(k),k);
});
