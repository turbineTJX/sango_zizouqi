// Observe real actions only. This CLI never applies the proposed battle rules.
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {COMBO,lockDeployment,planBattleCouncilsAI,stepBattle,validateSave} from '../engine.mjs';
import {hexDistance,hexBeyond} from '../hex-grid.mjs';
import {openCell} from '../tactics.mjs';
import {isTargetable,canStrikeFrom,interceptorsAt,strongInterceptor} from '../engagement.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {statusOn} from '../battle-status-rules.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {combatFamily} from '../troop-equipment.mjs';
import {cooperatingUnit} from '../tactic-cooperation.mjs';
import {RULES_VERSION} from '../combat-rules.mjs';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {bondLevels,sideBondDetails} from '../bonds.mjs';
import {spearMoves,disarmMoves,branchTeams} from './bond-proposal-rules.mjs';

const isolated=process.argv.includes('--without-legacy');
const details=process.argv.includes('--details');
const id=name=>OFFICER_CATALOG.find(o=>o.name===name).id;
const melee=[['丁奉','spear',3500],['张任','halberd',3500],['韩当','halberd',3000],
  ['严颜','spear',3000],['陈登','spear',2000],['郭汜','cavalry',3000]];
const samples={
  倾国:{
    own:[['大乔','spear',2000],['小乔','halberd',2000],['貂蝉','cavalry',2000],
      ['甄氏','halberd',3000],['吕布','cavalry',4500],['关羽','spear',4500]],
    enemy:melee,holders:['貂蝉','大乔','小乔','甄氏']
  },
  枪将:{
    own:[['赵云','cavalry',3000],['张飞','halberd',3500],['许褚','spear',4500],
      ['文聘','halberd',2500],['曹性','archer',2500],['李典','archer',2000]],
    enemy:melee.map(([n,type,num])=>[n,['韩当','严颜','陈登'].includes(n)?'archer':type,num]),
    holders:['赵云','张飞']
  }
};
function verifyIsolated(b){
  assert(!b.effects.some(e=>e.combo));
  for(const [side,army] of b.sides.entries()){
    assert.deepEqual(sideBondDetails(b,side),{});
    assert.equal(army.bondDebuffCasts?.length??0,0);
    for(const u of army.units)assert.deepEqual(bondLevels(u),{});
  }
}
function observe(scene,seed,equal,side){
  const sample=samples[scene];
  const team=units=>units.map(([n,type,num])=>({id:id(n),type,troops:equal?3000:num,level:10,retreatAt:null}));
  const armies=[team(sample.own),team(sample.enemy)];
  const state=generateBattle({...defaultCustomBattle(),mapId:'plain-open',terrain:'land',seed,limit:480,events:[],
    shieldPercent:0,ownTroopBudget:18000,ownTeam:armies[side],enemyTeam:armies[1-side]});
  const b=state.battle;
  planBattleCouncilsAI(b,[0,1]);
  assert.equal(lockDeployment(b),null);
  validateSave(structuredClone(state));
  for(const [i,units] of armies.entries()){
    assert.equal(units.reduce((sum,u)=>sum+u.troops,0),18000);
    const deployed=b.sides[i===0?side:1-side].units;
    assert.equal(deployed.length,6);
    for(const {id,type,troops} of units){
      const u=deployed.find(u=>u.id===id);
      assert.deepEqual([combatFamily(u),u.initial,u.status],[type,troops,'active']);
      if(scene==='倾国')assert(['spear','halberd','cavalry'].includes(type));
    }
  }
  const allies=b.sides[side].units,enemies=b.sides[1-side].units;
  const find=n=>allies.find(u=>u.id===id(n));
  const holders=sample.holders.map(find),onField=()=>holders.every(u=>cooperatingUnit(b,u));
  assert(onField());
  const guard=find('许褚'),moves=guard?spearMoves(guard.id):[];
  if(scene==='枪将'){
    assert.deepEqual(allies.filter(u=>combatFamily(u)==='spear').map(u=>u.id),[guard.id]);
    assert.deepEqual(guard.tactics.slice().sort(),moves.map(m=>m.key).sort());
    assert.deepEqual(moves.map(m=>m.name),['震喝','突刺','护阵']);
  }
  if(isolated)verifyIsolated(b);
  const actions=[],first=new Set(),observations=[];
  // Follow the next four completed ticks for each live target. End-of-tick
  // adjacency is a proxy for the guard's radius, not an effect application.
  const moveByName=new Map(moves.map(m=>[m.name,m]));
  const watched=new Map(enemies.map(u=>[u.id,u]));
  // Check both boundaries so an action on the same tick as a holder's
  // departure is never credited on an uncertain order of events.
  while(!b.result){
    const before=onField(),tick=b.tick,counts={...guard?.tacticCasts};
    stepBattle(b,{aiSides:[0,1],pauseForReinforcements:false});
    assert(b.tick>tick||b.result);
    if(isolated)verifyIsolated(b);
    const covered=before&&onField();
    if(scene==='倾国'){
      // Record one first attack per unit even when a melee attack is split
      // over several targets or the target has a shield.
      for(const u of enemies)if(!first.has(u.id)&&u.passiveState.shots>0){
        first.add(u.id);
        actions.push({tick:b.tick,name:u.name,covered});
      }
    }else{
      const attacks=new Set(b.effects.filter(e=>e.phase==='impact'&&!e.skill&&!e.ongoing&&
        ['force','intellect'].includes(e.damageKind)&&watched.has(e.from)).map(e=>e.from));
      for(const record of observations){
        const dt=b.tick-record.tick;
        if(dt>4)continue;
        const u=watched.get(record.enemy);
        if(u.passiveState.moveCount>record.count||u.x!==record.x||u.y!==record.y)record.movedAfter??=dt;
        if(attacks.has(u.id))record.attackedAfter??=dt;
      }
      const impacts=new Map();
      for(const e of b.effects){
        if(!covered||e.from!==guard.id||e.phase!=='impact'||!e.skill||e.ongoing||e.missed||!moveByName.has(e.label))continue;
        if(!impacts.has(e.label))impacts.set(e.label,new Set());
        impacts.get(e.label).add(e.to);
      }
      for(const [name,hit] of impacts){
        const self=moveByName.get(name).key==='phalanx';
        for(const u of enemies){
          if(!cooperatingUnit(b,u)||u.isDecoy)continue;
          if(self?hexDistance(guard,u)!==1:!hit.has(u.id))continue;
          observations.push({tick:b.tick,name,enemy:u.id,count:u.passiveState.moveCount,x:u.x,y:u.y});
        }
      }
      for(const move of moves){
        const change=(guard.tacticCasts[move.key]||0)-(counts[move.key]||0);
        assert(change===0||change===1);
        if(change)actions.push({tick:b.tick,name:move.name,covered});
      }
    }
  }
  validateSave(structuredClone(state));
  if(guard)assert.equal(actions.length,guard.skillCasts);
  return {seed,equal,side,actions,end:b.tick,...(guard?{observations}:{})};
}
function collect(scene){
  const results=[];
  for(const seed of [817,4201])for(const equal of [true,false])for(const side of [0,1]){
    results.push(observe(scene,seed,equal,side));
  }
  const summary={scene,games:results.length};
  const actions=results.flatMap(r=>r.actions),covered=actions.filter(a=>a.covered);
  if(scene==='倾国'){
    summary.enemies=results.length*6;
    summary.firstAttacks=actions.length;
    summary.withHolders=covered.length;
    summary.allSix=results.filter(r=>r.actions.filter(a=>a.covered).length===6).length;
  }else{
    // Apply three filters to the same casts. No officers, combat inputs or
    // ranks are changed in the engine. Overlapping observation windows can
    // contain the same attack. No cancellation or movement block is inferred.
    const records=results.flatMap(r=>r.observations.filter(e=>r.end-e.tick>=4));
    summary.targets={observations:records.length,moveWithinTwo:records.filter(e=>e.movedAfter<=2).length,
      attackWithinTwo:records.filter(e=>e.attackedAfter<=2).length,
      attackWithinFour:records.filter(e=>e.attackedAfter<=4).length};
    const moves=spearMoves(id('许褚'));
    summary.casts=actions.length;
    summary.withHolders=covered.length;
    summary.byMove=Object.fromEntries(moves.map(m=>[m.name,covered.filter(a=>a.name===m.name).length]));
    summary.filters=[4,5,6].map(rank=>{
      const names=disarmMoves(moves,rank).map(m=>m.name);
      const eligible=a=>a.covered&&names.includes(a.name);
      const ticks=results.map(r=>r.actions.find(eligible)?.tick).filter(Number.isInteger);
      return {rank,names,casts:actions.filter(eligible).length,games:ticks.length,
        firstTick:ticks.length?[Math.min(...ticks),Math.max(...ticks)]:null};
    });
  }
  if(details)summary.results=results;
  return summary;
}
// Check real end-of-tick opportunities for one named unit per lineup.
// No extra move/attack is executed. Later observations only describe the
// original trajectory and cannot predict kills or a balance outcome.
const families={骑将:'cavalry',水将:'ship',弓将:'archer',枪将:'spear',戟将:'halberd'};
function opportunity(b,u,scene){
  if(combatFamily(u)!==families[scene]||['stun','confuse','stasis'].some(k=>statusOn(b,u,k)))return false;
  const targets=b.sides[1-u.side].units.filter(t=>t.status==='active'&&t.hp>0&&!t.isDecoy&&isTargetable(b,t));
  if(!targets.length)return false;
  if(scene==='枪将')return targets.some(t=>hexDistance(u,t)<=2);
  if(scene==='戟将')return b.effects.some(e=>e.to===u.id&&e.phase==='impact'&&!e.ongoing&&!e.missed&&
    ['force','intellect'].includes(e.damageKind)&&targets.some(t=>t.id===e.from)&&
    hexDistance({x:e.fromX,y:e.fromY},e)===1);
  if(scene==='骑将'){
    if(interceptorsAt(b,u).some(t=>strongInterceptor(t,u)))return false;
    return targets.some(t=>{
      if(hexDistance(u,t)!==1||t.x===u.x||(t.x-u.x)*(u.side?-1:1)<0)return false;
      const cell=hexBeyond(u,t);
      if(openCell(b,cell.x,cell.y,u))return true;
      const next=targets.find(v=>v.x===cell.x&&v.y===cell.y);
      const end=hexBeyond(u,t,2);
      return !!next&&!strongInterceptor(next,u)&&openCell(b,end.x,end.y,u);
    });
  }
  const stats=unitAttributes(u,b);
  return targets.some(t=>hexDistance(u,t)>=stats.minRange&&
    (scene==='弓将'||hexDistance(u,t)<=stats.range)&&canStrikeFrom(b,u,t));
}
function auditBranch(scene){
  const navy=scene==='水将',names=branchTeams[scene],trials=[];
  const own=[[names[0],navy?'halberd':families[scene],4500],[names[1],'halberd',3500],[names[2],'archer',2000],
    ['典韦','spear',3200],['牛金','cavalry',2500],['荀攸','archer',2300]];
  for(const seed of [817,4201])for(const equal of [true,false])for(const side of [0,1]){
    const team=rows=>rows.map(([n,type,troops])=>({id:id(n),type,troops:equal?3000:troops,level:10,retreatAt:null,
      ...(navy?{equipment:{ship:'louShip',siege:null}}:{})}));
    const armies=[team(own),team(samples.枪将.enemy)];
    const state=generateBattle({...defaultCustomBattle(),mapId:navy?'chibi':'plain-open',terrain:navy?'river':'land',
      seed,limit:480,events:[],shieldPercent:0,ownTroopBudget:18000,ownTeam:armies[side],enemyTeam:armies[1-side]});
    const b=state.battle;
    planBattleCouncilsAI(b,[0,1]);
    assert.equal(lockDeployment(b),null);
    validateSave(structuredClone(state));
    for(const [index,units] of armies.entries()){
      assert.equal(units.reduce((sum,v)=>sum+v.troops,0),18000);
      for(const v of units){
        const u=b.sides[index===0?side:1-side].units.find(p=>p.id===v.id);
        assert.deepEqual([u.type,u.initial,u.status],[v.type,v.troops,'active']);
      }
    }
    const holders=names.map(n=>b.sides[side].units.find(v=>v.id===id(n))),leader=holders[0];
    const present=()=>holders.every(u=>cooperatingUnit(b,u));
    const times=[],castOnly=[],initial=combatFamily(leader);
    const learned=scene==='枪将'?spearMoves(leader.id):[];
    let formTicks=0;
    while(!b.result&&b.tick<30){
      const tick=b.tick,ready=present();
      stepBattle(b,{aiSides:[0,1],pauseForReinforcements:false});
      assert(b.tick>tick||b.result);
      if(isolated)verifyIsolated(b);
      if(!ready||!present()||combatFamily(leader)!==families[scene])continue;
      formTicks++;
      if(!opportunity(b,leader,scene))continue;
      if(!times.length||b.tick-times.at(-1)>=6)times.push(b.tick);
      if(scene==='枪将'&&(!castOnly.length||b.tick-castOnly.at(-1)>=6)&&b.effects.some(e=>
          e.from===leader.id&&e.skill&&e.phase==='impact'&&!e.missed&&!e.ongoing&&learned.some(m=>m.name===e.label))){
        castOnly.push(b.tick);
      }
    }
    validateSave(structuredClone(state));
    trials.push({seed,equal,side,initial,formTicks,times,...(scene==='枪将'?{castOnly}:{})});
  }
  const hit=trials.filter(t=>t.times.length);
  return {scene,leader:names[0],games:trials.length,inForm:trials.filter(t=>t.formTicks).length,
    possible:hit.length,windows:hit.reduce((s,t)=>s+t.times.length,0),first:hit.map(t=>t.times[0]),
    ...(scene==='枪将'?{castOnly:trials.reduce((s,t)=>s+t.castOnly.length,0)}:{}),
    ...(details?{trials}:{})};
}
function audit(){
  const scene=process.argv.find(arg=>arg.startsWith('--scene='))?.slice(8);
  const branches=process.argv.includes('--branches');
  const observeScene=branches?auditBranch:collect;
  const selection=Object.keys(branches?branchTeams:samples).filter(k=>!scene||scene===k);
  assert(selection.length,'未知羁绊');
  if(!isolated)return selection.map(observeScene);
  // In this diagnostic process only, clear the existing assignments and
  // exclude even same-tick combinations. Restore both in case of a failure.
  const original={...BOND_ASSIGNMENTS},window=COMBO.window;
  try{
    for(const key of Object.keys(original))BOND_ASSIGNMENTS[key]={};
    COMBO.window=-1;
    return selection.map(observeScene);
  }finally{
    Object.assign(BOND_ASSIGNMENTS,original);
    COMBO.window=window;
  }
}
console.log(JSON.stringify({rules:RULES_VERSION,isolated,output:audit()},null,2));
