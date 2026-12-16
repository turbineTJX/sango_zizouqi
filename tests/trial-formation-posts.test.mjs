import test from 'node:test';
import assert from 'node:assert/strict';
import {ATTACK_MS,SIMULATION_MS,VOLLEY_MS,createTrialBattle,stepTrial,trialMoveSpeed} from '../formation-trial.mjs';
import {sideCell} from '../hex-grid.mjs';
import {musterReserve,trialMuster} from '../trial-muster.mjs';
import {
  cellLabel,cellPost,createPostBattle,formations,musterPosts,postPriorities,preparePosts,reinforcePosts,stepPostBattle,
} from '../scripts/trial-formation-posts.mjs';

const blue = (id,type,x,y,post) => ({id,side:0,type,x,y,post});
const red = (id,type,x,y,post) => ({id,side:1,type,x,y,post});
const rotate = roster => roster.map(u=>({...u,side:1-u.side,...sideCell(u,1)}));
const unit = (b,id) => b.units.find(u=>u.id===id);
const hits = (b,id) => b.events.filter(e=>e.actor===id && e.amount>0);
function runTo(b,ms) {
  while(b.result===null && b.timeMs<ms) stepTrial(b,postPriorities);
}

const sample = {opponent:'riders',layout:'standard',strength:'even',budget:'even',count:5};
const riderCells = {
  line:{post:2,attack:10,intent:0},
  point:{post:3,attack:0,intent:20},
  ring:{post:1,attack:-5,intent:0},
};
const effect = ({post,attack,initialIntent}) => ({post,attack,intent:initialIntent});

test('changing formation preserves every starting hex, detachment and opposing deployment',()=>{
  const enemy=trialMuster('column','line','mass','focused').filter(u=>u.side);
  const cells=[[3,2],[3,4],[1,3],[3,6],[2,3],[3,0],[2,2],[3,5]];
  for(const budget of ['even','heavy']) for(const count of [5,6,8]) {
    const troops=budget==='even' ? [2000,2000,2000,2000,2000] : [2400,1600,2400,1600,2000];
    for(const slot of [0,2,4].slice(0,count-5)) {
      troops[slot]/=2;
      troops.push(troops[slot]);
    }
    for(const swap of [false,true]) {
      const roster=musterPosts({opponent:'column',layout:'mass',strength:'focused',budget,count,swap});
      const before=structuredClone(roster);
      const own=roster.filter(u=>!u.side);
      assert.equal(musterReserve(roster),0);
      assert.deepEqual(roster.filter(u=>u.side),enemy);
      assert.deepEqual(own.map(u=>u.troops),troops);
      assert.deepEqual(own.map(u=>u.type),['halberd','halberd','archer','spear','cavalry','halberd','archer','cavalry'].slice(0,count));
      const expected=cells.slice(0,count);
      if(swap) [expected[0],expected[4]]=[expected[4],expected[0]];
      assert.deepEqual(own.map(u=>[u.x,u.y]),expected);
      assert.ok(own.every((u,i)=>u.id==='0-'+i && !('post' in u) && !('attack' in u) && !('intent' in u)));
      for(const formation of Object.keys(formations)) {
        const b=createPostBattle({roster,formation,mode:'full'});
        assert.equal(b.units.length,roster.length);
        for(const {id,type,x,y,side,troops} of before) {
          const u=unit(b,id);
          assert.deepEqual([u.type,u.x,u.y,u.side,u.troops,u.hp],[type,x,y,side,troops,troops]);
          const expectedCell=cellPost(side?'line':formation,{x,y},side);
          assert.deepEqual(effect(u),expectedCell);
          assert.equal(u.intent,20+expectedCell.intent);
          assert.equal(u.credit,0);
        }
        assert.deepEqual(effect(unit(b,swap?'0-0':'0-4')),riderCells[formation]);
        assert.deepEqual(roster,before);
      }
    }
  }
});

