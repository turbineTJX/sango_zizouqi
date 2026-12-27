import './helpers/library-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {lockDeployment,stepBattle,validateSave,planBattleCouncilAI,syncCombatForm} from '../engine.mjs';
import {unitTactics,setStatus,TACTICS_BOOK,tacticOpening,basicSupportTargets,famousTargets} from '../tactics.mjs';
import {tacticHolder} from './helpers/current-battle.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {configureReserveEntry,previewReserveEntry,planReserveEntriesAI} from '../reserve-entry.mjs';
import {tacticShapeTargets,tacticRay} from '../tactic-positioning.mjs';
import {BATTLE_MAPS} from '../data/design/battle-maps.mjs';
import {blockedTerrain,terrainAt} from '../battlefield.mjs';
import {hexNeighbors,hexBeyond,insideHexGrid} from '../hex-grid.mjs';
import {createDecoy,decoyTargets} from '../battle-status-rules.mjs';
import {currentBattle,readyCurrent} from './helpers/current-battle.mjs';
import {canOccupy} from '../battlefield.mjs';

for(const lastUnit of [false,true])test('交错舷射击溃已检查过的蓄势者，当步可存读档：'+(lastUnit?'野战结束':'友军仍在场'),()=>{
 const p=currentBattle('broadside','ship',{side:1}),{state,b,target}=p;
 for(const v of b.sides.flatMap(s=>s.units))setStatus(b,v,'root',999);
 Object.assign(target,{hp:83,battleDamage:target.initial-83});
 if(lastUnit)for(const v of b.sides[target.side].units)if(v!==target){
  Object.assign(v,{hp:0,battleDamage:v.initial,status:'defeated'});
 }
 const step=battle=>stepBattle(battle,{aiSides:[]});
 readyCurrent(p,'broadside');step(b);
 readyCurrent({u:target},'broadside');step(b);
 assert.equal(p.u.tacticAim.resolveAt,3);assert.equal(target.tacticAim.resolveAt,4);
 const pending=structuredClone(target.tacticAim),paid=target.tacticCasts.broadside;
 const copy=validateSave(structuredClone(state));
 step(b);step(copy.battle);
 assert.deepEqual(b,copy.battle);
 assert.equal(target.status,'defeated');assert.equal(!!b.result,lastUnit);
 assert.equal(target.tacticAim,null);assert.equal(target.field.pending,undefined);
 assert.equal(target.tacticCasts.broadside,paid);
 const after=validateSave(structuredClone(state));
 const broken=structuredClone(after);
 broken.battle.sides[target.side].units.find(v=>v.id===target.id).tacticAim=pending;
 assert.throws(()=>validateSave(broken),/战法蓄势或锁定覆盖格无效/);
 assert.equal(b.effects.filter(e=>e.from===target.id&&e.text==='蓄势中断').length,1);
 if(!lastUnit){
  step(b);step(after.battle);
  assert.deepEqual(b,after.battle);
  assert.ok(!b.effects.some(e=>e.from===target.id));
 }
});

function scene(skill='longbow-shot',type='longbow',{side=0,allies=1,enemies=4}={}){
 const caster=tacticHolder(skill,type,[],false),ids=OFFICER_CATALOG.filter(o=>o.id!==caster).map(o=>o.id);
 const entry=(id,type='archer')=>({id,type,troops:3000,level:10});
 const own=[entry(caster,type),...ids.splice(0,allies-1).map(id=>entry(id))],enemy=ids.slice(0,enemies).map(id=>entry(id));
 const state=generateBattle({...defaultCustomBattle(),seed:81527,terrain:'land',mapId:'plain-open',battleKind:'field',events:[],ownTeam:side?enemy:own,enemyTeam:side?own:enemy});
 const b=state.battle;assert.equal(lockDeployment(b),null);
 const u=b.sides[side].units.find(u=>u.id===caster),friends=b.sides[side].units.filter(v=>v!==u),foes=b.sides[1-side].units;
 const x=n=>side?13-n:n;
 Object.assign(u,{x:x(4),y:3});
 friends.forEach((v,i)=>Object.assign(v,{x:x(2),y:i+1}));
 foes.forEach((v,i)=>Object.assign(v,{x:x(6+i%3),y:i<3?3:6}));
 for(const v of b.sides.flatMap(s=>s.units)){v.cooldown=999;v.intent=0;v.skillReady=Object.fromEntries(unitTactics(v).map(s=>[s.id,999]));setStatus(b,v,'root',999);}
 return {state,b,u,friends,foes,side,x};
}
function launch(p,skill){
 const s=TACTICS_BOOK[skill];assert.ok(p.u.tactics.includes(skill));p.u.intent=Math.max(s.threshold,s.intentCost);p.u.skillReady[skill]=0;
 stepBattle(p.b,{aiSides:[]});assert.equal(p.u.tacticCasts[skill],1);return s;
}
function settle(p){while(p.u.tacticAim&&!p.b.result)stepBattle(p.b,{aiSides:[]});}
function resume(p,n=8){const copy=validateSave(structuredClone(p.state));for(let i=0;i<n;i++){stepBattle(p.b,{aiSides:[]});stepBattle(copy.battle,{aiSides:[]});}assert.deepEqual(p.state,copy);}


