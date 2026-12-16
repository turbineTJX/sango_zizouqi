import test from 'node:test';
import assert from 'node:assert/strict';
import {hexDistance, insideHexGrid, sideCell} from '../hex-grid.mjs';
import {advanceTrial, assignTrialTroops, canEnterTrialCell, createTrialBattle, deployTrialUnit, DEPLOY_DEPTH, SKILL_MS, ATTACK_MS, VOLLEY_MS, stepTrial, TRIAL_ARMIES, TRIAL_FIELDS, TRIAL_LAYOUTS, TRIAL_OPPONENTS, TRIAL_STRENGTHS, trialDeployment, trialGround, trialMarchFactor, trialMoveSpeed, unassignedTrialTroops} from '../formation-trial.mjs';

const make = (id,side,type,x,y) => ({id,side,type,x,y});
function finish(b) {
  while (b.result === null) stepTrial(b);
  return b;
}
const matches = (b,actor,kind,target) => b.events.filter(e =>
  e.actor === actor && e.kind === kind && (target === undefined || e.target === target));
const hits = (b,actor,target) => b.events.filter(e => e.actor === actor && e.target === target && e.amount > 0);

test('simultaneous strikes use surviving strength before either loss, including mutual annihilation',() => {
  for (const survivors of [1,5,7]) {
    const r = [make('a',0,'spear',3,3),make('b',1,'cavalry',4,3)];
    for (const roster of [r,r.toReversed()]) {
      const b = createTrialBattle(roster);
      // Both started at full strength. This exchange tests the remaining headcount cap.
      for (const u of b.units) u.hp = u.id === 'a' ? survivors : 7;
      stepTrial(b);
      assert.equal(b.result,survivors === 7 ? 'draw' : 1);
      assert.equal(hits(b,'a','b')[0].amount,survivors);
      assert.equal(hits(b,'b','a')[0].amount,survivors);
      assert.equal(hits(b,'a','b')[0].timeMs,hits(b,'b','a')[0].timeMs);
    }
  }
});

test('sweep applies the current headcount limit to each foe, without changing the number of targets',() => {
  const b = createTrialBattle([make('line',0,'halberd',5,3),make('a',1,'spear',6,3),make('b',1,'spear',6,2)]);
  b.units[0].hp = 4;
  stepTrial(b);
  assert.deepEqual(matches(b,'line','sweep').map(e=>e.amount),[4,4]);
  assert.equal(hits(b,'a','line')[0].amount+hits(b,'b','line')[0].amount,4);
});

test('a flank needs a mutual close engagement, a separated attacker and an actual melee hit',() => {
  const start = (x,y,type='cavalry') => createTrialBattle([
    make('hold',0,'spear',7,3), make('other',0,type,x,y), make('foe',1,'spear',6,3),
  ]);
  const b = start(5,3);
  b.units[0].hp = 5;
  stepTrial(b);
  const hit = hits(b,'other','foe')[0];
  assert.equal(hit.flankBy,'hold');
  assert.equal(hit.amount,38);
  assert.equal(b.units[0].hp,0,'the pin still counts at the instant of its defeat');
  advanceTrial(b,ATTACK_MS);
  assert.equal(hits(b,'other','foe')[1].flankBy,undefined);
  assert.equal(hits(b,'other','foe')[1].amount,25);
  for (const [x,y,type,expected] of [[7,2,'cavalry',25],[5,3,'archer',9]]) {
    const control = start(x,y,type);
    stepTrial(control);
    const normal = hits(control,'other','foe')[0];
    assert.equal(normal.flankBy,undefined);
    assert.equal(normal.amount,expected);
  }
  const charge = start(4,3);
  advanceTrial(charge,1000);
  const impact = matches(charge,'other','impact','foe')[0];
  assert.equal(impact.flankBy,'hold');
  assert.equal(impact.amount,45);
});

