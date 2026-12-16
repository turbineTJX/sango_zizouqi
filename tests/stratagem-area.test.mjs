import './helpers/library-orders.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,orderArmy,advanceTurn,startBattle,lockDeployment,issueCommand,commandUnavailableReason,COMMAND_RESOURCE,validateSave,stepBattle} from '../engine.mjs';
import {setStatus} from '../tactics.mjs';
import {STRATAGEMS,OFFICER_STRATAGEMS} from '../stratagems.mjs';
import {stratagemAreaContains,chooseStratagemPoint} from '../stratagem-area.mjs';
import {areaPreview,stratagemTargetIds} from '../stratagem-area-view.mjs';
import {appointTestCommanders} from './helpers/commanders.mjs';
function scene(leader='person-246',advisor='yu'){
 const s=newGame();appointTestCommanders(s,leader,advisor);orderArmy(s,'a1','guandu');advanceTurn(s);startBattle(s);lockDeployment(s.battle);s.battle.commandProgress=COMMAND_RESOURCE.capacity;return s;
}
test('circle and rotated rectangle use rendered geometry, inclusive boundary',()=>{
 const circle=STRATAGEMS.heal,rect=STRATAGEMS['zhou-redcliffs'],p={x:4,y:2};
 assert.ok(stratagemAreaContains(circle,p,{x:6,y:2}));
 assert.ok(!stratagemAreaContains(circle,p,{x:7,y:2}));
 assert.ok(stratagemAreaContains(rect,p,{x:6,y:2}));
 assert.ok(!stratagemAreaContains(rect,{...p,rotation:90},{x:6,y:2}));
 assert.ok(!stratagemAreaContains(rect,p,{x:4,y:4}));
 assert.ok(stratagemAreaContains(rect,{...p,rotation:90},{x:4,y:4}));
 assert.ok(!stratagemAreaContains(circle,p,{x:-1,y:2}));
});
test('missing, malformed and empty selection leave resources and effects unchanged',()=>{
 const b=scene().battle;
 for(const p of [null,{x:99,y:0},{x:2,y:2,rotation:45},{x:NaN,y:0},{x:0,y:0}]){
  const before=structuredClone(b);assert.ok(issueCommand(b,'zhou-redcliffs',p));assert.deepEqual(b,before);
 }
});
test('selection respects visible targets while allowing a formation on empty ground',()=>{
 const b=scene('person-246','person-290').battle;
 for(const u of b.sides[1].units.filter(u=>u.status==='active'))setStatus(b,u,'stealth',20);
 const before=structuredClone(b);
 assert.ok(commandUnavailableReason(b,'zhou-redcliffs'));
 assert.equal(commandUnavailableReason(b,'zhuge-eight'),null);assert.deepEqual(b,before);
 assert.equal(issueCommand(b,'zhuge-eight',{x:6,y:0}),null);
});
test('奇阵只在选区时标出候选，布阵当回合以地面区域反馈',()=>{
 const b=scene('person-246','person-290').battle,key='zhuge-eight',strategy=STRATAGEMS[key];
 const enemy=b.sides[1].units.find(u=>u.status==='active'),point={x:enemy.x,y:enemy.y};
 const preview=areaPreview(b,strategy,{point}),before=b.sides[1].units.map(u=>structuredClone(u.statuses));
 assert.ok(preview.targetIds.includes(enemy.id));
 assert.match(preview.controls,new RegExp('阵内可判定 '+preview.targetIds.length+' 队'));
 assert.equal(issueCommand(b,key,point),null);
 assert.deepEqual(stratagemTargetIds(b,key,point,{cast:true,fallback:preview.targetIds}),[]);
 assert.equal(b.stratagemZones[0].castTick,b.tick);
 assert.deepEqual(b.sides[1].units.map(u=>u.statuses),before);
});
test('fire only applies inside rectangle and does not concentrate excluded target budget',()=>{
 const s=scene(),b=s.battle,enemy=b.sides[1].units.filter(u=>u.status==='active');
 const p={x:enemy[0].x,y:enemy[0].y};
 const beforePreview=JSON.stringify(b),preview=areaPreview(b,STRATAGEMS['zhou-redcliffs'],{point:p});
 assert.equal(JSON.stringify(b),beforePreview);
 const clone=structuredClone(b);assert.equal(issueCommand(b,'zhou-redcliffs',p),null);
 const amount=enemy[0].statuses.burn.amount;
 assert.match(preview.controls,new RegExp('每队基础灼伤 '+amount+'/回合'));assert.match(preview.controls,/不是敌军兵力百分比/);
 const other=clone.sides[1].units.filter(u=>u.status==='active');other[0].x=2;other[0].y=2;
 assert.equal(issueCommand(clone,'zhou-redcliffs',{x:2,y:2}),null);
 assert.equal(other[0].statuses.burn.amount,amount);
 for(const u of other.slice(1))assert.equal(u.statuses.burn,undefined);
 for(const u of enemy)assert.equal(!!u.statuses.burn,stratagemAreaContains(STRATAGEMS['zhou-redcliffs'],p,u));
 const saved=validateSave(structuredClone(s));for(let i=0;i<8;i++){stepBattle(b);stepBattle(saved.battle);}assert.deepEqual(b,saved.battle);
 const broken=structuredClone(s);broken.battle.lastCommand.target.rotation=45;assert.throws(()=>validateSave(broken));
});
test('fire uses each target’s condition before ignition and the preview quotes the same damage',()=>{
 const b=scene().battle,s=STRATAGEMS['zhou-redcliffs'],units=b.sides[1].units.filter(u=>u.status==='active');
 const [free,trapped]=units;
 Object.assign(free,{x:8,y:2});Object.assign(trapped,{x:8,y:3});
 const point={x:8,y:3};
 for(const key of ['stun','burn','slow','root']){
   const copy=structuredClone(b),enemy=copy.sides[1].units.find(u=>u.id===trapped.id);
   setStatus(copy,enemy,key,5,key==='burn'?{amount:1,sourceId:free.id}:{});
   const preview=areaPreview(copy,s,{point});
   assert.equal(issueCommand(copy,'zhou-redcliffs',point),null);
   const half=copy.sides[1].units.find(u=>u.id===free.id).statuses.burn.baseAmount;
   const full=enemy.statuses.burn.baseAmount;
   if(key==='slow'||key==='root'){assert.equal(full,half,key);continue;}
   assert.ok(full>=half*2&&full<=half*2+1&&half>0,key);
   assert.ok(preview.controls.includes(half+'～'+full+'/回合'),key);
 }
});
test('healing uses real wounded budget, excludes reserve and outside allies; AI chooses first wounded',()=>{
 const b=scene('person-246','person-668').battle,units=b.sides[0].units.filter(u=>u.status==='active'),a=units[0],z=units.at(-1);
 assert.match(commandUnavailableReason(b,'heal'),/伤兵/);
 a.x=2;a.y=2;z.x=10;z.y=6;
 for(const u of [a,z]){u.hp-=1000;u.battleDamage+=1000;}
 assert.equal(commandUnavailableReason(b,'heal'),null);
 assert.deepEqual(chooseStratagemPoint(b,STRATAGEMS.heal,0),{x:2,y:2,rotation:0});
 assert.equal(issueCommand(b,'heal',{x:2,y:2}),null);assert.ok(a.healed>0&&a.healed<=350);assert.equal(z.healed,0);
});
test('enemy uses identical selected geometry',()=>{
 const b=scene().battle;b.sides[1].commanders=structuredClone(b.sides[0].commanders);b.sides[1].units=structuredClone(b.sides[0].units).map(u=>({...u,side:1}));
 b.enemyCommand.commandProgress=COMMAND_RESOURCE.capacity;
 const p={x:2,y:2};b.sides[0].units[0].x=2;b.sides[0].units[0].y=2;
 assert.equal(issueCommand(b,'zhou-redcliffs',p,1),null);
 for(const u of b.sides[0].units)assert.equal(!!u.statuses.burn,u.status==='active'&&stratagemAreaContains(STRATAGEMS['zhou-redcliffs'],p,u));
});
test('disrupt affects only selected active enemies and AI chooses effective coverage',()=>{
 const holder=STRATAGEMS.disrupt.roster[0];
 const b=scene(holder,'yu').battle,active=b.sides[1].units.filter(u=>u.status==='active'),a=active[0],z=active.at(-1);
 a.x=4;a.y=2;z.x=12;z.y=6;
 for(const u of b.sides[1].units)u.intent=80;
 const point=chooseStratagemPoint(b,STRATAGEMS.disrupt,0);
 assert.ok(active.filter(u=>stratagemAreaContains(STRATAGEMS.disrupt,point,u)).length>=active.filter(u=>stratagemAreaContains(STRATAGEMS.disrupt,{x:4,y:2},u)).length);
 assert.equal(issueCommand(b,'disrupt',{x:4,y:2}),null);
 assert.ok(a.statuses.stun);assert.equal(z.statuses.stun,undefined);
 for(const u of b.sides[1].units.filter(u=>u.status==='reserve'))assert.equal(u.statuses.stun,undefined);
});