for(const skill of ['unique-person-433','unique-person-516','unique-person-290','unique-person-558','unique-person-246','unique-person-603','unique-person-661','undermine'])test(skill+' locks its area on both sides, can miss and can hit a replacement',()=>{
 for(const side of [0,1])for(const replace of [false,true]){
  const p=scene(skill,'spear',{side,enemies:2}),s=TACTICS_BOOK[skill];
  Object.assign(p.foes[0],{x:p.x(5),y:3,intent:100});Object.assign(p.foes[1],{x:p.x(10),y:6,intent:100});
  launch(p,skill);assert.ok(p.u.tacticAim);const aim=structuredClone(p.u.tacticAim);
  assert.equal(p.foes[0].hp,p.foes[0].initial,'no instant damage');validateSave(structuredClone(p.state));
  Object.assign(p.foes[0],{x:p.x(11),y:7});if(replace)Object.assign(p.foes[1],aim.point);
  settle(p);assert.equal(p.foes[0].hp,p.foes[0].initial);assert.equal(p.foes[0].intent,100);
  if(replace){if(skill==='undermine')assert.ok(p.foes[1].intent<100);else assert.ok(p.foes[1].hp<p.foes[1].initial);}
  else {
   assert.ok(p.b.effects.some(e=>e.from===p.u.id&&e.missed));
   assert.ok(p.b.logs.some(l=>l.kind==='tactic'&&l.text.includes(s.name)&&l.text.includes('锁定区域：落空')));
  }
  assert.equal(p.u.tacticCasts[skill],1);resume(p);
 }
});
test('Guan Yu checks current negative status only, never records or stacks openings',()=>{
 const s=TACTICS_BOOK['unique-person-99'],b={tick:10},u={statuses:{}};
 assert.equal(tacticOpening(b,s,u).setup,false);
 for(const key of ['burn','weaken','stun','root','armorBreak','plague']){
  u.statuses={[key]:{until:11}};assert.equal(tacticOpening(b,s,u).scale,.9,key);
  b.tick=11;assert.equal(tacticOpening(b,s,u).setup,false);b.tick=10;
 }
 u.statuses={weaken:{until:12},armorBreak:{until:12}};assert.equal(tacticOpening(b,s,u).scale,.9);
 u.statuses={ward:{until:12}};assert.equal(tacticOpening(b,s,u).setup,false);
});
test('all hostile multi-target tactics have locked geometry; support remains immediate',()=>{
 for(const s of Object.values(TACTICS_BOOK)){
  if(s.targets>1&&s.mode!=='support'||['bombard','broadside','undertow','wildfire','scatter','cleave','thrust'].includes(s.effect))assert.ok(s.geometry,s.name);
  if(s.mode==='support')assert.equal(s.geometry,undefined,s.name);
 }
});
for(const [skill,type]of [['bombard','siege'],['broadside','ship']])test(skill+' uses its real equipped form and can miss without a second target search',()=>{
 const p=currentBattle(skill,type),{b,u,target}=p;
 for(const v of b.sides.flatMap(s=>s.units))setStatus(b,v,'root',999);
 readyCurrent(p,skill);stepBattle(b,{aiSides:[]});assert.ok(u.tacticAim);
 const aim=structuredClone(u.tacticAim),hp=target.hp;
 const destinations=[];for(let y=0;y<8;y++)for(let x=0;x<14;x++)if(canOccupy(b,target,x,y)&&!aim.cells.some(c=>c.x===x&&c.y===y)&&!b.sides.flatMap(s=>s.units).some(v=>v.x===x&&v.y===y))destinations.push({x,y});
 assert.ok(destinations.length);Object.assign(target,destinations.at(-1));
 while(u.tacticAim)stepBattle(b,{aiSides:[]});assert.equal(target.hp,hp);assert.equal(u.tacticCasts[skill],1);
 assert.ok(!b.effects.some(e=>e.from===u.id&&e.to===target.id&&e.damage>0));
});