test('marching a larger force costs more progress on the same ground, including a charge',() => {
  assert.equal(trialMarchFactor(1),1);
  assert.equal(trialMarchFactor(150),1.375);
  for (const [troops,ms] of [[100,1000],[150,1400],[200,1750]]) {
    const rider = {...make('rider',0,'cavalry',4,3),troops};
    const b = createTrialBattle([rider,make('foe',1,'archer',6,3)]);
    const speed = trialMoveSpeed(b,b.units[0]);
    assert.equal(speed,1/trialMarchFactor(troops));
    advanceTrial(b,ms-50);
    assert.equal(matches(b,'rider','move').length,0);
    assert.ok(b.units[0].hp < troops);
    assert.equal(trialMoveSpeed(b,b.units[0]),speed);
    stepTrial(b);
    assert.equal(matches(b,'rider','impact','foe')[0].timeMs,ms);
  }
});

test('a shared destination compares fractional progress rather than the size of the column',() => {
  const b = createTrialBattle([{...make('large',0,'spear',5,3),troops:200},make('small',1,'spear',7,3)]);
  // Same gap, both ready this tick. The larger unit has more raw credit
  // while the smaller one is further through its own step.
  const [large,small] = b.units;
  large.credit = 11_150_000;
  small.credit = 6_450_000;
  stepTrial(b);
  assert.equal(small.x,6);
  assert.equal(large.x,5);
});

test('attacks and movement have independent clocks and elapsed-time chunks do not affect play',() => {
  const r = [make('spear',0,'spear',3,1),make('horse',1,'cavalry',4,1),
    make('wing',0,'cavalry',2,6),make('foot',1,'spear',11,5)];
  const b = createTrialBattle(r), copy = createTrialBattle(r);
  advanceTrial(b,3500);
  for (const ms of [23,142,605,1580,1150]) advanceTrial(copy,ms);
  assert.deepEqual(b,copy);
  assert.equal(matches(b,'wing','move')[0].timeMs,1000);
  const attacks = hits(b,'spear','horse');
  assert.ok(attacks.length >= 3);
  assert.equal(attacks[1].timeMs-attacks[0].timeMs,ATTACK_MS);
  assert.ok(attacks[1].timeMs < 1000 && attacks[2].timeMs > 1000);
});

test('opposing movers contest the same empty hex without a side or roster advantage',() => {
  const r = [make('a',0,'spear',5,3),make('b',1,'spear',7,3)];
  for (const roster of [r,r.toReversed()]) {
    const b = createTrialBattle(roster);
    advanceTrial(b,1300);
    assert.deepEqual(b.units.filter(u => u.x === 6 && u.y === 3).map(u => u.id),['a']);
    assert.equal(matches(b,'b','move').length,0);
    finish(b);
    assert.ok(b.events.some(e => e.kind === 'move') && b.events.some(e => e.amount));
    assert.ok(b.timeMs < 78000);
  }
});

test('all selectable fields support existing deployment drafts on both banks and every mixed roster',() => {
  for (const field of Object.keys(TRIAL_FIELDS)) {
    for (const side of [0,1]) for (let x=0;x<DEPLOY_DEPTH;x++) for (let y=0;y<8;y++) {
      const p=sideCell({x,y},side);
      assert.ok(canEnterTrialCell(field,p.x,p.y));
    }
    for (const army of Object.keys(TRIAL_ARMIES)) for (const enemy of Object.keys(TRIAL_OPPONENTS)) {
      const roster = trialDeployment(enemy,army), b = createTrialBattle(roster,field);
      assert.equal(new Set(roster.map(u => u.x+','+u.y)).size,roster.length);
      assert.deepEqual(b.units.map(u => u.hp),roster.map(u => u.troops));
    }
  }
});

test('the last two melee pursuers close on the same bridge instead of reversing at opposite crossings',() => {
  const roster = [{...make('a',0,'spear',8,2),troops:92},{...make('b',1,'spear',5,5),troops:12}];
  for (const swap of [0,1]) {
    const units = roster.map(v => ({...v,side:v.side^swap,...sideCell(v,swap)}));
    const b = finish(createTrialBattle(units,'river-twin-bridges',Boolean(swap)));
    assert.ok(hits(b,'a','b').length && hits(b,'b','a').length);
    assert.equal(b.result,swap);
  }
});

