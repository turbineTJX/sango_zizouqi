// Actual cast receipts in the shared battle engine, with only bonds disabled.
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {historicalBattleDraft} from '../historical-battle-library.mjs';
import {deployBattleUnit} from '../battle-deployment.mjs';
import {COMMAND_RESOURCE, STRATAGEMS, issueCommand, lockDeployment, planBattleCouncilsAI, stepBattle, validateSave} from '../engine.mjs';
import {applyBattleSetup, newBattleSetup} from '../scenario-setup.mjs';
import {stratagemAreaTargets} from '../stratagem-area.mjs';
import {hexDistance, sideCell} from '../hex-grid.mjs';
import {isTargetable} from '../engagement.mjs';
import {hasStatus,unitTactics} from '../tactics.mjs';
import {tacticUsesLeft} from '../tactic-tempo.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {RULES_VERSION} from '../combat-rules.mjs';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {bondLevels,sideBondDetails} from '../bonds.mjs';
import {people} from './officer-signatures.mjs';

const comparisons = [
  {trait:'解围',skill:'列阵',names:['赵云','曹洪','许褚'],opponent:'cavalry',replace:'赵云',type:'spear',
    move:{x:2,y:5},observe:guardWindow,condition:e=>e.archer},
  {trait:'余策',skill:'振旅',names:['费祎','大乔','小乔'],opponent:'archers',replace:'法正',type:'archer',
    move:{x:1,y:4},observe:supportWindow,condition:e=>e.sameRow},
  {trait:'骁袭',skill:'冲阵',names:['马超','甘宁'],opponent:'archers',replace:'赵云',type:'cavalry',
    move:{x:3,y:6},observe:rushWindow,condition:e=>e.flank && e.archer},
];
const id = name => OFFICER_CATALOG.find(o => o.name === name).id;
const active = (b, side) => b.sides[side].units.filter(u => u.status === 'active' && u.hp > 0);
// This synchronous audit owns its Node process. Clear the input before creating
// any units, including reserves, so entry effects cannot fire before deployment.
function withoutBonds(run) {
  const original = {...BOND_ASSIGNMENTS};
  try {
    for (const key of Object.keys(original)) BOND_ASSIGNMENTS[key] = {};
    run();
  } finally {
    Object.assign(BOND_ASSIGNMENTS,original);
  }
}
function verifyNoBonds(b) {
  for (const [side,army] of b.sides.entries()) {
    assert.deepEqual(sideBondDetails(b,side),{});
    assert.equal(army.bondDebuffCasts?.length ?? 0,0);
    for (const u of army.units) assert.deepEqual(bondLevels(u),{},u.name);
  }
}
function advance(b,aiSides=[0,1]) {
  stepBattle(b,{aiSides,pauseForReinforcements:false});
  verifyNoBonds(b);
}
function start(state) {
  assert.equal(lockDeployment(state.battle), null);
  validateSave(structuredClone(state));
  verifyNoBonds(state.battle);
  return state.battle;
}
const allies = [['黄忠','archer',4000],['法正','archer',2000],['关平','halberd',3000],
  ['陈到','halberd',3000],['赵云','spear',3500],['简雍','archer',2500]];
const opponents = {
  cavalry:[['张绣','cavalry',4000],['臧霸','cavalry',3000],['张济','cavalry',3000],
    ['张任','spear',3000],['韩当','archer',2500],['陈登','halberd',2500]],
  archers:[['丁奉','spear',3000],['张任','halberd',3000],['韩当','archer',3500],
    ['严颜','archer',3500],['陈登','archer',3000],['郭汜','cavalry',2000]],
};

// Use the first actual common tactic impact only. These are snapshots from
// end-of-round events, not an estimate of added damage or shield absorption.
function guardWindow(b,u,friends) {
  if (!b.effects.some(e=>e.from===u.id && (e.baseName||e.label)==='列阵' && e.phase==='impact' && e.skill)) return null;
  const shield=b.effects.find(e=>e.from===u.id&&e.upgrade==='解围'&&e.shieldGranted>0);
  const protectedUnit=friends.find(a=>a.id===shield?.to);
  return {tick:b.tick,ally:protectedUnit?.name,shield:shield?.shieldGranted||0,archer:protectedUnit?.type==='archer'};
}
function supportWindow(b,u,friends) {
  const e=b.effects.find(v=>v.from===u.id && (v.baseName||v.label)==='振旅' && v.phase==='impact' && v.intentRestored>0);
  if (!e) return null;
  const ally=friends.find(v=>v.id===e.to);
  if (!ally) return {tick:b.tick,sameRow:false};
  const sameRow=ally.statuses.resolve?.sourceSkillName==='振军'&&ally.statuses.resolve?.sourceId===u.id;
  assert.equal(e.upgrade,'余策');
  return {tick:b.tick,ally:ally.name,actual:e.intentRestored,sameRow};
}

function rushWindow(b,u) {
  const e=b.effects.find(v=>v.from===u.id && (v.baseName||v.label)==='冲阵' && v.phase==='impact'
    && v.skill && v.to!==u.id && (v.damage>0 || v.shieldAbsorbed>0));
  if (!e) return null;
  const target=b.sides[1-u.side].units.find(v=>v.id===e.to);
  return {tick:b.tick,enemy:target.name,archer:target.type==='archer',flank:u.deploymentBehavior?.flank,
    damage:e.damage,absorbed:e.shieldAbsorbed||0,drained:b.effects.find(r=>r.from===u.id&&r.to===target.id&&r.upgrade==='骁袭'&&r.intentDrained)?.intentDrained||0};
}