test('the same cell has side-relative duties and attributes, independently switchable',()=>{
  const roster=musterPosts(sample);
  for(const [formation,{post,attack,intent}] of Object.entries(riderCells)) {
    const duties=new Set();
    assert.equal(formations[formation].cells.length,32);
    for(let x=0;x<4;x++) for(let y=0;y<8;y++) {
      const value=cellPost(formation,{x,y});
      assert.deepEqual(cellPost(formation,sideCell({x,y},1),1),value);
      duties.add(value.post);
      assert.match(cellLabel(formation,{x,y}),/^(前锋|中军|殿后)，(无加成|(攻击|初始战意)[+-]\d+)$/);
    }
    assert.deepEqual(duties,new Set([1,2,3]));
    assert.throws(()=>cellPost(formation,{x:4,y:0}),RangeError);
    assert.throws(()=>cellPost(formation,{x:-1,y:1}),RangeError);
    for(const rotated of [false,true]) for(const mode of ['full','posts','bonus','plain']) {
      const b=createPostBattle({roster,formation,rotated,mode});
      const rider=unit(b,'0-4');
      assert.deepEqual(sideCell(rider,rider.side),{x:2,y:3});
      assert.equal(rider.side,Number(rotated));
      const attributes=mode==='bonus'||mode==='full';
      assert.deepEqual(effect(rider),{
        post:mode==='posts'||mode==='full'?post:0,
        attack:attributes?attack:0,
        intent:attributes?intent:0,
      });
      assert.equal(rider.intent,attributes?20+intent:20);
    }
  }
});

test('empty hex previews distinguish unmodified duties and signed attribute effects',()=>{
  const roster=musterPosts(sample);
  for(const [formation,x,y,label] of [
    ['line',0,0,'殿后，无加成'],['line',1,4,'殿后，无加成'],
    ['line',2,1,'中军，攻击+10'],['line',2,6,'中军，攻击-5'],
    ['point',3,3,'前锋，初始战意+20'],['ring',2,5,'中军，初始战意-10'],
  ]) {
    assert.ok(!roster.some(u=>u.x===x && u.y===y));
    assert.equal(cellLabel(formation,{x,y}),label);
    assert.equal(cellLabel(formation,sideCell({x,y},1),1),label);
  }
});

test('switching back and swapping the occupant recompute signed starting intent without stacking',()=>{
  let roster=musterPosts(sample);
  for(const [formation,offset] of [['line',10],['ring',0],['point',0],['line',10],['line',10]]) {
    const b=createPostBattle({roster,formation});
    const u=unit(b,'0-1');
    assert.equal(u.initialIntent,offset);
    assert.equal(u.intent,20+offset);
    roster=b.units;
  }
  // The previous holder of +10 now occupies the -10 hex and vice versa.
  const a=roster.find(u=>u.id==='0-1'), c=roster.find(u=>u.id==='0-3');
  [a.y,c.y]=[c.y,a.y];
  const b=createPostBattle({roster,formation:'line'});
  assert.equal(unit(b,a.id).intent,10);
  assert.equal(unit(b,c.id).intent,30);
});

test('attack and starting intent do not change the first step or march speed',()=>{
  const roster=musterPosts(sample);
  for(const formation of Object.keys(formations)) {
    const b=createPostBattle({roster,formation,mode:'bonus'});
    while(b.timeMs<2400 && b.result===null) stepPostBattle(b);
    const moves=b.events.filter(e=>e.actor==='0-4' && e.kind==='move');
    assert.deepEqual(moves.map(e=>e.timeMs),[1000,2000]);
  }
});