test('red deployment and manpower are independent, public and fixed before blue deploys',() => {
  assert.deepEqual(Object.keys(TRIAL_LAYOUTS).sort(),Object.keys(TRIAL_OPPONENTS).sort());
  assert.throws(()=>trialDeployment('bows','line','cover'),RangeError);
  assert.throws(()=>trialDeployment('bows','line','standard','unknown'),RangeError);
  for (const [opponent,layouts] of Object.entries(TRIAL_LAYOUTS)) {
    const standard = trialDeployment(opponent);
    const blue = standard.filter(u=>!u.side);
    const identities = list => list.filter(u=>u.side).map(({id,type,troops})=>[id,type,troops]);
    for (const strength of Object.keys(TRIAL_STRENGTHS)) {
      const reference = identities(trialDeployment(opponent,'line','standard',strength));
      const formations = new Set();
      for (const layout of Object.keys(layouts)) {
        const roster = trialDeployment(opponent,'line',layout,strength);
        const red = roster.filter(u=>u.side);
        assert.deepEqual(roster.filter(u=>!u.side),blue);
        assert.deepEqual(identities(roster),reference);
        assert.equal(red.reduce((sum,u)=>sum+u.troops,0),red.length*(strength==='reinforced'?120:100));
        assert.ok(red.every(u=>sideCell(u,1).x < DEPLOY_DEPTH));
        const cells = red.map(u=>u.x+','+u.y);
        assert.equal(new Set(cells).size,cells.length);
        formations.add(cells.join('|'));
        for (const field of Object.keys(TRIAL_FIELDS)) {
          const b = createTrialBattle(roster,field);
          assert.ok(b.units.every(u=>u.hp===u.troops));
        }
        assert.equal(unassignedTrialTroops(roster,1),0);
        assert.ok(!assignTrialTroops(roster,red[0].id,red[0].troops+1));
        assert.ok(assignTrialTroops(roster,'0-0',60));
        assert.ok(assignTrialTroops(roster,'0-1',140));
        assert.ok(deployTrialUnit(roster,'0-4',2,2));
        assert.deepEqual(identities(roster),reference);
        assert.deepEqual(roster.filter(u=>u.side),trialDeployment(opponent,'line',layout,strength).filter(u=>u.side));
      }
      assert.equal(formations.size,Object.keys(layouts).length);
    }
  }
});

test('reading the opposing formation changes which approach can reach its objective',() => {
  const fight = (opponent,layout,x,y,{strength='even',forward=false,balanced=false}={}) => {
    const roster = trialDeployment(opponent,'bows',layout,strength);
    if (!balanced) for (const slot of [1,2,3,0,4]) {
      assert.ok(assignTrialTroops(roster,'0-'+slot,[145,70,70,70,145][slot]));
    }
    assert.ok(deployTrialUnit(roster,'0-4',x,y));
    if (forward) assert.ok(deployTrialUnit(roster,'0-3',3,2));
    return finish(createTrialBattle(roster));
  };
  const ride = '0-4', horse = '1-4';
  const outer = fight('tutorial','cover',3,6), inside = fight('tutorial','cover',1,5);
  assert.ok(hits(outer,horse,ride).length);
  assert.ok(hits(inside,horse,'0-0')[0].timeMs < hits(inside,ride,horse)[0].timeMs);
  assert.ok(hits(inside,ride,horse).some(e=>e.flankBy==='0-0'));
  const firstBow = b => b.events.find(e=>e.amount && e.actor===ride &&
    b.units.find(u=>u.id===e.target).type==='archer');
  // In the original weighted deployment, the inside rider no longer reaches a bow at all.
  const stalled = fight('bows','depth',1,5);
  assert.ok(hits(stalled,ride,'1-0').length && hits(stalled,ride,'1-1').length);
  assert.equal(firstBow(stalled),undefined);
  assert.ok(firstBow(fight('bows','depth',3,6)));
  // Keep the same two posts and equalize the slots to compare actual contact times.
  const flank = fight('bows','depth',3,6,{balanced:true});
  const rear = fight('bows','depth',1,5,{balanced:true});
  assert.ok(firstBow(flank).timeMs < firstBow(rear).timeMs);
  const guard = fight('tutorial','cover',1,5,{strength:'reinforced'});
  const advance = fight('tutorial','cover',1,5,{strength:'reinforced',forward:true});
  const spearTime = b=>b.events.find(e=>e.actor==='0-3' && e.amount).timeMs;
  assert.ok(spearTime(advance) < spearTime(guard));
  assert.ok(advance.units.filter(u=>!u.side).reduce((n,u)=>n+u.hp,0) >
    guard.units.filter(u=>!u.side).reduce((n,u)=>n+u.hp,0));
});