function shipChain(side,positions){
 const x=currentBattle('chain','fightingShip',{side,seed:945891,enemyTypes:Array(positions.length).fill('ship')});
 const foes=x.b.sides[1-side].units;
 foes.forEach((t,i)=>Object.assign(t,{x:positions[i][0],y:positions[i][1]}));
 for(const t of [x.u,x.ally,...foes]){
  assert.ok(canOccupy(x.b,t,t.x,t.y));
  syncCombatForm(x.b,t);
  setStatus(x.b,t,'root',99);
 }
 readyCurrent(x,'chain');
 x.u.intent=TACTICS_BOOK.chain.threshold;
 return {...x,foes};
}
function lockChain(x){
 stepBattle(x.b,{aiSides:[]});
 assert.equal(x.u.tacticCasts.chain,1);
 assert.equal(x.u.tacticAim.skillId,'chain');
 return x.u.tacticAim;
}
test('斗舰连锁优先三队，其次两队，单个残兵不能抢占选区',()=>{
 for(const side of [0,1])for(const useThree of [true,false]){
  const positions=useThree?[[2,3],[2,4],[6,3],[6,4],[5,4]]:[[2,3],[6,3],[6,4]];
  const x=shipChain(side,positions),group=x.foes.slice(useThree?2:1);
  x.foes[0].hp-=100;x.foes[0].battleDamage=100;
  const aim=lockChain(x);
  assert.ok(group.some(t=>t.id===aim.targetId));
  settle(x);
  assert.deepEqual(x.foes.filter(t=>t.statuses.link),group);
  assert.equal(new Set(group.map(t=>t.statuses.link.group)).size,1);
  assert.ok(group.every(t=>t.statuses.link.until===x.b.tick+TACTICS_BOOK.chain.steps+1));
 }
});
test('斗舰连锁后普攻组内成员向另一队传导20%，攻击组外目标不传导',()=>{
 for(const side of [0,1])for(const attackMember of [true,false]){
  const x=shipChain(side,[[2,3],[6,3],[6,4]]);
  const [isolated,member,other]=x.foes,target=attackMember?member:isolated;
  target.hp-=100;target.battleDamage=100;
  lockChain(x);settle(x);
  x.u.cooldown=0;stepBattle(x.b,{aiSides:[]});
  const hits=x.b.effects.filter(e=>e.from===x.u.id&&e.damage>0);
  const direct=hits.find(e=>e.to===target.id&&e.text!=='连环传导');
  assert.ok(direct);
  const transfers=hits.filter(e=>e.text==='连环传导');
  assert.deepEqual(transfers.map(e=>[e.to,e.damage]),attackMember?[[other.id,Math.round(direct.damage*.2)]]:[]);
 }
});
test('斗舰连锁在锁区内重新计算成员，移出或获得魔免后只剩一队则落空',()=>{
 for(const side of [0,1])for(const result of ['leave','replace','immune']){
  const x=shipChain(side,[[2,3],[6,3],[6,4]]),aim=lockChain(x);
  const anchor=x.foes.find(t=>t.id===aim.targetId),partner=x.foes.find(t=>t!==x.foes[0]&&t!==anchor);
  if(result==='immune')setStatus(x.b,anchor,'magicImmune',10);
  else{
   Object.assign(anchor,{x:8,y:3});syncCombatForm(x.b,anchor);
   if(result==='replace'){Object.assign(x.foes[0],aim.point);syncCombatForm(x.b,x.foes[0]);}
  }
  settle(x);assert.equal(x.u.tacticCasts.chain,1);assert.ok(!anchor.statuses.link);
  if(result==='replace'){
   assert.ok(partner.statuses.link);assert.equal(partner.statuses.link.group,x.foes[0].statuses.link.group);
  }else{
   assert.ok(x.foes.every(t=>!t.statuses.link));
   assert.ok(x.b.effects.some(e=>e.from===x.u.id&&e.missed&&e.text==='落空'));
  }
 }
});
test('斗舰连锁只给可受影响者占用名额，可覆盖弱旧组，等强或更强旧组保留',()=>{
 for(const protection of ['immune','equal','strong']){
  const x=shipChain(0,[[6,3],[5,3],[6,4],[7,3]]);
  const [anchor,weak,second,third]=x.foes;
  if(protection==='immune')setStatus(x.b,anchor,'magicImmune',40);
  else setStatus(x.b,anchor,'link',40,{group:'old',...(protection==='strong'?{fraction:.4}:{})});
  const old=structuredClone(anchor.statuses.link);
  setStatus(x.b,weak,'link',40,{group:'weak',fraction:.1});
  setStatus(x.b,third,'invincible',10);
  setStatus(x.b,x.u,'taunt',10,{sourceId:anchor.id});
  assert.equal(lockChain(x).targetId,anchor.id);settle(x);
  assert.deepEqual(anchor.statuses.link,old);
  assert.ok(weak.statuses.link);assert.notEqual(weak.statuses.link.group,'weak');
  assert.equal(weak.statuses.link.until,x.b.tick+TACTICS_BOOK.chain.steps+1);
  assert.equal(weak.statuses.link.group,second.statuses.link.group);
  assert.equal(weak.statuses.link.group,third.statuses.link.group);
 }
});
test('斗舰连锁遇到孤立嘲讽或只有一个有效成员时保留次数',()=>{
 for(const side of [0,1])for(const restriction of ['taunt','immune','existing']){
  const x=shipChain(side,[[2,3],[6,3],[6,4]]),[isolated,,partner]=x.foes;
  if(restriction==='taunt')setStatus(x.b,x.u,'taunt',10,{sourceId:isolated.id});
  else if(restriction==='immune')setStatus(x.b,partner,'magicImmune',10);
  else setStatus(x.b,partner,'link',10,{group:'old'});
  stepBattle(x.b,{aiSides:[]});
  assert.equal(x.u.tacticCasts.chain||0,0);
  assert.ok(!x.u.tacticAim);assert.equal(x.u.skillReady.chain,0);
 }
});