// Keep the real deployment and cell effects. Move just the opposing spear to
// isolate a single first contact without intervening allies or flank damage.
function cavalryDuel(formation,{troops=2000,distance=1,mode='full'}={}) {
  const roster=musterPosts(sample).filter(u=>u.id==='0-4' || u.id==='1-1');
  roster.find(u=>!u.side).troops=troops;
  // Use an unmodified front cell on the red side so the duel isolates
  // the rider's bonuses, rather than the enemy's +10 initial intent.
  Object.assign(roster.find(u=>u.side),sideCell({x:3,y:2},1));
  const b=createPostBattle({roster,formation,mode});
  const rider=unit(b,'0-4'), foe=unit(b,'1-1');
  Object.assign(foe,{x:rider.x+distance,y:rider.y});
  return {b,rider,foe};
}

test('actual basic attacks apply signed attack points after splitting, round once and respect remaining troops',()=>{
  for(const [formation,troops,damage] of [
    ['line',2000,550],['ring',2000,475],['point',2000,500],
    ['line',1000,275],['ring',1000,238],['line',1013,279],['line',3000,550],
  ]) {
    const {b,rider,foe}=cavalryDuel(formation,{troops});
    stepPostBattle(b);
    assert.deepEqual(hits(b,rider.id).map(e=>[e.kind,e.amount]),[['hit',damage]]);
    assert.equal(foe.hp,foe.troops-damage);
    assert.equal(rider.hp,troops-200);
    assert.equal(rider.intent,20+riderCells[formation].intent+20);
    assert.equal(foe.intent,40);
  }
  const {b,rider,foe}=cavalryDuel('line');
  rider.hp=13;
  stepPostBattle(b);
  assert.equal(rider.hp,0);
  assert.equal(foe.hp,foe.troops-13);
});

test('a half point of unmodified damage rounds up with an uneven detachment',()=>{
  const {b,rider}=cavalryDuel('line',{troops:1005,mode:'plain'});
  rider.type='spear';
  stepPostBattle(b);
  assert.equal(hits(b,rider.id)[0].amount,101);
});

test('40 intent unlocks a first-step charge without spending intent or scaling skill damage by attack',()=>{
  for(const [formation,mode,opening] of [['point','full',40],['point','posts',20],['line','full',20]]) {
    const {b,rider,foe}=cavalryDuel(formation,{distance:2,mode});
    assert.equal(rider.intent,opening);
    while(b.timeMs<1000 && b.result===null) stepPostBattle(b);
    assert.equal(rider.x,3);
    assert.equal(rider.intent,opening);
    if(opening===40) {
      assert.deepEqual(hits(b,rider.id).map(e=>[e.kind,e.amount]),[['impact',600]]);
      assert.equal(foe.intent,30);
    } else {
      assert.equal(hits(b,rider.id).length,0);
      assert.equal(foe.intent,20);
      stepPostBattle(b);
      assert.equal(hits(b,rider.id)[0]?.kind,'hit');
      assert.equal(rider.intent,40);
    }
  }
  for(const intent of [39,40]) {
    const {b,rider}=cavalryDuel('line',{distance:2});
    rider.intent=intent;
    while(b.timeMs<1000 && b.result===null) stepPostBattle(b);
    assert.deepEqual(hits(b,rider.id).map(e=>e.amount),intent===40?[600]:[]);
    assert.equal(rider.intent,intent);
  }
});

test('an ordinary hit plus two incoming blows unlock the next sweep, which keeps its original damage',()=>{
  const roster=musterPosts({...sample,swap:true}).filter(u=>['0-0','1-0','1-1'].includes(u.id));
  const b=createPostBattle({roster,formation:'line'});
  const front=unit(b,'0-0');
  Object.assign(unit(b,'1-0'),{x:3,y:3});
  Object.assign(unit(b,'1-1'),{x:2,y:2});
  stepPostBattle(b);
  assert.equal(front.intent,50);
  assert.deepEqual(hits(b,front.id).map(e=>[e.kind,e.amount]),[['hit',242]]);
  while(b.timeMs<ATTACK_MS+SIMULATION_MS && b.result===null) stepPostBattle(b);
  assert.deepEqual(hits(b,front.id).slice(1).map(e=>[e.kind,e.amount]),[['sweep',320],['sweep',320]]);
  assert.equal(front.intent,70);
});