test('reordering a mixed roster preserves every timestamped move, cast, hit and casualty',() => {
  const roster = trialDeployment('column','spears');
  // Events committed at the same instant may be listed in either order.
  const records = b => b.events.map(e => JSON.stringify(e)).sort();
  for (const field of Object.keys(TRIAL_FIELDS)) {
    const a = finish(createTrialBattle(roster,field)), b = finish(createTrialBattle(roster.toReversed(),field));
    assert.deepEqual(records(b),records(a),field);
    assert.deepEqual(b.units.map(u => u.hp).reverse(),a.units.map(u => u.hp),field);
  }
});

test('forest delays an unobstructed flank and replay preserves fractional movement',() => {
  const r = [make('rider',0,'cavalry',3,1),make('foe',1,'halberd',12,4)];
  for (const [field,ms] of [['open',1000],['forest-belt',1550]]) {
    const b = createTrialBattle(r,field);
    stepTrial(b);
    const copy = structuredClone(b);
    finish(b);
    assert.deepEqual(b,finish(copy));
    assert.equal(matches(b,'rider','move')[0].timeMs,ms);
  }
});

test('rotating the ground with the armies preserves the actual moves, attacks and losses',() => {
  for (const field of Object.keys(TRIAL_FIELDS)) {
    const r = trialDeployment('column','riders');
    const mirrored = r.map(v => ({...v,side:1-v.side,...sideCell(v,1)}));
    const normal = finish(createTrialBattle(r,field));
    const swapped = finish(createTrialBattle(mirrored,field,true));
    const events = swapped.events.map(e => e.x === undefined ? e : {...e,...sideCell(e,1)});
    assert.deepEqual(events,normal.events,field);
    assert.deepEqual(swapped.units.map(v => v.hp),normal.units.map(v => v.hp),field);
  }
});

test('a charge cannot cross water or rock, and a closed flank uses a passable approach',() => {
  for (const [field,from,middle,to] of [
    ['hill-pass',[7,4],[7,5],[8,6]],['river-twin-bridges',[5,3],[6,4],[6,5]],
  ]) {
    assert.throws(() => createTrialBattle([make('bad',0,'spear',...middle)],field),RangeError);
    const roster = [make('horse',0,'cavalry',...from),make('bow',1,'archer',...to)];
    for (const ground of ['open',field]) {
      const b = finish(createTrialBattle(roster,ground));
      const firstMove = matches(b,'horse','move')[0];
      const charged = matches(b,'horse','charge').some(e => e.timeMs === firstMove.timeMs);
      assert.equal(charged,ground === 'open');
      assert.ok(b.events.filter(e => e.kind === 'move').every(e => canEnterTrialCell(ground,e.x,e.y)));
    }
    const through = finish(createTrialBattle([make('wing',0,'cavalry',3,0),make('enemy',1,'archer',11,0),
      make('front',1,'halberd',10,4)],field));
    const moves = matches(through,'wing','move');
    assert.ok(moves.some(p => p.y >= 2));
    assert.ok(moves.every(p => canEnterTrialCell(field,p.x,p.y)));
    assert.notEqual(through.result,'draw');
    if (field === 'river-twin-bridges') assert.ok(moves.some(p => trialGround(field,p.x,p.y) === 'bridge'));
  }
});