test('target feedback preserves the pre-cast healing targets after wounds are treated',()=>{
 const b=scene('person-246','person-668').battle,u=b.sides[0].units.find(u=>u.status==='active');
 u.hp-=500;u.battleDamage+=500;const p={x:u.x,y:u.y},before=JSON.stringify(b);
 const targets=stratagemTargetIds(b,'heal',p);assert.deepEqual(targets,[u.id]);assert.equal(JSON.stringify(b),before);
 assert.equal(issueCommand(b,'heal',p),null);
 assert.deepEqual(stratagemTargetIds(b,'heal',p,{cast:true,fallback:targets}),[u.id]);
 assert.deepEqual(stratagemTargetIds(b,'heal',p),[]);
});

test('all-army target feedback excludes reserves and already protected troops',()=>{
 const b=scene('cao','yu').battle,active=b.sides[0].units.filter(u=>u.status==='active');
 const ids=stratagemTargetIds(b,'cao-wuchao');assert.deepEqual(ids,active.map(u=>u.id));
 assert.equal(issueCommand(b,'cao-wuchao'),null);
 assert.deepEqual(stratagemTargetIds(b,'cao-wuchao',null,{cast:true,fallback:ids}),ids);
 assert.deepEqual(stratagemTargetIds(b,'cao-wuchao'),[]);
});
test('火烧连营只由全场可灼烧敌军分摊，区外合法者也占一份',()=>{
 const b=scene().battle,point={x:3,y:6},enemies=b.sides[1].units.filter(u=>u.status==='active');
 enemies.forEach((u,i)=>Object.assign(u,i?{x:11,y:i-1}:point));
 const cast=(status,count)=>{
  const x=structuredClone(b),active=x.sides[1].units.filter(u=>u.status==='active');
  for(const u of active.slice(count))setStatus(x,u,status,20);
  const preview=areaPreview(x,STRATAGEMS['zhou-redcliffs'],{point});
  assert.deepEqual(preview.targetIds,[active[0].id]);assert.equal(issueCommand(x,'zhou-redcliffs',point),null);
  const amount=active[0].statuses.burn.amount;
  assert.match(preview.controls,new RegExp('每队基础灼伤 '+amount+'/回合'));assert.ok(active.slice(1).every(u=>!u.statuses.burn));
  return amount;
 };
 const single=cast('stasis',1);assert.ok(single>0);
 assert.equal(cast('magicImmune',1),single);
 const split=cast('magicImmune',2);assert.ok(single-2*split>=0&&single-2*split<=1);
});