test('intent requires actual damage, excludes lethal incoming blows and is capped at 100',()=>{
  const {b,rider,foe}=cavalryDuel('line');
  rider.missNext=true;
  foe.attackAt=2*ATTACK_MS;
  stepPostBattle(b);
  assert.ok(b.events.some(e=>e.kind==='miss' && e.actor===rider.id));
  assert.equal(rider.intent,20);
  assert.equal(foe.intent,20);
  rider.intent=95;
  foe.hp=1;
  while(b.timeMs<ATTACK_MS+SIMULATION_MS && b.result===null) stepPostBattle(b);
  assert.equal(rider.intent,100);
  assert.equal(foe.hp,0);
  assert.equal(foe.intent,20);
});

test('post AI alone can change the first cavalry target without moving a single starting unit',()=>{
  for(const budget of ['even','heavy']) for(const rotated of [false,true]) {
    const roster=musterPosts({...sample,budget});
    const firstTarget=mode=>{
      const b=createPostBattle({roster,formation:'line',rotated,mode});
      while(b.result===null && !hits(b,'0-4').length) stepPostBattle(b);
      return hits(b,'0-4')[0]?.target;
    };
    assert.equal(firstTarget('plain'),'1-1');
    assert.equal(firstTarget('posts'),'1-0');
  }
});

test('a reserve must belong to the original legal force and counts against its troop budget',()=>{
  for(const rotated of [false,true]) {
    const roster=musterPosts({...sample,count:8});
    const start=reserveIds=>createPostBattle({roster,formation:'line',rotated,reserveIds});
    for(const ids of [['0-7','0-7'],['1-0'],['unknown'],roster.filter(u=>!u.side).map(u=>u.id)]) {
      assert.throws(()=>start(ids),RangeError);
    }
    const reserve=roster.find(u=>u.id==='0-7');
    reserve.troops++;
    assert.throws(()=>start(['0-7']),RangeError);
    reserve.troops=999;
    assert.throws(()=>start(['0-7']),RangeError);
  }
});

test('a reserve with no starting coordinates receives its attack from the actual entry hex',()=>{
  const roster=musterPosts({...sample,count:8});
  const reserve=roster.find(u=>u.id==='0-7');
  delete reserve.x;
  delete reserve.y;
  for(const rotated of [false,true]) {
    const b=createPostBattle({roster,formation:'line',rotated,reserveIds:[reserve.id]});
    assert.ok(!unit(b,reserve.id));
    assert.ok(!('x' in b.reserve[0]) && !('y' in b.reserve[0]));
    unit(b,'0-0').hp=0;
    reinforcePosts(b);
    const rider=unit(b,reserve.id);
    assert.deepEqual(sideCell(rider,b.player),{x:2,y:1});
    assert.deepEqual(effect(rider),riderCells.line);
    Object.assign(unit(b,'1-1'),sideCell({x:3,y:1},b.player));
    stepPostBattle(b);
    assert.deepEqual(hits(b,rider.id).map(e=>[e.kind,e.amount]),[['hit',275]]);
  }
});

test('a vacated starting cell grants a replacement the same effects exactly once, in every mode',()=>{
  const roster=musterPosts({...sample,count:8});
  Object.assign(roster.find(u=>u.id==='0-4'),{x:3,y:3});
  for(const mode of ['full','bonus','posts','plain']) {
    const b=createPostBattle({roster,formation:'point',reserveIds:['0-7'],mode});
    const starter=unit(b,'0-4');
    starter.hp=0;
    reinforcePosts(b);
    const entrant=unit(b,'0-7');
    assert.deepEqual(entrant.home,starter.home);
    assert.deepEqual(effect(entrant),effect(starter));
    assert.equal(entrant.credit,0);
    assert.equal(entrant.intent,20+starter.initialIntent);
    assert.deepEqual(b.events.filter(e=>e.kind==='entry').map(e=>[e.actor,e.x,e.y,e.post,e.attack,e.intent]),
      [['0-7',3,3,starter.post,starter.attack,starter.initialIntent]]);
  }
});

