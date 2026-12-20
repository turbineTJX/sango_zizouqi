import assert from 'node:assert/strict';
import test from 'node:test';
import {generateBattle} from '../battle-generator.mjs';
import {planBattleCouncilsAI,lockDeployment,stepBattle,validateSave,openReinforcementCouncil,
 confirmReinforcementCouncil,deployUnit,battleWounded} from '../engine.mjs';
import {chooseBattleFormation,canChooseFormation,BATTLE_FORMATIONS,formationCell,unitFormationCell,
 formationTargetPreference} from '../battle-formations.mjs';
import {battleCouncilMarkup} from '../battle-council.mjs';
import {captureScenarioDeployment,restoreScenarioDeployment} from '../scenario-deployment.mjs';
import {sideCell} from '../hex-grid.mjs';
import {establishFormation} from '../formation-behavior.mjs';
import {configureReserveEntry} from '../reserve-entry.mjs';
import {recoverableWounded,unitTactics} from '../tactics.mjs';
import {currentBattle,readyCurrent} from './helpers/current-battle.mjs';
import {setStatus} from '../tactics.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {appointBattleRoles} from '../battle-appointments.mjs';
import {sideBondDetails,advanceBonds,validBondGrowth} from '../bonds.mjs';

test('leadership shifts both attack and defense, and attrition remains linear',()=>{
 const {u}=currentBattle('spearThrust','spear');
 for(const leadership of [60,72,90]){
  const p={...u,id:'test-unit',aptitudes:{spear:2},hp:3000,leadership,commandBonus:0},stats=unitAttributes(p);
  assert.ok(Math.abs(stats.attack-(88+6+leadership*1.5))<1e-8);
  assert.ok(Math.abs(stats.defense-(102+leadership*.65))<1e-8);
  const half=unitAttributes({...p,hp:1500});
  for(const key of ['attack','siege','martialPower','strategyPower','supportPower'])assert.equal(half[key],stats[key]/2);
  assert.equal(half.defense,stats.defense);
 }
});
test('training follows current form and grades, without scaling tactics or counting soldiers twice',()=>{
 const x=currentBattle('spearThrust','spear');
 const p={...x.u,id:'test-unit',hp:3000,commandBonus:0,advisorBonus:0,force:80,intellect:90,politics:70};
 const neutral=unitAttributes({...p,aptitudes:{spear:2}});
 assert.equal(neutral.discipline,103);
 assert.equal(neutral.martialPower,246);
 assert.ok(Math.abs(neutral.strategyPower-269)<1e-8);
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
 for(const [grade,percent] of [94,97,100,103].entries()){
  const u={...p,aptitudes:{spear:grade}},a=unitAttributes(u);
  for(const key of ['attack','defense','siege'])close(a[key],neutral[key]*percent/100);
  for(const key of ['martialPower','strategyPower','supportPower','discipline'])assert.equal(a[key],neutral[key]);
  const ship={...u,formType:'ship'},naval=unitAttributes(ship);
  const separate=unitAttributes({...ship,aptitudes:{spear:0,ship:grade,siege:2}});
  const base=unitAttributes({...ship,aptitudes:{spear:2}});
  for(const key of ['attack','defense']){
   close(separate[key],naval[key]);close(naval[key],base[key]*percent/100);
  }
  const equipped={...u,equipment:{siege:'ram',ship:'ship'}};
  assert.equal(unitAttributes(equipped).attack,a.attack);
  assert.equal(unitAttributes({...equipped,formType:'ram',aptitudes:{spear:grade,ship:0,siege:2}}).siege,
   unitAttributes({...equipped,formType:'ram',aptitudes:{spear:2}}).siege);
 }
});
test('actual basic, martial and intellect hits use distinct offense and resistance paths',()=>{
 function damage(skill,change=()=>{}){
  const x=currentBattle(skill??'spearThrust','spear');
  Object.assign(x.rear,{x:13,y:7});
  if(skill)readyCurrent(x,skill);else x.u.cooldown=0;
  change(x);const hp=x.target.hp;stepBattle(x.b,{aiSides:[]});
  if(skill)assert.equal(x.u.tacticCasts[skill],1);
  assert.ok(hp>x.target.hp);return hp-x.target.hp;
 }
 for(const [skill,stat] of [[null,'leadership'],['spearThrust','force'],['discern','intellect']]){
  const hit=damage(skill);
  for(const key of ['leadership','force','intellect']){
   const weaker=damage(skill,x=>x.u[key]=10);
   if(key===stat)assert.ok(weaker<hit);else assert.equal(weaker,hit);
  }
  for(const key of ['leadership','politics']){
   const lessResisted=damage(skill,x=>x.target[key]=0);
   if((key==='politics')===(stat==='intellect'))assert.ok(lessResisted>hit);else assert.equal(lessResisted,hit);
  }
  const broken=damage(skill,x=>setStatus(x.b,x.target,'armorBreak',9,{fraction:.2}));
  if(stat==='intellect')assert.equal(broken,hit);else assert.ok(broken>hit);
 }
});

