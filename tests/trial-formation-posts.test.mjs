import test from 'node:test';
import assert from 'node:assert/strict';
import {ATTACK_MS,SIMULATION_MS,VOLLEY_MS,createTrialBattle,stepTrial,trialMoveSpeed} from '../formation-trial.mjs';
import {sideCell} from '../hex-grid.mjs';
import {createMusterBattle,musterReserve,trialMuster} from '../trial-muster.mjs';
import {formations,musterPosts,postPriorities,preparePosts} from '../scripts/trial-formation-posts.mjs';

const blue = (id,type,x,y,post) => ({id,side:0,type,x,y,post});
const red = (id,type,x,y,post) => ({id,side:1,type,x,y,post});
const rotate = roster => roster.map(u=>({...u,side:1-u.side,...sideCell(u,1)}));
const unit = (b,id) => b.units.find(u=>u.id===id);
const hits = (b,id) => b.events.filter(e=>e.actor===id && e.amount>0);
function runTo(b,ms) {
  while(b.result===null && b.timeMs<ms) stepTrial(b,postPriorities);
}

test('changing formation or exchanging posts preserves every detachment and the opposing deployment',()=>{
  const enemy=trialMuster('column','line','mass','focused').filter(u=>u.side);
  for(const budget of ['even','heavy']) for(const count of [5,6,8]) {
    const troops=budget==='even' ? [2000,2000,2000,2000,2000] : [2400,1600,2400,1600,2000];
    for(const slot of [0,2,4].slice(0,count-5)) {
      troops[slot]/=2;
      troops.push(troops[slot]);
    }
    for(const formation of Object.keys(formations)) for(const swap of [false,true]) {
      const roster=musterPosts({opponent:'column',layout:'mass',strength:'focused',formation,budget,count,swap});
      const own=roster.filter(u=>!u.side);
      assert.equal(musterReserve(roster),0);
      assert.deepEqual(roster.filter(u=>u.side),enemy);
      assert.deepEqual(own.map(u=>u.troops),troops);
      assert.deepEqual(own.map(u=>u.type),['halberd','halberd','archer','spear','cavalry','halberd','archer','cavalry'].slice(0,count));
      const expected=formations[formation].cells.slice(0,count);
      if(swap) [expected[0],expected[4]]=[expected[4],expected[0]];
      assert.deepEqual(own.map(u=>[u.x,u.y]),expected);
      assert.ok(own.every((u,i)=>u.post===u.x && u.id==='0-'+i));
      createMusterBattle(roster);
    }
  }
});

test('the same legal line and troop counts yield a different first cavalry target only with post AI enabled',()=>{
  for(const budget of ['even','heavy']) for(const mirrored of [false,true]) {
    const roster=musterPosts({opponent:'riders',layout:'standard',strength:'even',formation:'line',budget,count:5});
    const team=mirrored?rotate(roster):roster;
    const place=createMusterBattle(team,'open',mirrored), posts=createMusterBattle(team,'open',mirrored);
    preparePosts(posts);
    assert.deepEqual(posts,place);
    const firstTarget=(b,ai)=>{
      while(b.result===null && !hits(b,'0-4').length) stepTrial(b,ai);
      return hits(b,'0-4')[0]?.target;
    };
    assert.equal(firstTarget(place),'1-1');
    assert.equal(firstTarget(posts,postPriorities),'1-0');
  }
});

// Mid-battle, three enemies are adjacent to the rider. Only one is fighting
// a second melee ally and only one is within two hexes of the friendly bow.
const contact = post => [
  blue('rider','cavalry',5,3,post),blue('ally','spear',7,3,3),blue('bow','archer',5,0,1),
  red('ordinary','spear',4,3),red('engaged','spear',6,3),red('threat','spear',5,2),
];

test('on identical hexes the vanguard, centre and rear choose different legal opponents',()=>{
  for(const [post,expected] of [[3,'ordinary'],[2,'engaged'],[1,'threat']]) {
    for(const roster of [contact(post),rotate(contact(post)).reverse()]) {
      const b=createTrialBattle(roster);
      preparePosts(b);
      stepTrial(b,postPriorities);
      assert.deepEqual(hits(b,'rider').map(e=>e.target),[expected]);
    }
  }
});

test('a new opportunity to help does not break contact but matters once the original enemy falls',()=>{
  const b=createTrialBattle(contact(2));
  const ally=unit(b,'ally'), rider=unit(b,'rider');
  ally.x=8;
  unit(b,'ordinary').hp=30;
  stepTrial(b,postPriorities);
  assert.equal(rider.target,'ordinary');
  ally.x=7;
  runTo(b,SIMULATION_MS+ATTACK_MS);
  assert.deepEqual(hits(b,'rider').map(e=>e.target),['ordinary','ordinary']);
  assert.equal(unit(b,'ordinary').hp,0);
  stepTrial(b,postPriorities);
  assert.equal(rider.target,'engaged');
});