test('starting strength comes from the roster and assigning reserves conserves each army',() => {
  const roster = trialDeployment('column'), original = structuredClone(roster);
  assert.ok(roster.every(v => v.troops === 100));
  for (const [id,n] of [['absent',2],['0-0',101],['0-0',0],['0-0',1.5],['0-0',NaN]]) {
    assert.equal(assignTrialTroops(roster,id,n),false);
  }
  assert.deepEqual(roster,original);
  assert.ok(assignTrialTroops(roster,'0-0',1));
  assert.equal(unassignedTrialTroops(roster,0),99);
  assert.equal(assignTrialTroops(roster,'1-3',101),false);
  const partial = createTrialBattle(roster);
  assert.equal(partial.units.filter(v => v.side === 0).reduce((sum,u) => sum+u.hp,0),401);
  assert.ok(assignTrialTroops(roster,'0-2',199));
  assert.ok(assignTrialTroops(roster,'1-0',60));
  assert.ok(assignTrialTroops(roster,'1-3',140));
  const b = createTrialBattle(roster);
  assert.deepEqual(b.units.map(u => u.hp),roster.map(u => u.troops));
  assert.equal(b.units.find(u => u.id === '0-2').hp,199);
  for (const side of [0,1]) assert.equal(b.units.filter(u => u.side === side).reduce((n,u) => n+u.hp,0),side ? 600 : 500);
  finish(b);
  assert.deepEqual(createTrialBattle(roster).units.map(u => u.hp),b.units.map(u => u.troops));
  assert.throws(() => createTrialBattle([{...roster[0],troops:0}]),RangeError);
});

test('moving only the spear changes its role, on the same legal deployment',() => {
  const r = trialDeployment(), original = structuredClone(r), id = '0-3';
  assert.equal(createTrialBattle(r).units.find(v => v.id === id).partner,'0-2');
  for (const args of [[id,-1,2],[id,4,1],[id,3,3],['1-3',0,0],[id,0,8]]) assert.equal(deployTrialUnit(r,...args),false);
  assert.deepEqual(r,original);
  assert.equal(deployTrialUnit(r,id,3,2),true);
  assert.deepEqual(r.filter(v => v.id !== id),original.filter(v => v.id !== id));
  assert.equal(createTrialBattle(r).units.find(v => v.id === id).role,'front');
  assert.equal(deployTrialUnit(r,id,2,2),true);
  assert.equal(createTrialBattle(r).units.find(v => v.id === id).role,'front','a spear in front of the adjacent bow advances');
  assert.equal(deployTrialUnit(r,'0-4',2,4),true);
  assert.equal(createTrialBattle(r).units.find(v => v.id === '0-4').role,'front');
});

test('both sides keep the same formation relationships across three start distances',() => {
  for (const gap of [0,1,2]) for (const swap of [0,1]) {
    const run = guard => {
      let r = trialDeployment();
      if (!guard) assert.ok(deployTrialUnit(r,'0-3',3,2));
      for (const u of r) {
        if (gap >= 1 && u.side === 0) u.x--;
        if (gap === 2 && u.side === 1) u.x++;
      }
      if (swap) r = r.map(u => ({...u,side:1-u.side,...sideCell(u,1)}));
      const b = createTrialBattle(r);
      let line = null;
      while (b.result === null) {
        stepTrial(b);
        if (!line && b.events.some(e => ['0-0','0-1'].includes(e.actor) && e.amount)) {
          line = b.units.filter(u => ['0-0','0-1'].includes(u.id)).map(u => sideCell(u,swap));
          const bow = sideCell(b.units.find(u => u.id === '0-2'),swap);
          assert.ok(line.every(front => bow.x < front.x),'the deployed bow is behind the two engaging halberds');
        }
      }
      assert.ok(line && line[0].y === 3 && line[1].y === 4 && Math.abs(line[0].x-line[1].x) <= 1);
      assert.notEqual(b.result,'draw');
      assert.ok(b.events.some(e => e.actor === '0-2' && ['aim','hit'].includes(e.kind)));
      assert.ok(hits(b,'0-4','1-2').length,'open wing reaches opposing bow');
      return b;
    };
    const guarded = run(true), advanced = run(false);
    assert.equal(matches(guarded,'0-3','intercept','1-4').length,1);
    assert.equal(matches(advanced,'0-3','intercept').length,0);
    assert.equal(hits(guarded,'1-4','0-2').length,0);
    assert.ok(hits(advanced,'1-4','0-2').length > 0);
  }
});