const unit=(id,type='spear')=>({id,type,troops:2500,level:3,retreatAt:null});
const draft=()=>({terrain:'land',seed:161701,limit:360,ownTeam:[unit('dun'),unit('liao','cavalry'),unit('yu','archer')],
 enemyTeam:[unit('yan'),unit('wen','cavalry'),unit('shao','archer')],
 reinforcements:[{side:0,tick:3,name:'后援',team:[unit('jin'),unit('jia','archer')]}]});
const step=b=>stepBattle(b,{aiSides:[],pauseForReinforcements:true});
test('fixed points ignore level changes and exclude the reserve',()=>{
 const ids=['person-337','person-77','person-668','person-246','person-610','person-424','jin'];
 const input={...draft(),reinforcements:[]};
 input.ownTeam=ids.map((id,i)=>({...unit(id),level:10,first:i<6}));
 const state=generateBattle(input),b=state.battle;
 const troops=b.sides[0].units;
 assert.equal(troops.at(-1).status,'reserve');
 assert.equal(lockDeployment(b),null);
 const details=sideBondDetails(b,0);
 assert.deepEqual(details.bondMusic,{points:1,tier:0,holders:1,treasurePoints:0});
 assert.equal(details.bondTiger?.points||0,troops.slice(0,6).reduce((a,u)=>a+(u.bondGrowth.levels.bondTiger||0),0));
 validateSave(state);
 const copy=structuredClone(troops[3]),actions=unitTactics(copy);
 copy.level=1;advanceBonds(copy);assert.deepEqual(copy.bondGrowth.levels,troops[3].bondGrowth.levels);
 copy.level=10;advanceBonds(copy);assert.ok(validBondGrowth(copy));
 assert.deepEqual(copy.bondGrowth,troops[3].bondGrowth);
 assert.deepEqual(unitTactics(copy),actions);
});
test('each formation covers every home cell, rotates both axes and has bounded bonuses',()=>{
 for(const [id,plan] of Object.entries(BATTLE_FORMATIONS)){
  assert.equal(plan.rows.length,8);
  const roles=new Set();
  for(let y=0;y<8;y++)for(let x=0;x<5;x++){
   const point={x,y},cell=formationCell(id,point);
   assert.ok(cell);roles.add(cell.role);
   assert.deepEqual(cell,formationCell(id,sideCell(point,1),1));
   assert.ok(Math.abs(cell.attack??0)<=13&&Math.abs(cell.defense??0)<=18&&Math.abs(cell.intent??0)<=4);
  }
  assert.equal(roles.size,3);
 }
});
for(const i of [0,1])test('the commander changes only the formation, preview and lock agree on side '+i,()=>{
 const s=generateBattle(draft()),b=s.battle,armyId=i?'a2':'a1',u=b.sides[i].units[0];
 const p=sideCell({x:4,y:3},i);
 assert.equal(deployUnit(b,u.id,p.x,p.y,i),null);
 assert.equal(chooseBattleFormation(b,armyId,'line',i),null);
 const before=structuredClone(b),base=unitAttributes(u,b);
 assert.ok(chooseBattleFormation(b,armyId,'circle',1-i));
 assert.ok(chooseBattleFormation(b,armyId,'__proto__',i));
 assert.ok(chooseBattleFormation(b,'a3','circle',0));
 assert.deepEqual(b,before);
 assert.equal(chooseBattleFormation(b,armyId,'wedge',i),null);
 before.sides[i].formations[armyId]='wedge';
 assert.deepEqual(b,before);
 const preview=unitAttributes(u,b);
 assert.ok(Math.abs(preview.attack-base.attack*1.13)<1e-8);
 assert.ok(Math.abs(preview.defense-base.defense*.94)<1e-8);
 assert.equal(unitFormationCell(b,u).role,'前锋');
 assert.equal(lockDeployment(b),null);
 assert.equal(unitAttributes(u,b).attack,preview.attack);
 assert.ok(chooseBattleFormation(b,armyId,'wings',i));
 const saved=validateSave(JSON.parse(JSON.stringify(s)));
 for(let j=0;j<2;j++){step(b);step(saved.battle);}
 assert.deepEqual(saved.battle,b);
 assert.deepEqual(unitFormationCell(b,u),formationCell('wedge',p,i));
 const bad=structuredClone(s);bad.battle.sides[i].formations[armyId]='extra';
 assert.throws(()=>validateSave(bad),/阵法/);
 const fake=structuredClone(s);fake.battle.sides[0].formations.a3='wedge';
 assert.throws(()=>validateSave(fake),/阵法/);
});
test('a reinforcement chooses on arrival and earns the actual cell once even on a blocked entrance',()=>{
 const s=generateBattle(draft()),b=s.battle,own=b.sides[0],rear=own.units.find(u=>u.id==='jin');
 assert.equal(canChooseFormation(b,'a3'),false);
 assert.equal(unitFormationCell(b,rear),null);
 assert.equal(chooseBattleFormation(b,'a1','wings'),null);
 assert.equal(lockDeployment(b),null);
 while(b.tick<=3&&!b.reinforcementCouncil)step(b);
 assert.equal(rear.intent,0);assert.equal(openReinforcementCouncil(b),null);
 assert.equal(chooseBattleFormation(b,'a3','wedge'),null);
 assert.ok(chooseBattleFormation(b,'a1','circle'));
 const taken=own.units.find(u=>u.status==='active');
 const expected=structuredClone(unitFormationCell(b,taken)),oldIntent=taken.intent;
 assert.equal(configureReserveEntry(b,rear.id,{x:taken.x,y:taken.y}),null);
 assert.equal(appointBattleRoles(b,'a1',{leader:'liao',advisor:'yu'}),null);
 assert.equal(taken.intent,oldIntent);assert.deepEqual(unitFormationCell(b,taken),expected);
 const copy=validateSave(JSON.parse(JSON.stringify(s)));
 for(const board of [b,copy.battle]){assert.equal(confirmReinforcementCouncil(board),null);step(board);}
 assert.deepEqual(b,copy.battle);
 const landing=rear.deploymentBehavior.origin;
 assert.notDeepEqual(landing,rear.reserveEntry);
 assert.deepEqual(unitFormationCell(b,rear),formationCell('wedge',landing));
 assert.equal(rear.intent,unitFormationCell(b,rear).intent??0);
 const before=rear.intent;establishFormation(b,rear);assert.equal(rear.intent,before);
 validateSave(s);
});
test('both AI councils choose only arrived armies, retry preserves the opening and later armies choose separately',()=>{
 const s=generateBattle(draft()),b=s.battle,seed=b.seed;
 planBattleCouncilsAI(b,[0,1]);
 assert.equal(b.seed,seed);
 assert.deepEqual(b.sides.map(side=>side.formations),[{a1:'wings'},{a2:'wings'}]);
 const record=captureScenarioDeployment(b);s.testScenario.openingDeployment=record;validateSave(s);
 const retried=generateBattle(draft());restoreScenarioDeployment(retried.battle,record);
 assert.deepEqual(captureScenarioDeployment(retried.battle),record);
 assert.match(battleCouncilMarkup(b),/军团长/);assert.doesNotMatch(battleCouncilMarkup(b),/data-army-id="a3"/);
 assert.equal(lockDeployment(b),null);
 for(let j=0;j<5;j++)stepBattle(b,{aiSides:[0,1]});
 assert.equal(b.sides[0].formations.a3,'wings');
 assert.equal(b.sides[0].units.find(v=>v.id==='jia').deploymentBehavior.createdAt,4);
 validateSave(s);
});
test('local priorities distinguish an engaged rear from a remote target without adding marks',()=>{
 const b=generateBattle(draft()).battle;
 assert.equal(chooseBattleFormation(b,'a1','circle'),null);
 const [u,v,a]=b.sides[0].units,[near,far]=b.sides[1].units;
 assert.equal(deployUnit(b,u.id,0,3),null);
 lockDeployment(b);
 Object.assign(a,{x:4,y:3});Object.assign(near,{x:5,y:3});Object.assign(far,{x:9,y:5});
 const before=structuredClone(b),prefer=formationTargetPreference(b,u,[far,near]);
 assert.ok(prefer(near)>prefer(far));assert.deepEqual(b,before);
 assert.ok(v.deploymentBehavior);
});
test('combat, healing and settlement share cumulative wounds without double counting or desertion',()=>{
 for(const [damage,escaped,healed,wounded] of [[1,0,0,0],[2,0,0,1],[1001,0,0,500],[1100,99,420,80],[1200,1200,0,0]]){
  const u={initial:3000,maxHp:3000,hp:3000-damage+healed,battleDamage:damage,battleDeserted:escaped,healed};
  assert.equal(battleWounded(u),wounded);
  assert.equal(recoverableWounded(u),wounded);
 }
});
