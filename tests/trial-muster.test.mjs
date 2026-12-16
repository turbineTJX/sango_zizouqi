import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMusterUnit,assignMusterTroops,changeMusterType,createMusterBattle,
  musterReserve,removeMusterUnit,splitMusterUnit,trialMuster,
} from '../trial-muster.mjs';
import {advanceTrial,stepTrial,trialDeployment,trialAttackRange,trialScreen,TRIAL_ARMIES,TRIAL_LAYOUTS,TRIAL_STRENGTHS} from '../formation-trial.mjs';
import {sideCell} from '../hex-grid.mjs';

const blue = roster => roster.filter(u => u.side === 0);
const red = roster => roster.filter(u => u.side === 1);
const byId = (roster,id) => roster.find(u => u.id === id);

function checkBudget(roster,reserve) {
  assert.equal(musterReserve(roster),reserve);
  assert.equal(blue(roster).reduce((n,u) => n+u.troops,0)+reserve,10000);
  assert.ok(blue(roster).every(u => Number.isSafeInteger(u.troops) && u.troops >= 1000));
  assert.equal(new Set(roster.map(u => u.id)).size,roster.length);
  assert.equal(new Set(roster.map(u => [u.x,u.y].join())).size,roster.length);
}

// Start with a valid deployment, then isolate the contact under test.
function frontContact() {
  const roster=trialMuster().filter(u=>['0-0','0-2','1-0','1-1'].includes(u.id));
  const b=createMusterBattle(roster);
  const [guard,bow,target,other]=b.units;
  Object.assign(guard,{x:5,y:3});
  Object.assign(bow,{x:4,y:3});
  Object.assign(target,{x:7,y:3});
  Object.assign(other,{x:8,y:3});
  return {b,guard,bow,target,other};
}

test('screening needs a live melee ally within two hexes ahead, and changes with the front',()=>{
  const {b,guard,bow,target}=frontContact();
  for(const [x,y,type,expected] of [[5,3,'archer',2],[4,2,'spear',2],[3,3,'cavalry',2],
    [6,1,'halberd',2],[6,3,'spear',3],[5,3,'cavalry',3]]) {
    Object.assign(guard,{x,y,type});
    assert.equal(trialAttackRange(b,bow),expected);
    assert.equal(trialScreen(b,bow),expected===3?guard:undefined);
  }
  guard.hp=0;
  stepTrial(b);
  assert.equal(bow.target,null);
  target.x=6;
  stepTrial(b);
  assert.equal(bow.target,target.id);
  assert.ok(b.events.some(e=>e.actor===bow.id && e.kind==='hit'));
  assert.equal(bow.volley,null);
});

test('contact interrupts a volley and the bow may only engage the adjacent enemy',()=>{
  for(const reason of ['screen','contact']) {
    const {b,guard,bow,other}=frontContact();
    stepTrial(b);
    assert.ok(bow.volley);
    const ready=bow.ready;
    if(reason==='screen') guard.hp=0;
    else Object.assign(other,{x:4,y:2});
    stepTrial(b);
    assert.equal(bow.volley,null);
    assert.equal(bow.ready,ready);
    assert.equal(b.events.filter(e=>e.actor===bow.id && e.kind==='interrupt' && e.reason===reason).length,1);
    advanceTrial(b,650);
    assert.ok(!b.events.some(e=>e.kind==='volley'));
    if(reason==='contact') {
      assert.equal(trialAttackRange(b,bow),1);
      assert.ok(b.events.some(e=>e.actor===bow.id && e.target===other.id && e.kind==='hit'));
    }
  }
});

test('two half-size companies share a full attack and surplus troops do not multiply it',()=>{
  const damage=troops=>{
    const roster=trialMuster().filter(u=>u.id==='0-0'||u.id==='1-0');
    roster[0].troops=troops;
    const b=createMusterBattle(roster);
    Object.assign(b.units[1],{x:4,y:3});
    stepTrial(b);
    return b.events.find(e=>e.actor==='0-0' && e.kind==='hit').amount;
  };
  assert.equal(damage(1000)*2,damage(2000));
  assert.equal(damage(2000),damage(5000));
});

test('unscreened last bows close the gap between the two bridges instead of switching banks forever',()=>{
  const b=createMusterBattle(trialMuster('tutorial','line','guard'),'river-twin-bridges');
  advanceTrial(b,78000);
  assert.ok(b.timeMs<78000);
  assert.ok(b.units.every(u=>!u.hp || u.side===b.result));
  assert.ok(b.events.some(e=>e.actor==='0-2' && e.target==='1-2' && e.amount>0));
});