test('movement is adjacent and exclusive, cooldown and continuation use only battle state',() => {
  const b = createTrialBattle(), previous = new Map(b.units.map(u => [u.id,{...u}]));
  const skillTimes = new Map(), lastMove = new Map();
  while (b.result === null && !b.units.some(v => v.volley)) stepTrial(b);
  assert.ok(b.units.some(v => v.volley));
  const copy = structuredClone(b);
  finish(b);
  assert.deepEqual(b,finish(copy));
  for (const e of b.events) {
    if (e.kind === 'rout') previous.delete(e.actor);
    if (e.kind === 'move') {
      assert.ok(insideHexGrid(e.x,e.y));
      assert.equal(hexDistance(previous.get(e.actor),e),1);
      assert.ok(![...previous.values()].some(p => p.x === e.x && p.y === e.y));
      assert.notEqual(lastMove.get(e.actor),e.timeMs);
      previous.set(e.actor,e);
      lastMove.set(e.actor,e.timeMs);
    }
    if (['brace','sweep','charge','aim'].includes(e.kind)) {
      const last = skillTimes.get(e.actor);
      if (e.kind !== 'sweep' || last !== e.timeMs) assert.ok(last === undefined || e.timeMs-last >= SKILL_MS);
      skillTimes.set(e.actor,e.timeMs);
    }
  }
  const count = b.events.length;
  stepTrial(b);
  assert.equal(b.events.length,count);
});

test('a busy guard holds the first charge, the next rider can strike the bow',() => {
  const b = finish(createTrialBattle([
    make('bow',0,'archer',5,4),make('guard',0,'spear',5,3),
    make('first',1,'cavalry',7,3),make('next',1,'cavalry',8,4),
  ]));
  const stopped = matches(b,'guard','intercept','first')[0];
  assert.ok(stopped && matches(b,'first','charge')[0].timeMs === stopped.timeMs);
  assert.ok(!matches(b,'first','impact').some(e => e.timeMs === stopped.timeMs));
  assert.ok(matches(b,'guard','brace','first').length && matches(b,'first','miss','guard').length);
  assert.equal(matches(b,'guard','intercept','next').length,0);
  const second = matches(b,'next','impact','bow')[0];
  assert.ok(second && hits(b,'guard','first').some(e => e.timeMs >= second.timeMs));
});