test('two simultaneous replacements skip an occupied entrance, inherit their actual cells and leave survivors untouched',()=>{
  const roster=musterPosts({...sample,budget:'heavy',count:8});
  const reserveIds=['0-7','0-5'];
  for(const formation of Object.keys(formations)) for(const rotated of [false,true]) {
    const b=createPostBattle({roster,formation,rotated,reserveIds,mode:'full'});
    const side=Number(rotated);
    assert.deepEqual(b.reserve.map(u=>u.id),reserveIds);
    assert.ok(reserveIds.every(id=>!unit(b,id)));
    reinforcePosts(b);
    assert.equal(b.reserve.length,2,'an empty entrance alone cannot add a seventh active unit');
    const entries=formations[formation].entries.map(([x,y])=>sideCell({x,y},side));
    // Move the surviving line away from deployment, leaving only an enemy in the first entrance.
    b.units.filter(u=>u.side===side).forEach((u,y)=>Object.assign(u,sideCell({x:5,y},side)));
    Object.assign(unit(b,'1-0'),entries[0]);
    unit(b,'0-0').hp=unit(b,'0-1').hp=0;
    b.timeMs=3450;
    Object.assign(unit(b,'0-4'),{hp:730,credit:12000,intent:80,attackAt:3800,ready:5100,target:'1-0'});
    const prior=structuredClone(b.units);
    reinforcePosts(b);
    assert.equal(b.timeMs,3450);
    assert.equal(b.reserve.length,0);
    assert.equal(b.units.length,roster.length);
    for(const u of prior) assert.deepEqual(unit(b,u.id),u);
    for(const [i,id] of reserveIds.entries()) {
      const u=unit(b,id), cell=entries[i+1];
      assert.deepEqual({x:u.x,y:u.y},cell);
      assert.deepEqual(u.home,cell);
      assert.deepEqual(effect(u),cellPost(formation,cell,side));
      assert.equal(u.credit,0);
      assert.equal(u.intent,20+u.initialIntent);
      assert.equal(u.hp,roster.find(v=>v.id===id).troops);
    }
    const after=structuredClone(b);
    reinforcePosts(b);
    assert.deepEqual(b,after);
  }
});

test('when all preferred entrances are occupied the fallback still has a role without a bonus',()=>{
  const roster=musterPosts({...sample,count:8});
  for(const rotated of [false,true]) {
    const b=createPostBattle({roster,formation:'line',rotated,reserveIds:['0-7']});
    for(const [i,[x,y]] of formations.line.entries.entries()) {
      Object.assign(unit(b,'1-'+i),sideCell({x,y},b.player));
    }
    unit(b,'0-0').hp=0;
    reinforcePosts(b);
    const entrant=unit(b,'0-7');
    assert.deepEqual(sideCell(entrant,b.player),{x:1,y:1});
    assert.deepEqual(effect(entrant),{post:1,attack:0,intent:0});
    assert.equal(entrant.intent,20);
    assert.equal(entrant.credit,0);
  }
});

test('a new escort uses the position of the living bow at entry, leaving its earlier home unchanged',()=>{
  const roster=musterPosts(sample);
  const b=createPostBattle({roster,formation:'ring',reserveIds:['0-3']});
  const bow=unit(b,'0-2');
  Object.assign(bow,{x:2,y:2});
  unit(b,'0-1').hp=0;
  reinforcePosts(b);
  const escort=unit(b,'0-3');
  assert.equal(escort.role,'guard');
  assert.equal(escort.partner,bow.id);
  assert.deepEqual(escort.escortOrigin,{x:2,y:2});
  assert.deepEqual(bow.home,{x:1,y:3});
});