function rejected(roster,edit,...args) {
  const before = structuredClone(roster);
  assert.equal(edit(roster,...args),false,edit.name+' '+args.join());
  assert.deepEqual(roster,before);
}

test('muster preserves all preset posts and gives each army its actual independent headcount',() => {
  const view = ({id,side,type,x,y,troops}) => ({id,side,type,x,y,troops});
  assert.deepEqual(createMusterBattle().units.map(view),trialMuster().map(view));
  for (const [opponent,layouts] of Object.entries(TRIAL_LAYOUTS)) for (const layout of Object.keys(layouts)) {
    for (const strength of Object.keys(TRIAL_STRENGTHS)) for (const army of Object.keys(TRIAL_ARMIES)) {
      const roster = trialMuster(opponent,army,layout,strength);
      const preset = trialDeployment(opponent,army,layout,strength);
      assert.deepEqual(roster.map(view),preset.map(u => ({...view(u),troops:u.troops*20})));
      assert.deepEqual(blue(roster).map(u => u.troops),[2000,2000,2000,2000,2000]);
      checkBudget(roster,0);
      assert.deepEqual(createMusterBattle(roster).units.map(u => u.hp),roster.map(u => u.troops));
    }
  }
});

test('odd splits keep the extra soldier with the original unit and spend no reserves',() => {
  const r = trialMuster('column','bows','mass','reinforced');
  const enemy = structuredClone(red(r));
  assert.ok(assignMusterTroops(r,'0-1',1000));
  assert.ok(assignMusterTroops(r,'0-2',2001));
  checkBudget(r,999);
  rejected(r,addMusterUnit,'archer',0,0);
  assert.ok(splitMusterUnit(r,'0-2',0,0,'hill-pass'));
  const child = blue(r).find(u => u.x === 0 && u.y === 0);
  assert.equal(child.type,'archer');
  assert.equal(child.troops,1000);
  assert.equal(byId(r,'0-2').troops,1001);
  checkBudget(r,999);
  assert.ok(changeMusterType(r,child.id,'cavalry'));
  assert.equal(byId(r,child.id).type,'cavalry');
  assert.equal(byId(r,'0-2').type,'archer');
  checkBudget(r,999);
  assert.ok(removeMusterUnit(r,child.id));
  checkBudget(r,1999);
  assert.ok(addMusterUnit(r,'spear',0,0));
  const added = blue(r).find(u => u.x === 0 && u.y === 0);
  assert.equal(added.troops,1000);
  assert.equal(added.type,'spear');
  checkBudget(r,999);
  assert.deepEqual(red(r),enemy);
});

test('invalid edits never change either army or spend a reserve',() => {
  const r = trialMuster();
  rejected(r,addMusterUnit,'spear',0,0);
  for (const count of [999,0,-1,1000.5,'1000',NaN,Infinity,2001]) rejected(r,assignMusterTroops,'0-0',count);
  for (const id of ['1-0','missing']) {
    rejected(r,assignMusterTroops,id,1000);
    rejected(r,removeMusterUnit,id);
    rejected(r,changeMusterType,id,'cavalry');
    rejected(r,splitMusterUnit,id,0,0);
  }
  assert.ok(assignMusterTroops(r,'0-0',1999));
  rejected(r,splitMusterUnit,'0-0',0,0);
  assert.ok(assignMusterTroops(r,'0-0',1000));
  for (const type of ['invalid','toString']) {
    rejected(r,changeMusterType,'0-1',type);
    rejected(r,addMusterUnit,type,0,0);
  }
  for (const [x,y] of [[3,3],[1,2],[4,0],[-1,0],[0,8],[0,-1],[0.5,2]]) {
    rejected(r,splitMusterUnit,'0-1',x,y);
    rejected(r,addMusterUnit,'spear',x,y);
  }
  rejected(r,splitMusterUnit,'0-1',0,0,'unknown');
  rejected(r,addMusterUnit,'spear',0,0,'unknown');
  checkBudget(r,1000);
});

