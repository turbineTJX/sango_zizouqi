import './helpers/library-statuses.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {formationDamageFactor,issueCommand,lockDeployment,stepBattle,settleBattle,validateSave,unitAttributes} from '../engine.mjs';
import {deployBattleUnit} from '../battle-deployment.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {hexDistance,sideCell} from '../hex-grid.mjs';
import {hasStatus,setStatus,unitTactics,basicSupportTargets,TACTICS_BOOK,routeTo,openCell} from '../tactics.mjs';
import {canStrikeFrom,interceptorsAt,meleeTargetPool} from '../engagement.mjs';
import {deploymentBehaviorFor} from '../formation-behavior.mjs';
import {planBattleRoute} from '../battle-path-planning.mjs';
import {deploymentSupportModel,deploymentSupportOverlay} from '../deployment-support.mjs';
import {currentBattle,readyCurrent,resumeCurrent} from './helpers/current-battle.mjs';
const id=name=>OFFICER_CATALOG.find(u=>u.name===name).id;
const own=[['周瑜','archer',5000],['王粲','archer',2000],['文聘','halberd',3000],['陈武','halberd',3000],['李典','spear',2500],['曹性','archer',2500]];
const foe=[['张绣','cavalry',3000],['臧霸','cavalry',3000],['张任','spear',3000],['韩当','archer',3000],['严颜','archer',3000],['陈登','archer',3000]];
const points=[[3,3],[2,3],[4,2],[4,4],[3,4],[2,5]];
test('incoming fire and a nearby wounded attacker preserve the engagement until a real taunt or loss of target',()=>{
 for(const side of [0,1]){
  const {b,u,ally,target,rear}=currentBattle('rally','archer',{side,enemyTypes:['archer','archer']});
  const cell=(x,y)=>sideCell({x,y},side);
  Object.assign(u,cell(3,3));Object.assign(ally,cell(0,0));
  Object.assign(target,cell(5,3));Object.assign(rear,cell(6,3));
  for(const v of [u,ally,target,rear])setStatus(b,v,'root',30);
  const shoot=()=>{
   u.cooldown=0;stepBattle(b,{aiSides:[]});
   return b.effects.filter(e=>e.from===u.id&&!e.skill&&e.damage>0).map(e=>e.to);
  };
  assert.deepEqual(shoot(),[target.id]);
  Object.assign(rear,{...cell(4,2),hp:Math.floor(rear.maxHp/10),cooldown:0});
  assert.deepEqual(shoot(),[target.id]);
  assert.ok(b.effects.some(e=>e.from===rear.id&&e.to===u.id&&!e.skill&&e.damage>0));
  assert.deepEqual(shoot(),[target.id]);
  setStatus(b,u,'taunt',5,{sourceId:rear.id});assert.deepEqual(shoot(),[rear.id]);
  setStatus(b,rear,'stasis',5);assert.deepEqual(shoot(),[target.id]);
 }
});
test('ordinary advance and charge plan the same approach past an unobserved ambush on either side',()=>{
 for(const side of [0,1]){
  const {b,u,target,rear,ally}=currentBattle('rush','cavalry',{side,enemyTypes:['archer','archer']});
  const cell=(x,y)=>sideCell({x,y},side);
  Object.assign(u,cell(3,3));Object.assign(ally,cell(0,0));
  Object.assign(target,cell(7,3));Object.assign(rear,cell(10,7));
  const routes=()=>[planBattleRoute(b,u,target).route,routeTo(b,u,target,3)];
  const before=routes(),blocker=before[0][1];assert.ok(blocker);
  setStatus(b,rear,'stealth',12);Object.assign(rear,blocker);
  assert.equal(openCell(b,blocker.x,blocker.y,u),false);
  assert.deepEqual(routes(),before);
  setStatus(b,u,'insight',8,{range:4});
  for(const path of routes())assert.ok(!path?.some(p=>p.x===blocker.x&&p.y===blocker.y));
 }
});
test('a paid charge meets a hidden blocker only when stepping into its real hex',()=>{
 for(const side of [0,1]){
  const x=currentBattle('rush','cavalry',{side,enemyTypes:['archer','archer']});
  const {b,u,target,rear,ally}=x,cell=(col,row)=>sideCell({x:col,y:row},side);
  Object.assign(u,cell(3,3));Object.assign(ally,cell(0,0));Object.assign(target,cell(7,3));
  Object.assign(rear,cell(5,3));
  setStatus(b,target,'root',20);setStatus(b,rear,'stun',20);setStatus(b,rear,'stealth',20);
  readyCurrent(x,'rush');stepBattle(b,{aiSides:[]});
  assert.equal(u.movementAim?.targetId,target.id);assert.ok(hasStatus(b,rear,'stealth'));
  const copy=validateSave(structuredClone(x.state)),hp=target.hp;
  while(u.movementAim){
   stepBattle(b,{aiSides:[]});stepBattle(copy.battle,{aiSides:[]});
   assert.ok(b.tick<20);assert.ok(hexDistance(u,rear)>0);
  }
  assert.equal(hexDistance(u,cell(4,3)),0);assert.equal(hasStatus(b,rear,'stealth'),false);
  assert.equal(u.tacticCasts.rush,1);assert.equal(target.hp,hp);
  assert.ok(b.effects.some(e=>e.from===u.id&&e.missed));
  assert.deepEqual(copy.battle,b);
 }
});
function scene(side=0,locked=true){
 const entry=([name,type,troops])=>({id:id(name),type,troops,level:10,retreatAt:null});
 const state=generateBattle({...defaultCustomBattle(),seed:719221,limit:480,mapId:'plain-open',events:[],shieldPercent:0,ownTroopBudget:18000,ownTeam:(side?foe:own).map(entry),enemyTeam:(side?own:foe).map(entry)});
 const b=state.battle;
 own.forEach((u,i)=>{const p=sideCell({x:points[i][0],y:points[i][1]},side);assert.equal(deployBattleUnit(b,id(u[0]),p.x,p.y,side),null);});
 if(locked)assert.equal(lockDeployment(b),null);
 return {state,b,side,units:b.sides[side].units,main:b.sides[side].units.find(u=>u.id===id('周瑜')),aid:b.sides[side].units.find(u=>u.id===id('王粲')),guard:b.sides[side].units.find(u=>u.id===id('李典'))};
}
function pauseSkills(b){for(const u of b.sides.flatMap(s=>s.units)){u.intent=0;u.skillReady=Object.fromEntries(unitTactics(u).map(s=>[s.id,999]));u.cooldown=999;}}
test('real mixed formation assigns a rear guard, front screen and mage intent recipient on both sides',()=>{
 for(const side of [0,1]){
  const x=scene(side);assert.equal(x.guard.deploymentBehavior.guardId,x.main.id);assert.equal(x.aid.deploymentBehavior.intentId,x.main.id);
  assert.equal(x.main.deploymentBehavior.screenId,id('文聘'));assert.equal(x.units.find(u=>u.id===id('文聘')).deploymentBehavior.guardId,null);
  validateSave(structuredClone(x.state));
 }
});
test('cavalry flank is relative to the infantry line rather than the far map edge',()=>{
 const unit=(id,type,x,y)=>({id,type,x,y,hp:3000,status:'active',side:0});
 const b={tick:0,deploymentLocked:false,sides:[{units:[unit('a','spear',4,3),unit('b','halberd',4,4),unit('r','cavalry',4,2)]},{units:[]}]},r=b.sides[0].units[2];
 assert.equal(deploymentBehaviorFor(b,r).flank,'upper');r.y=3;assert.equal(deploymentBehaviorFor(b,r).flank,null);r.y=5;assert.equal(deploymentBehaviorFor(b,r).flank,'lower');
});
test('deployment preview is read only and dragging the aid changes its future recipient',()=>{
 const x=scene(0,false),before=structuredClone(x.state),model=deploymentSupportModel(x.b,x.guard.id);
 assert.match(deploymentSupportOverlay(model),/data-formation-peer/);assert.deepEqual(x.state,before);
 const p=deploymentBehaviorFor(x.b,x.aid);assert.equal(p.intentId,x.main.id);
 assert.equal(deployBattleUnit(x.b,x.aid.id,2,5),null);
 assert.equal(deploymentBehaviorFor(x.b,x.aid).intentId,null);
});
test('intent support reaches its positional mage even when a frontliner is closer to a tactic gate',()=>{
 const x=scene();pauseSkills(x.b);
 x.main.intent=20;x.units.find(u=>u.id===id('文聘')).intent=24;
 assert.equal(basicSupportTargets(x.b,x.aid,TACTICS_BOOK.rally)[0].id,x.main.id);
 x.aid.intent=15;x.aid.skillReady.rally=0;stepBattle(x.b,{aiSides:[]});
 assert.ok(x.b.effects.some(e=>e.from===x.aid.id&&e.to===x.main.id&&e.label==='振旅'&&e.intentRestored>0));
 const exhausted=unitTactics(x.main);for(const t of exhausted)x.main.tacticCasts[t.id]=t.maxUses;
 assert.notEqual(basicSupportTargets(x.b,x.aid,TACTICS_BOOK.rally)[0]?.id,x.main.id);
});
test('a rear spear stays with its mage instead of joining the initial advance',()=>{
 const x=scene();pauseSkills(x.b);
 for(let i=0;i<8;i++){stepBattle(x.b,{aiSides:[]});assert.match(x.guard.action,/留守/);assert.ok(x.guard.x<=x.main.x);assert.ok(hexDistance(x.guard,x.main)<=2);}
});
test('a rear spear takes ordinary arrows in place and engages a rider entering its guard area',()=>{
 for(const side of [0,1]){
  const own=[['李典','spear'],['周瑜','archer']],foe=[['臧霸','cavalry'],['韩当','archer']];
  const entries=team=>team.map(([name,type])=>({id:id(name),type,troops:3000,level:10,retreatAt:null}));
  const {battle:b}=generateBattle({...defaultCustomBattle(),seed:79123,mapId:'plain-open',events:[],shieldPercent:0,
   ownTeam:entries(side?foe:own),enemyTeam:entries(side?own:foe)});
  const [guard,ward]=b.sides[side].units,[rider,bow]=b.sides[1-side].units;
  const cell=(x,y)=>sideCell({x,y},side);
  for(const [u,y] of [[guard,3],[ward,4]]){
   const p=cell(3,y);assert.equal(deployBattleUnit(b,u.id,p.x,p.y,side),null);
  }
  assert.equal(lockDeployment(b),null);assert.equal(guard.deploymentBehavior.guardId,ward.id);
  Object.assign(bow,cell(3,0));Object.assign(rider,cell(10,6));
  pauseSkills(b);bow.cooldown=0;guard.moveProgress=.99;
  for(const v of [ward,rider,bow])setStatus(b,v,'root',20);
  stepBattle(b,{aiSides:[]});
  assert.ok(b.effects.some(e=>e.from===bow.id&&e.to===guard.id&&!e.skill&&e.damage>0));
  stepBattle(b,{aiSides:[]});
  assert.equal(hexDistance(guard,cell(3,3)),0);assert.equal(guard.passiveState.targetId,null);
  Object.assign(rider,cell(2,3));guard.cooldown=0;
  stepBattle(b,{aiSides:[]});
  assert.ok(b.effects.some(e=>e.from===guard.id&&e.to===rider.id&&!e.skill&&e.damage>0));
  assert.equal(hexDistance(guard,ward),1);
 }
});
test('a rear guard strikes an exposed rider before moving to engage another threat',()=>{
 const entry=(id,type)=>({id,type,troops:3000,level:5,retreatAt:null});
 for(const side of [0,1]){
  for(const [riderNear,bowNear] of [[true,false],[true,true],[false,true]]){
   const defenders=[entry('dun','spear'),entry('jin','archer')];
   const attackers=[entry('liao','cavalry'),entry('yuanxia','archer')];
   const {battle:b}=generateBattle({...defaultCustomBattle(),seed:5413,mapId:'plain-open',events:[],shieldPercent:0,
    ownTeam:side?attackers:defenders,enemyTeam:side?defenders:attackers});
   const [guard,ward]=b.sides[side].units,[rider,bow]=b.sides[1-side].units;
   const cell=(x,y)=>sideCell({x,y},side);
   for(const [u,x] of [[guard,3],[ward,4]]){
    const p=cell(x,3);assert.equal(deployBattleUnit(b,u.id,p.x,p.y,side),null);
   }
   assert.equal(lockDeployment(b),null);assert.equal(guard.deploymentBehavior.guardId,ward.id);
   Object.assign(rider,cell(riderNear?2:9,3));Object.assign(bow,cell(3,bowNear?1:7));
   pauseSkills(b);setStatus(b,rider,'disrupted',20);
   guard.cooldown=0;guard.moveProgress=.99;
   stepBattle(b,{aiSides:[]});
   const strikes=b.effects.filter(e=>e.from===guard.id&&e.damage>0&&!e.skill);
   assert.deepEqual(strikes.map(e=>e.to),riderNear?[rider.id]:[]);
   assert.equal(hexDistance(guard,cell(3,3)),riderNear?0:1);
   assert.equal(hexDistance(guard,ward),1);
  }
 }
});
test('spear interception stops a charging cavalry while ordinary halberd interception can be bypassed',()=>{
 for(const side of [0,1]){
  const x=scene(side),rider=x.b.sides[1-side].units[0],spear=x.guard,halberd=x.units.find(u=>u.id===id('文聘'));
  Object.assign(rider,{x:spear.x+1,y:spear.y});setStatus(x.b,rider,'phase',5);
  assert.ok(interceptorsAt(x.b,rider).some(u=>u.id===spear.id));
  assert.deepEqual(meleeTargetPool(x.b,rider,[spear,halberd]).map(u=>u.id),[spear.id]);
  setStatus(x.b,spear,'disrupted',5);assert.ok(!interceptorsAt(x.b,rider).some(u=>u.id===spear.id));
 }
});
test('a flank horse archer must shoot an adjacent holding spear before the bow behind it',()=>{
 const entry=(id,type)=>({id,type,troops:3000,level:5,retreatAt:null});
 for(const side of [0,1]){
  for(const [riderType,guardType,disrupted,pinned] of [
   ['whiteHorse','spear',false,true],['whiteHorse','qingzhou',false,true],
   ['whiteHorse','halberd',false,false],['whiteHorse','spear',true,false],['archer','spear',false,false]
  ]){
   const riders=[entry('jin',riderType),entry('dun','halberd')];
   const defenders=[entry('liao',guardType),entry('yuanxia','archer')];
   const {battle:b}=generateBattle({...defaultCustomBattle(),seed:513,events:[],mapId:'plain-open',shieldPercent:0,
    ownTeam:side?defenders:riders,enemyTeam:side?riders:defenders});
   const [rider,front]=b.sides[side].units,[guard,bow]=b.sides[1-side].units;
   for(const [unit,y] of [[rider,2],[front,4]]){
    const pos=sideCell({x:4,y},side);
    assert.equal(deployBattleUnit(b,unit.id,pos.x,pos.y,side),null);
   }
   assert.equal(lockDeployment(b),null);
   for(const [unit,x,y] of [[rider,6,3],[front,2,6],[guard,7,3],[bow,8,3]])Object.assign(unit,sideCell({x,y},side));
   pauseSkills(b);
   rider.cooldown=0;
   if(disrupted)setStatus(b,guard,'disrupted',8);
   assert.deepEqual(interceptorsAt(b,rider).map(u=>u.id),pinned?[guard.id]:[]);
   assert.equal(canStrikeFrom(b,rider,bow),!pinned);
   stepBattle(b,{aiSides:[]});
   const hits=b.effects.filter(e=>e.from===rider.id&&e.damage>0&&!e.skill);
   const target=riderType==='archer'||pinned?guard:bow;
   assert.deepEqual(hits.map(e=>e.to),[target.id]);
  }
 }
});
test('ordinary ranged attacks select a nearer frontliner before a reachable rear',()=>{
 const x=scene();pauseSkills(x.b);const [front,rear]=x.b.sides[1].units;
 Object.assign(front,{x:6,y:3});Object.assign(rear,{x:7,y:3});
 x.main.cooldown=0;stepBattle(x.b,{aiSides:[]});
 assert.ok(x.b.effects.some(e=>e.from===x.main.id&&e.to===front.id&&e.damage>0&&!e.skill));
});
test('normal movement and boosted cavalry never move more than one hex per action',()=>{
 const x=scene();pauseSkills(x.b);const rider=x.b.sides[1].units[0];setStatus(x.b,rider,'haste',40);
 assert.ok(unitAttributes(rider,x.b).move<=1);
 for(let n=0;n<18;n++){
  const before=new Map(x.b.sides.flatMap(s=>s.units).map(u=>[u.id,{x:u.x,y:u.y}]));
  stepBattle(x.b,{aiSides:[]});
  for(const u of x.b.sides.flatMap(s=>s.units))if(u.status==='active')assert.ok(hexDistance(before.get(u.id),u)<=1,u.name);
 }
});
test('a real rush pays once, advances over turns, and resumes deterministically mid-route',()=>{
 const x=currentBattle('rush','cavalry',{enemyTypes:['halberd','archer']});
 Object.assign(x.target,{x:7,y:3});Object.assign(x.rear,{x:9,y:5});setStatus(x.b,x.target,'root',30);x.u.intent=100;x.u.skillReady.rush=0;
 stepBattle(x.b,{aiSides:[]});assert.ok(x.u.movementAim);assert.equal(x.u.tacticCasts.rush,1);
 const copy=validateSave(structuredClone(x.state)),hp=x.target.hp;let observedMovement=false;
 for(let i=0;i<12&&x.u.movementAim;i++){
  const p={x:x.u.x,y:x.u.y};stepBattle(x.b,{aiSides:[]});stepBattle(copy.battle,{aiSides:[]});
  assert.ok(hexDistance(p,x.u)<=1);if(hexDistance(p,x.u))observedMovement=true;
 }
 assert.ok(observedMovement);assert.equal(x.u.movementAim,null);assert.equal(x.u.tacticCasts.rush,1);assert.ok(x.target.hp<hp);assert.deepEqual(x.state,copy);
});
test('an interrupted rush does not refund its charge or hit the old target',()=>{
 const x=currentBattle('rush','cavalry',{enemyTypes:['halberd','archer']});Object.assign(x.target,{x:7,y:3});Object.assign(x.rear,{x:9,y:5});x.u.intent=100;x.u.skillReady.rush=0;
 stepBattle(x.b,{aiSides:[]});assert.ok(x.u.movementAim);const hp=x.target.hp;setStatus(x.b,x.u,'root',4);
 stepBattle(x.b,{aiSides:[]});assert.equal(x.u.movementAim,null);assert.equal(x.u.tacticCasts.rush,1);assert.equal(x.target.hp,hp);
 const {state,u:rider}=x;
 const miss=x.b.effects.find(e=>e.from===rider.id&&e.missed);
 assert.equal(miss.to,x.target.id);
 assert.equal(miss.damage,0);
 assert.equal(miss.tacticGeometry,undefined);
 const resumed=validateSave(JSON.parse(JSON.stringify(state)));
 assert.deepEqual(resumed,state);

 for(const patch of [{damage:1},{healing:1},{shieldAbsorbed:1},{outcome:[]},{phase:'cast'},
   {to:rider.id},{label:'虎豹突击'},{text:'落空'},{skill:false},{ongoing:true},
   {tacticGeometry:{kind:'line',cells:[{x:miss.x,y:miss.y}]}}]){
   const forged=structuredClone(state);
   Object.assign(forged.battle.effects.find(e=>e.from===rider.id&&e.missed),patch);
   assert.throws(()=>validateSave(forged),/战法落空记录无效/);
 }
 const unspent=structuredClone(state);
 delete unspent.battle.sides[0].units.find(u=>u.id===rider.id).tacticCasts.rush;
 assert.throws(()=>validateSave(unspent),/战法落空记录无效/);
 while(!state.battle.result){stepBattle(state.battle);stepBattle(resumed.battle);}
 assert.deepEqual(resumed.battle,state.battle);
 assert.deepEqual(settleBattle(resumed),settleBattle(state));
});
for(const [skill,type] of [['rush','cavalry'],['rush','tigerCavalry'],['navalRam','mengchong']])test(type+'/'+skill+' reaches its route end and saves a miss when the target retreats',()=>{
 const x=currentBattle(skill,type),hp=x.target.hp;
 x.u.x=2;x.ally.x=1;x.target.moveProgress=.9;
 assert.equal(issueCommand(x.b,'retreat',null,1),null);
 readyCurrent(x,skill);stepBattle(x.b,{aiSides:[]});
 const aim=x.u.movementAim;
 assert.equal(aim?.targetId,x.target.id);
 for(let i=0;i<12&&x.u.movementAim;i++)stepBattle(x.b,{aiSides:[]});
 assert.equal(x.u.movementAim,null);
 assert.equal(hexDistance(x.u,aim.path.at(-1)),0);
 assert.ok(hexDistance(x.target,aim.point)>0);
 const miss=x.b.effects.find(e=>e.from===x.u.id&&e.to===x.target.id&&e.missed);
 assert.equal(miss?.text,'突进落空');assert.equal(miss.damage,0);assert.equal(miss.tacticGeometry,undefined);
 assert.equal(x.target.hp,hp);assert.equal(x.u.tacticCasts[skill],1);
 resumeCurrent(x,2);
});
test('save rejects a forged cross-side formation peer and a nonadjacent rush path',()=>{
 const x=scene(),copy=structuredClone(x.state);copy.battle.sides[0].units[0].deploymentBehavior.screenId=copy.battle.sides[1].units[0].id;
 assert.throws(()=>validateSave(copy),/布阵职责/);
 const r=currentBattle('rush','cavalry',{enemyTypes:['halberd','archer']});Object.assign(r.target,{x:7,y:3});r.u.intent=100;r.u.skillReady.rush=0;stepBattle(r.b,{aiSides:[]});
 const bad=structuredClone(r.state),u=bad.battle.sides[0].units.find(v=>v.id===r.u.id);u.movementAim.path[0]={x:12,y:7};
 assert.throws(()=>validateSave(bad),/突进路线/);
});