test('one rider can free the same guard for two interceptions or break the centre while the bow falls',() => {
  for (const uneven of [false,true]) {
    const initial = trialDeployment('riders');
    if (uneven) {
      for (const [slot,count] of [[1,80],[3,80],[0,120],[2,120]]) {
        assert.ok(assignTrialTroops(initial,'0-'+slot,count));
      }
    }
    const fight = (x,y) => {
      const roster = structuredClone(initial);
      assert.ok(deployTrialUnit(roster,'0-4',x,y));
      return finish(createTrialBattle(roster));
    };
    const wing = fight(3,6), rescue = fight(2,2), centre = fight(2,4), fast = fight(3,5);
    const guard = '0-3', bow = '0-2', rider = '0-4';
    const lostAt = (b,id) => matches(b,id,'rout')[0]?.timeMs;
    const stops = matches(rescue,guard,'intercept');
    assert.equal(stops.length,2);
    const [first,second] = stops;
    assert.notEqual(first.target,second.target);
    assert.ok(hits(rescue,rider,first.target)[0].timeMs < first.timeMs);
    assert.ok(first.timeMs < lostAt(rescue,first.target) && lostAt(rescue,first.target) < second.timeMs);
    assert.ok(!rescue.events.some(e => e.target === bow && e.amount));
    assert.equal(matches(wing,guard,'intercept').length,1);
    assert.ok(lostAt(wing,guard) < lostAt(wing,first.target));
    assert.ok(lostAt(wing,bow));
    // Starting behind the second halberd still breaks the centre but delays relief.
    // At the original, faster post the even-strength bow now survives contact.
    assert.equal(fast.result,0);
    assert.ok(hits(fast,rider,'1-0')[0].timeMs < hits(centre,rider,'1-0')[0].timeMs);
    if (!uneven) {
      const interrupted = matches(fast,bow,'interrupt').find(e=>e.reason==='contact');
      assert.ok(interrupted);
      assert.ok(matches(fast,bow,'hit').some(e=>e.timeMs > interrupted.timeMs));
      assert.equal(lostAt(fast,bow),undefined);
    } else assert.ok(lostAt(fast,bow));
    for (const id of ['1-0','1-1']) {
      assert.ok(hits(centre,rider,id).length);
      assert.ok(lostAt(centre,id) < lostAt(centre,bow));
    }
    assert.ok(lostAt(centre,bow));
    assert.equal(centre.result,0);
    assert.equal(rescue.result,0);
  }
});

test('five vs six can create a local two-on-one by moving only the lower rider',() => {
  const roster = trialDeployment('column','riders');
  const original = finish(createTrialBattle(roster));
  assert.ok(deployTrialUnit(roster,'0-4',3,2));
  const shifted = finish(createTrialBattle(roster));
  const stop = matches(shifted,'0-3','intercept','1-5')[0];
  const flank = hits(shifted,'0-4','1-5').find(e => e.flankBy === '0-3');
  assert.ok(stop && flank && stop.timeMs < flank.timeMs);
  assert.ok(matches(shifted,'1-5','rout')[0].timeMs < matches(original,'1-5','rout')[0].timeMs);
  assert.equal(original.result,1);
  assert.equal(shifted.result,0);
});

test('ordinary hits do not pull a melee unit from its lane, or cause a bow to kite',() => {
  const b = createTrialBattle([make('line',0,'halberd',5,3),make('melee',1,'halberd',6,3),make('bow',1,'archer',6,2)]);
  for (let i=0; i<4; i++) {
    advanceTrial(b,ATTACK_MS);
    assert.equal(b.units[0].target,'melee');
  }
  assert.equal(matches(b,'bow','hit','line').length,4);
  assert.equal(matches(b,'bow','move').length,0);
  assert.equal(matches(b,'line','sweep').length,2);
  assert.equal(matches(b,'line','hit','melee').length,3);
});

test('outside cavalry engages the unit physically blocking its file; an ally cannot be charged through',() => {
  const blocked = createTrialBattle([make('wing',0,'cavalry',4,1),make('block',1,'halberd',5,1),make('bow',1,'archer',8,0)]);
  stepTrial(blocked);
  assert.equal(blocked.units[0].target,'block');
  assert.equal(matches(blocked,'wing','move').length,0);
  const b = createTrialBattle([make('horse',0,'cavalry',5,3),make('own',0,'halberd',6,3),make('foe',1,'halberd',7,3)]);
  advanceTrial(b,1000);
  assert.equal(matches(b,'horse','charge').length,0);
  assert.equal(b.units[0].ready,0,'no cooldown paid without a legal charge');
});