test('the eighth slot is usable, the ninth is refused even with soldiers to spare',() => {
  const r = trialMuster();
  for (let i=0;i<3;i++) assert.ok(splitMusterUnit(r,'0-'+i,0,i));
  assert.ok(assignMusterTroops(r,'0-4',1000));
  checkBudget(r,1000);
  rejected(r,splitMusterUnit,'0-3',0,3);
  rejected(r,addMusterUnit,'archer',0,3);
  assert.ok(removeMusterUnit(r,'0-1'));
  assert.ok(addMusterUnit(r,'archer',0,3));
  checkBudget(r,1000);
  const snapshot = structuredClone(r);
  const b = createMusterBattle(r,'river-twin-bridges');
  assert.equal(blue(b.units).length,8);
  advanceTrial(b,120000);
  assert.notEqual(b.result,null);
  assert.ok(b.events.some(e => e.amount > 0));
  for (const u of b.units) {
    const lost = b.events.reduce((n,e) => n+(e.target === u.id && e.amount > 0 ? e.amount : 0),0);
    assert.equal(u.hp+lost,byId(snapshot,u.id).troops);
  }
  assert.deepEqual(r,snapshot);
});

test('one unit can deploy alone or carry the full budget, and cannot be removed',() => {
  const r = trialMuster();
  for (const u of blue(r).slice(1)) assert.ok(removeMusterUnit(r,u.id));
  rejected(r,removeMusterUnit,'0-0');
  checkBudget(r,8000);
  assert.equal(blue(createMusterBattle(r).units).length,1);
  assert.ok(assignMusterTroops(r,'0-0',10000));
  checkBudget(r,0);
  assert.equal(blue(createMusterBattle(r).units)[0].hp,10000);
  rejected(r,assignMusterTroops,'0-0',10001);
});

test('battle entry validates both armies even when a caller bypasses the muster editors',() => {
  assert.throws(() => createMusterBattle([]));
  for (const props of [{id:'1-0'},{id:''},{side:2}]) {
    const r = trialMuster();
    Object.assign(r[0],props);
    assert.throws(() => createMusterBattle(r));
  }
  for (const side of [0,1]) {
    const only = side ? red : blue;
    assert.throws(() => createMusterBattle(only(trialMuster())));
    const patch = side ? {x:9} : {x:4};
    for (const props of [patch,{y:8},{x:0.5},{type:'unknown'},{troops:999},{troops:1000.5},{troops:NaN}]) {
      const r = trialMuster();
      Object.assign(only(r)[0],props);
      assert.throws(() => createMusterBattle(r));
    }
    const r = trialMuster(), [first,second] = only(r);
    Object.assign(first,{x:second.x,y:second.y});
    assert.throws(() => createMusterBattle(r));
    const nine = trialMuster();
    for (const u of only(nine)) u.troops = 1000;
    for (let y=0;y<4;y++) nine.push({...only(nine)[0],id:'extra-'+y,x:side ? 13 : 0,y});
    assert.throws(() => createMusterBattle(nine));
  }
  const over = trialMuster();
  over[0].troops++;
  assert.throws(() => createMusterBattle(over));
});

test('rotating the board preserves the player budget and the larger opposing army',() => {
  const r = trialMuster('column','bows','guard','reinforced');
  const rotate = roster => roster.map(u => ({...u,...sideCell(u,1),side:1-u.side}));
  assert.ok(splitMusterUnit(r,'0-2',0,1));
  const normal = createMusterBattle(r,'forest-belt');
  const mirrored = createMusterBattle(rotate(r),'forest-belt',true);
  for (const b of [normal,mirrored]) advanceTrial(b,120000);
  assert.deepEqual(mirrored.units.map(u => u.hp),normal.units.map(u => u.hp));
  assert.equal(mirrored.timeMs,normal.timeMs);
  assert.equal(mirrored.result,normal.result==='draw' ? 'draw' : 1-normal.result);
  r[0].troops++;
  assert.throws(() => createMusterBattle(rotate(r),'forest-belt',true));
});

test('the minimum applies only at deployment, and simultaneous last blows settle together',() => {
  const duel = trialMuster().filter(u => u.id === '0-0' || u.id === '1-0');
  for (const u of duel) Object.assign(u,{troops:1000,y:3});
  for (const units of [duel,duel.toReversed()]) {
    const b = createMusterBattle(units);
    while (b.result === null && b.units.every(u => u.hp === 1000)) stepTrial(b);
    assert.ok(b.units.every(u => u.hp > 0 && u.hp < 1000));
    const before = b.units.map(u => u.hp);
    while (b.result === null && b.units.every((u,i) => u.hp === before[i])) stepTrial(b);
    assert.ok(b.units.every((u,i) => u.hp < before[i]));
    // Continue the same contact at a late stage with a single survivor per unit.
    for (const u of b.units) u.hp = 1;
    advanceTrial(b,2000);
    assert.equal(b.result,'draw');
    assert.ok(b.units.every(u => u.hp === 0));
    const rout = b.events.filter(e => e.kind === 'rout');
    assert.equal(rout.length,2);
    assert.equal(rout[0].timeMs,rout[1].timeMs);
  }
});