for(const side of [0,1])test('枪戟掩护与骑兵侧翼按实际站位和控制结算 '+side,()=>{
 const {b,main,guard,units}=scene(side);
 const [rider,,target]=b.sides[1-side].units,front=units.find(g=>g.id===main.deploymentBehavior.screenId);
 const factor=(u,t,skill=false)=>formationDamageFactor(b,u,t,{skill,allowCounter:true,adjacent:false});
 assert.equal(factor(main,target),2);assert.equal(factor(main,target,true),1.35);
 assert.equal(factor(rider,main),.5);
 setStatus(b,front,'stun',24);assert.equal(factor(main,target),1);
 setStatus(b,guard,'stun',24);rider.deploymentBehavior.flank='upper';assert.equal(factor(rider,main),1.4);
 rider.deploymentBehavior.flank=null;assert.equal(factor(rider,main),1.15);
 delete guard.statuses.stun;Object.assign(guard,sideCell({x:1,y:1},side));assert.equal(factor(rider,main),1.15);
 main.field.turnedUntil=b.tick+24;assert.equal(factor(main,guard),1);
});

for(const side of [0,1])test('留守者不贴攻击者也能保住弓弩物防，离位后恢复贴身惩罚 '+side,()=>{
 const {b,main,guard}=scene(side);pauseSkills(b);
 const attacker=b.sides[1-side].units.find(u=>u.type==='spear');
 Object.assign(attacker,sideCell({x:3,y:2},side),{cooldown:0});
 assert.equal(hexDistance(attacker,main),1);assert.equal(hexDistance(attacker,guard),2);
 for(const g of b.sides[side].units.filter(g=>g.type==='halberd'))Object.assign(g,sideCell({x:1,y:g.y},side));
 const hit=protectedRear=>{
  const copy=structuredClone(b);
  if(!protectedRear)Object.assign(copy.sides[side].units.find(u=>u.id===guard.id),sideCell({x:0,y:0},side));
  stepBattle(copy,{aiSides:[]});
  return copy.effects.find(e=>e.from===attacker.id&&e.to===main.id&&e.damage>0)?.damage;
 };
 const covered=hit(true),open=hit(false);assert.ok(covered>0&&covered<open,[covered,open].join('/'));
});