test('the last starter can fall without losing the battle and the replacement cannot act on that tick',()=>{
  const roster=musterPosts(sample).filter(u=>u.side || u.id==='0-0' || u.id==='0-4');
  const b=createPostBattle({roster,formation:'point',reserveIds:['0-4'],mode:'full'});
  unit(b,'0-0').hp=1;
  Object.assign(unit(b,'1-0'),{x:4,y:2});
  stepPostBattle(b);
  assert.equal(unit(b,'0-0').hp,0);
  assert.equal(b.result,null);
  const rider=unit(b,'0-4');
  assert.equal(rider.hp,rider.troops);
  assert.equal(rider.credit,0);
  assert.equal(rider.intent,40);
  assert.deepEqual(effect(rider),riderCells.point);
  assert.equal(rider.target,null);
  assert.equal(hits(b,rider.id).length,0);
  assert.equal(b.reserve.length,0);
});

test('live battles conserve each detachment through reserve entry and rotate with the same outcomes',()=>{
  const roster=musterPosts({...sample,count:8,budget:'heavy'});
  const reserveIds=['0-6','0-7'];
  const play=rotated=>{
    const b=createPostBattle({roster,formation:'ring',rotated,reserveIds,mode:'full'});
    const remaining=new Map(roster.map(u=>[u.id,u.troops]));
    let logged=0;
    while(b.result===null) {
      stepPostBattle(b);
      for(;logged<b.events.length;logged++) {
        const {amount,target}=b.events[logged];
        if(amount>0) remaining.set(target,remaining.get(target)-amount);
      }
      const all=[...b.units,...b.reserve];
      assert.equal(all.length,roster.length);
      assert.equal(new Set(all.map(u=>u.id)).size,roster.length);
      for(const u of b.units) assert.equal(u.hp,remaining.get(u.id));
      for(const u of b.reserve) assert.equal(u.troops,remaining.get(u.id));
      const live=b.units.filter(u=>u.hp);
      assert.ok(live.filter(u=>u.side===Number(rotated)).length<=6);
      assert.equal(new Set(live.map(u=>[u.x,u.y].join())).size,live.length);
    }
    assert.ok(b.reserve.length<reserveIds.length);
    return {time:b.timeMs,remaining,entries:reserveIds.map(id=>unit(b,id)?.home).map(p=>p&&sideCell(p,Number(rotated)))};
  };
  assert.deepEqual(play(true),play(false));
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

// The observer has a full step, so other movements do not mask its choice.
function firstDecision(roster,mirrored=false) {
  const b=createTrialBattle(mirrored?rotate(roster).reverse():roster);
  preparePosts(b);
  const actor=unit(b,'actor');
  actor.credit=Number.MAX_SAFE_INTEGER;
  stepTrial(b,postPriorities);
  return b.events.find(e=>e.actor===actor.id && e.decision)?.decision;
}

test('a vanguard prefers its lane within one extra step, even after rotation',()=>{
  for(const type of ['spear','halberd','cavalry']) for(const mirrored of [false,true]) {
    const roster=[blue('actor',type,3,3,3),red('direct','spear',7,3),red('near','spear',6,4)];
    assert.deepEqual(firstDecision(roster,mirrored),{kind:'lane',target:'direct',ally:null});
    roster[1].x=8;
    assert.deepEqual(firstDecision(roster,mirrored),{kind:'near',target:'near',ally:null});
  }
});

test('centre backs a surrounded ally first but avoids a long detour away from a nearby duel',()=>{
  for(const mirrored of [false,true]) {
    const roster=[
      blue('actor','cavalry',3,3,2),blue('duel','spear',5,2,3),blue('isolated','spear',6,5,3),
      red('duelist','spear',5,3),red('a','halberd',6,4),red('b','halberd',7,5),
    ];
    assert.deepEqual(firstDecision(roster,mirrored),{kind:'relieve',target:'a',ally:'isolated'});
    for(const v of roster.filter(v=>['isolated','a','b'].includes(v.id))) v.x+=5;
    assert.deepEqual(firstDecision(roster,mirrored),{kind:'join',target:'duelist',ally:'duel'});
  }
});

test('a distant breakthrough does not pull the centre past its local vanguard',()=>{
  const b=createTrialBattle([blue('rider','cavalry',3,3,2),blue('local','spear',4,4,3),
    blue('other','halberd',9,0,3),red('foe','spear',10,3)]);
  runTo(b,1000);
  assert.equal(unit(b,'rider').x,3);
  unit(b,'local').hp=0;
  stepTrial(b,postPriorities);
  assert.equal(unit(b,'rider').x,4);
});

test('rear favours an actual breach over approach and can support rear allies without archers',()=>{
  for(const mirrored of [false,true]) {
    const roster=[
      blue('actor','cavalry',4,3,1),blue('ally','archer',4,5,1),
      red('closing','spear',5,3),red('breach','spear',4,4),
    ];
    assert.deepEqual(firstDecision(roster,mirrored),{kind:'guardBow',target:'breach',ally:'ally'});
    roster[1].type='spear';
    roster.push(blue('forward','halberd',7,3,3));
    assert.deepEqual(firstDecision(roster,mirrored),{kind:'guardRear',target:'breach',ally:'ally'});
  }
});

test('a blocked formation closes a gap without locking an unreachable target',()=>{
  const b=createTrialBattle([blue('actor','spear',5,2,3),red('corner','spear',0,0),
    blue('blockA','spear',1,0,3),blue('blockB','spear',0,1,3)]);
  const actor=unit(b,'actor');
  actor.credit=Number.MAX_SAFE_INTEGER;
  stepTrial(b,postPriorities);
  assert.equal(actor.target,null);
  const action=b.events.find(e=>e.actor==='actor');
  assert.equal(action.kind,'move');
  assert.ok(!action.decision);
  assert.ok(actor.x<5);
});

test('only the winner of a contested step records a movement decision',()=>{
  const b=createTrialBattle([blue('a','spear',3,3,3),red('b','spear',5,3,3)]);
  for(const u of b.units) u.credit=Number.MAX_SAFE_INTEGER;
  stepTrial(b,postPriorities);
  const actions=b.events.filter(e=>e.decision);
  assert.equal(actions.length,1);
  const [e]=actions;
  assert.deepEqual([e.kind,e.x,e.y,e.decision.kind],['move',4,3,'lane']);
  assert.notEqual(e.decision.target,e.actor);
});

test('a post choice made between attacks is reported once, only if the reason still holds',()=>{
  for(const outcome of ['held','ally lost','intercepted','target lost']) {
    const b=createTrialBattle([blue('actor','spear',4,3,2),blue('friend','spear',6,3,3),
      red('occupied','halberd',5,3),red('other','spear',4,4)]);
    const actor=unit(b,'actor');
    actor.attackAt=150;
    stepTrial(b,postPriorities);
    assert.equal(actor.target,'occupied');
    assert.equal(b.events.some(e=>e.actor==='actor' && e.decision),false);
    if(outcome==='ally lost') unit(b,'friend').hp=0;
    if(outcome==='intercepted') actor.intercepted='other';
    if(outcome==='target lost') unit(b,'occupied').hp=0;
    runTo(b,150+ATTACK_MS);
    const actions=hits(b,'actor');
    assert.equal(actions[0].target,['held','ally lost'].includes(outcome)?'occupied':'other');
    assert.equal(actions[0].timeMs,150);
    if(outcome==='held') {
      assert.deepEqual(actions[0].decision,{kind:'join',ally:'friend',target:'occupied'});
      assert.equal(actions.length,2);
    } else assert.equal(actions[0].decision,undefined);
    assert.ok(actions.slice(1).every(e=>!e.decision));
  }
});