function formation(side,equal,seed,comparison,officer) {
  const {opponent,replace,type,move,skill,observe}=comparison;
  const entry = ([name,type,troops]) => ({id:id(name), type, troops:equal ? 3000 : troops, level:10, retreatAt:null});
  const own = allies.map(row=>entry(row[0]===replace ? [officer,type,row[2]] : row));
  const foe = opponents[opponent].map(entry);
  const input = generateBattle({...defaultCustomBattle(), seed, limit:480, mapId:'plain-open',
    shieldPercent:0, events:[], ownTroopBudget:18000, ownTeam:side ? foe : own, enemyTeam:side ? own : foe});
  planBattleCouncilsAI(input.battle,[0,1]);
  function run(cell) {
    const state = structuredClone(input), b = state.battle;
    if (cell) {
      const {x,y} = sideCell(cell,side);
      assert(!active(b,side).some(u => u.x === x && u.y === y));
      assert.equal(deployBattleUnit(b,id(officer),x,y,side),null);
    }
    start(state);
    for (const team of b.sides) for (const u of team.units) {
      const v = input.battle.sides[u.side].units.find(o => o.id === u.id);
      assert.deepEqual([u.type,u.initial,u.status],[v.type,v.initial,v.status]);
      if (!cell || u.name !== officer) assert.deepEqual([u.x,u.y],[v.x,v.y]);
    }
    const holder=active(b,side).find(u=>u.id===id(officer));
    assert(unitTactics(holder).some(s=>s.baseName===skill&&s.upgrade===comparison.trait),officer);
    while (!b.result && b.tick < 80) {
      advance(b);
      const friends=active(b,side);
      const event = observe(b,holder,friends);
      if (event) return event;
    }
    return null;
  }
  return {ai:run(),moved:run(move)};
}

// Keep the observer's first command in reserve. Use the regular circle and visibility checks.
function firstOrder(map, side, x, y, wait = 0) {
  let state = generateBattle(historicalBattleDraft(map));
  if (map === 'guandu') {
    const plan = newBattleSetup(state,state.battle.sides[0].units.find(u => u.id === id('曹操')).armyId);
    plan.roles.advisor = id('贾诩');
    state = applyBattleSetup(state,plan);
  }
  const b = start(state), meter = side ? b.enemyCommand : b;
  const step = () => advance(b,[1-side]);
  while (!b.result && b.tick < 80 && meter.commandProgress < COMMAND_RESOURCE.capacity) step();
  if (b.result || meter.commandProgress < COMMAND_RESOURCE.capacity) return {map,full:null};
  const full = b.tick;
  for (let i=0; i<wait && !b.result; i++) step();
  const key={guandu:'sowDiscord',chibi:'fireSignal',wuzhang:'holdFirm',yiling:'shareIntent'}[map];
  const area=STRATAGEMS[key];
  const group = stratagemAreaTargets(b,area,{x,y},side);
  const units = group.map(u => ({
    name:u.name, x:u.x, y:u.y, intent:u.intent, stunned:hasStatus(b,u,'stun'),
    remaining:unitTactics(u).filter(s => tacticUsesLeft(u,s)>0).map(s => s.name)
  }));
  const result=issueCommand(b,key,{x,y},side,{ai:false});
  const sample={map,full,tick:b.tick,units,key,result:result||'已下令',after:group.map(u=>({name:u.name,intent:u.intent,statuses:Object.keys(u.statuses).filter(k=>u.statuses[k].sourceCommand===key)}))};
  validateSave(structuredClone(state));
  if (map === 'chibi') {
    sample.attacks = [];
    for (let i=0; i<5 && !b.result; i++) {
      step();
      const hits = b.effects.filter(e => e.phase === 'impact' && e.side === side && !e.skill && !e.ongoing);
      sample.attacks.push(group.filter(u => hits.some(e => e.from === u.id)).map(u => u.name));
    }
  }
  return sample;
}

// Compare against the actual default deployment, with automatic commands and
// the same reserve policy in both runs. Only bond contributions are disabled.
function compareHolders() {
  const samples=[];
  for(const comparison of comparisons) for(const name of comparison.names) {
    const {trait,skill,condition}=comparison;
    const person=people.find(p=>p.name===name);
    assert.equal(person?.trait,trait,name);
    assert.equal(person.skill,skill,name);
    const cases=[];
    for (const seed of [126101,237101]) for (const equal of [false,true]) for (const side of [0,1]) {
      cases.push({side,equal,seed,...formation(side,equal,seed,comparison,name)});
    }
    const count = (key,filter=()=>true)=>cases.filter(c=>c[key] && filter(c[key])).length;
    samples.push({trait,name,skill,pairs:cases.length,aiAny:count('ai'),aiBonus:count('ai',condition),
      movedAny:count('moved'),movedBonus:count('moved',condition),
      ...(skill==='冲阵' ? {aiTroopDamage:count('ai',e=>e.damage>0),movedTroopDamage:count('moved',e=>e.damage>0)} : {}),
      ...(process.argv.includes('--details') ? {cases} : {})});
  }
  console.log(JSON.stringify({rules:RULES_VERSION,bonds:false,samples},null,2));
}
withoutBonds(()=>{
  if(!process.argv.includes('--orders')) return compareHolders();
  const orders = [firstOrder('chibi',0,3,3),firstOrder('guandu',0,7,4),
    firstOrder('wuzhang',1,8,3),firstOrder('yiling',1,9,4,1)];
  console.log(JSON.stringify({rules:RULES_VERSION,bonds:false,orders},null,2));
});