test('former volley fixtures lose the screen or let the spear arrive before the bow aims',() => {
  const exposed = finish(createTrialBattle([make('bow',0,'archer',4,3),make('front',0,'halberd',6,5),
    make('a',1,'spear',7,2),make('b',1,'cavalry',8,3),make('c',1,'halberd',8,4)]));
  const aim = matches(exposed,'bow','aim')[0];
  const stop = matches(exposed,'bow','interrupt')[0];
  assert.equal(stop.reason,'screen');
  assert.ok(aim.timeMs < stop.timeMs && stop.timeMs < aim.timeMs+VOLLEY_MS);
  assert.equal(matches(exposed,'bow','release').length,0);

  const delayed = finish(createTrialBattle([make('front',0,'halberd',4,4),make('bow',0,'archer',3,1),
    make('spear',1,'spear',8,3),make('bait',1,'halberd',6,3),make('red-bow',1,'archer',7,1)]));
  const mark = matches(delayed,'bow','aim')[0];
  const position = matches(delayed,'spear','move').filter(e=>e.timeMs<=mark.timeMs).at(-1);
  assert.ok(hexDistance(position,mark)<=1);
  assert.equal(matches(delayed,'bow','volley','spear')[0].timeMs,mark.timeMs+VOLLEY_MS);
});

test('volley resolves on the marked cells after the windup; a living rider that moves away escapes',() => {
  // Pull the first halberd back one hex against the two central riders.
  const roster = trialDeployment('riders','line','centre'), bow = '0-2', rider = '1-3';
  assert.ok(deployTrialUnit(roster,'0-0',2,3));
  const b = createTrialBattle(roster);
  const pos = new Map(b.units.map(v => [v.id,{...v}]));
  finish(b);
  let atAim, mark, escaped = false, closeHit = false;
  const within = area => [...pos.values()].filter(v => v.side === 1 && hexDistance(v,area) <= 1).map(v => v.id);
  for (const e of b.events) {
    if (e.kind === 'move') Object.assign(pos.get(e.actor),{x:e.x,y:e.y});
    if (e.kind === 'rout') pos.delete(e.actor);
    if (e.actor !== bow) continue;
    if (e.kind === 'aim') { mark = e; atAim = within(mark); }
    if (e.kind === 'release') {
      assert.deepEqual([e.timeMs,e.x,e.y],[mark.timeMs+VOLLEY_MS,mark.x,mark.y]);
      const current = within(e);
      assert.deepEqual(matches(b,bow,'volley').filter(v => v.timeMs === e.timeMs).map(v => v.target).sort(),current.sort());
      if (atAim.includes(rider) && pos.has(rider) && !current.includes(rider)) escaped = true;
    }
    if (escaped && e.kind === 'hit' && pos.has(rider) && hexDistance(pos.get(bow),pos.get(rider)) === 1) {
      assert.equal(hexDistance(pos.get(bow),pos.get(e.target)),1);
      closeHit = true;
    }
  }
  assert.ok(escaped);
  assert.ok(closeHit,'a rider escaping the marked area can still be hit at close quarters');
});

test('a unit moving into a marked volley area before release takes damage',() => {
  // From the same opening pull back the bow instead. The spear moves on the release tick.
  const roster = trialDeployment('riders','line','centre'), bow = '0-2', spear = '1-1';
  assert.ok(deployTrialUnit(roster,bow,0,2));
  let pos = roster.find(v => v.id === spear), mark, outside, entered = false;
  for (const e of finish(createTrialBattle(roster)).events) {
    if (e.actor === spear && e.kind === 'move') pos = e;
    if (e.kind === 'aim' && e.actor === bow) {
      mark = e;
      outside = hexDistance(pos,mark) > 1;
    }
    if (e.kind === 'volley' && e.actor === bow && e.target === spear && outside) {
      assert.equal(pos.timeMs,e.timeMs);
      assert.ok(hexDistance(pos,mark) <= 1);
      assert.equal(e.timeMs,mark.timeMs+VOLLEY_MS);
      assert.ok(e.amount > 0);
      entered = true;
    }
  }
  assert.ok(entered);
});