test('post assignment can restrict escort and wing roles but cannot grant them away from their physical positions',()=>{
  for(const post of [1,2,3,undefined]) {
    const b=createTrialBattle([
      blue('wing','cavalry',3,1,post),blue('inner','cavalry',3,3,post),
      blue('escort','spear',1,4,post),blue('bow','archer',1,5,post),blue('far','spear',1,7,post),
      red('enemy','spear',10,3),
    ]);
    preparePosts(b);
    const escort=post===1 || !post;
    assert.equal(unit(b,'wing').role,post===3 || !post?'wing':'front');
    assert.equal(unit(b,'inner').role,'front');
    assert.equal(unit(b,'escort').role,escort?'guard':'front');
    assert.equal(unit(b,'escort').partner,escort?'bow':null);
    assert.equal(unit(b,'far').role,'front');
    assert.equal(unit(b,'bow').role,'archer');
  }
});

test('an actual interception takes precedence over helping an ally against the bow',()=>{
  const b=createTrialBattle([
    blue('rider','cavalry',4,3,2),blue('ally','spear',6,1,3),
    red('escort','spear',6,3,1),red('bow','archer',6,2,1),
  ]);
  preparePosts(b);
  runTo(b,1100);
  assert.ok(b.events.some(e=>e.kind==='intercept' && e.actor==='escort' && e.target==='rider'));
  assert.equal(unit(b,'ally').target,'bow');
  assert.equal(hits(b,'rider')[0]?.target,'escort');
  assert.ok(b.events.some(e=>e.kind==='brace' && e.actor==='escort' && e.target==='rider'));
});

test('a new preferred target cannot redirect a volley that has already locked its area',()=>{
  const b=createTrialBattle([
    blue('bow','archer',4,3,2),blue('screen','spear',5,3,3),blue('ally','spear',5,1,3),
    red('original','spear',6,3),red('inside','spear',7,3),red('new','spear',4,0),
  ]);
  preparePosts(b);
  stepTrial(b,postPriorities);
  assert.ok(b.events.some(e=>e.kind==='aim' && e.target==='original'));
  unit(b,'original').x=8;
  unit(b,'new').y=1;
  const order=postPriorities(b,unit(b,'bow'),b.units.filter(u=>u.side));
  assert.deepEqual(order.preferred.map(u=>u.id),['new']);
  runTo(b,SIMULATION_MS+VOLLEY_MS);
  assert.deepEqual(hits(b,'bow').map(e=>[e.kind,e.target]),[['volley','inside']]);
});

test('only a reachable support opportunity permits a charge beyond the line',()=>{
  for(const post of [1,2]) for(const help of [false,true]) {
    // At two hexes from a bow the threat is immediate. A melee ally must be adjacent.
    const ally=post===1 ? blue('ally','archer',7,help?1:0,1) : blue('ally','spear',7,help?2:1,1);
    const b=createTrialBattle([
      blue('rider','cavalry',5,3,post),blue('front','spear',7-post,6,3),ally,red('foe','spear',7,3),
    ]);
    preparePosts(b);
    runTo(b,1100);
    assert.equal(unit(b,'rider').x,help?6:5);
    assert.equal(b.events.some(e=>e.kind==='impact' && e.actor==='rider'),help);
  }
});

test('the centre holds level and the rear one step behind until the last forward melee falls',()=>{
  for(const post of [1,2]) for(const mirrored of [false,true]) {
    const roster=[
      blue('rider','cavalry',post+2,3,post),blue('front','spear',4,6,3),blue('archer','archer',4,0,3),
      red('distant','spear',9,3),red('killer','archer',6,6),
    ];
    const b=createTrialBattle(mirrored?rotate(roster):roster);
    preparePosts(b);
    const rider=unit(b,'rider'), march=1000/trialMoveSpeed(b,rider);
    unit(b,'front').hp=1;
    unit(b,'killer').attackAt=march;
    runTo(b,march);
    assert.equal(unit(b,'front').hp,0);
    assert.equal(sideCell(rider,rider.side).x,post+2,'same-tick decisions still see the front alive');
    stepTrial(b,postPriorities);
    assert.equal(sideCell(rider,rider.side).x,post+3,'a surviving bow cannot hold the line');
  }
});

test('an unreachable preferred enemy in a sealed corner does not prevent a legal charge elsewhere',()=>{
  const b=createTrialBattle([
    blue('rider','cavalry',5,3,2),blue('blockA','spear',1,0,1),blue('blockB','spear',0,1,1),
    red('corner','spear',0,0),red('open','spear',7,3),
  ]);
  preparePosts(b);
  const order=postPriorities(b,unit(b,'rider'),b.units.filter(u=>u.side));
  assert.deepEqual(order.preferred.map(u=>u.id),['corner']);
  runTo(b,1100);
  assert.deepEqual(hits(b,'rider').map(e=>[e.kind,e.target]),[['impact','open']]);
});
