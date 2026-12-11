import assert from 'node:assert/strict';
import {realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {hexDistance, sideCell} from '../hex-grid.mjs';
import {assignTrialTroops, createTrialBattle, deployTrialUnit, stepTrial, TRIAL_ARMIES, TRIAL_FIELDS, TRIAL_OPPONENTS, TROOPS, trialDeployment} from '../formation-trial.mjs';

const plans = [
  ['护弓绕翼',true,true], ['前枪绕翼',false,true],
  ['护弓中骑',true,false], ['前枪中骑',false,false],
  ['后置步弓',true,true],
];
const crossingPlans = [['北路集中',true,true],['南北分进',true,true]];

function rosterFor(opponent,plan,guard,wing,shallow,layout,uneven,army,field) {
  const roster = trialDeployment(opponent,army);
  if (uneven) for (const side of [0,1]) {
    for (const [slot,count] of [[1,80],[0,120],[3,80],[2,120]]) assert.ok(assignTrialTroops(roster,side+'-'+slot,count));
  }
  if (plan === '后置步弓') {
    const posts = [['0-2',0,2],['0-3',0,1],['0-0',1,2]];
    if (army === 'bows') posts.push(['0-1',0,4]);
    else if (army !== 'riders') posts.push(['0-1',1,3]);
    for (const [id,x,y] of posts) assert.ok(deployTrialUnit(roster,id,x,y,field));
  }
  if (crossingPlans.some(([name]) => plan === name)) {
    const split = plan === '南北分进';
    const secondPost = {riders:[3,split ? 0 : 1],bows:[1,split ? 5 : 3]}[army] || [3,split ? 5 : 3];
    const posts = [[3,2],secondPost,[2,2],[1,2],[shallow ? 2 : 3,split ? 6 : 0]];
    for (const [i,[x,y]] of posts.entries()) assert.ok(deployTrialUnit(roster,'0-'+i,x,y,field));
  } else {
    if (!guard) assert.ok(deployTrialUnit(roster,'0-3',3,2,field));
    assert.ok(deployTrialUnit(roster,'0-4',shallow ? 2 : 3,wing ? 6 : 5,field));
  }
  for (const u of roster.filter(v => v.side === 1)) {
    const p = sideCell(u,1);
    if (layout === 'deeper') p.x--;
    if (layout === 'spread' && u.type === 'archer') p.y += p.y < 4 ? -1 : 1;
    if (layout === 'close-support' && u.type === 'archer') p.x++;
    if (layout === 'stagger' && u.type === 'halberd' && p.y === 3) p.x--;
    assert.ok(p.x >= 0 && p.x < 4 && p.y >= 0 && p.y < 8);
    Object.assign(u,sideCell(p,1));
  }
  assert.equal(new Set(roster.map(u => u.x+','+u.y)).size,roster.length);
  return roster;
}

function fight(roster,swap,field) {
  const units = roster.map(v => ({...v,side:v.side^swap,...sideCell(v,swap)}));
  const b = createTrialBattle(units,field,Boolean(swap));
  const own = b.units.filter(v => v.side === swap), foe = b.units.filter(v => v.side !== swap);
  const front = own.filter(v => v.role === 'front' && v.type !== 'cavalry');
  const bows = own.filter(v => v.type === 'archer'), horses = own.filter(v => v.type === 'cavalry');
  const bowIds = new Set(bows.map(v => v.id)), horseIds = new Set(horses.map(v => v.id));
  // The original two posted line slots also support direct comparison with the earlier audit.
  const anchors = front.filter(v => v.id === '0-0' || v.id === '0-1');
  const redBows = new Set(units.filter(v => v.side !== swap && v.type === 'archer').map(v => v.id));
  const redRiders = new Set(units.filter(v => v.side !== swap && v.type === 'cavalry').map(v => v.id));
  let lineMs, lineFormed = false, shotMs, firstLossMs;
  while (b.result === null) {
    const start = b.events.length;
    stepTrial(b);
    const events = b.events.slice(start);
    if (!lineMs && events.some(e => e.amount && anchors.some(v => v.id === e.actor || v.id === e.target))) {
      lineMs = b.timeMs;
      lineFormed = anchors.every(v => v.hp > 0 && bows.every(bow => bow.hp > 0 && sideCell(bow,swap).x < sideCell(v,swap).x)) &&
        (anchors.length === 1 || hexDistance(anchors[0],anchors[1]) === 1);
    }
    if (!shotMs && events.some(e => bowIds.has(e.actor) && e.amount)) shotMs = b.timeMs;
    if (!firstLossMs && events.some(e => e.kind === 'rout')) firstLossMs = b.timeMs;
  }
  const hp = team => team.reduce((total,v) => total+v.hp,0);
  return {
    won:b.result === swap, draw:b.result === 'draw', margin:hp(own)-hp(foe),
    ownStart:own.reduce((n,u) => n+u.troops,0), enemyStart:foe.reduce((n,u) => n+u.troops,0),
    durationMs:b.timeMs, firstLossMs, lineMs, lineFormed, shotMs,
    bowHits:b.events.filter(e => bowIds.has(e.target) && e.amount && redRiders.has(e.actor)).length,
    wingDamage:b.events.filter(e => horseIds.has(e.actor) && redBows.has(e.target)).reduce((n,e) => n+(e.amount || 0),0),
  };
}

export function measureTrial(layouts = ['original'],checkMirror = true,uneven = false,
    {fields=['open'],armies=['line'],opponents=Object.keys(TRIAL_OPPONENTS),crossings=false} = {}) {
  const rows = [];
  for (const field of fields) for (const army of armies) for (const opponent of opponents) for (const [plan,guard,wing] of crossings ? crossingPlans : plans) {
    for (const layout of layouts) for (const shallow of [false,true]) {
      const roster = rosterFor(opponent,plan,guard,wing,shallow,layout,uneven,army,field);
      const result = fight(roster,0,field);
      if (checkMirror) assert.deepEqual(fight(roster,1,field),result,`${field} ${army} ${opponent} ${plan} ${layout} side symmetry`);
      rows.push({field,army,opponent,plan,layout,shallow,allocation:roster.map(v => v.troops),...result});
    }
  }
  return rows;
}

export function summarizeTrial(rows) {
  const summary = [];
  for (const opponent of new Set(rows.map(r => r.opponent))) for (const plan of new Set(rows.map(r => r.plan))) {
    const group = rows.filter(r => r.opponent === opponent && r.plan === plan);
    const mean = field => Math.round(group.reduce((n,r) => n+r[field],0)/group.length*10)/10;
    summary.push({opponent,plan,wins:group.filter(r => r.won).length,total:group.length,
      margin:mean('margin'), bowHits:mean('bowHits'), wingDamage:mean('wingDamage'),
      formed:group.filter(r => r.lineFormed).length, durationMs:mean('durationMs')});
  }
  return summary;
}

// Pair only identical terrain, rosters, allocation, plan and opposing layout.
export function summarizeFields(rows) {
  return [...new Set(rows.map(r => r.field))].flatMap(field =>
    [...new Set(rows.map(r => r.army))].map(army => {
      const group = rows.filter(r => r.field === field && r.army === army);
      const pairs = new Map();
      for (const r of group) {
        const key = [r.opponent,r.plan,r.layout,...r.allocation].join('|');
        if (!pairs.has(key)) pairs.set(key,new Map());
        pairs.get(key).set(r.shallow,r.draw ? 'draw' : r.won);
      }
      const flipped = [...pairs.values()].filter(p => {
        assert.equal(p.size,2);
        return p.get(true) !== p.get(false);
      }).length;
      const count = predicate => group.filter(predicate).length;
      return {field,army,battles:group.length,pairs:pairs.size,flipped,
        lineFormed:count(r => r.lineFormed),
        winsVsSix:count(r => r.opponent === 'column' && r.won),playedVsSix:count(r => r.opponent === 'column'),
        draws:count(r => r.draw)};
    }));
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  if (process.argv.includes('--field-reference') || process.argv.includes('--previous')) TROOPS.archer.speed = 50;
  if (process.argv.includes('--previous')) Object.assign(TROOPS.cavalry,{attack:18,skillDamage:19});
  if (process.argv.includes('--baseline')) {
    // Reference values only in this standalone process. The browser always reads TROOPS from the game.
    Object.assign(TROOPS.halberd,{speed:50,attack:11,skillDamage:13});
    Object.assign(TROOPS.spear,{speed:50,attack:10,skillDamage:14});
    Object.assign(TROOPS.cavalry,{speed:65,attack:13,skillDamage:19});
    Object.assign(TROOPS.archer,{speed:50,attack:10,skillDamage:12});
  }
  let layouts = ['original'];
  if (process.argv.includes('--variation')) layouts = ['deeper','spread'];
  if (process.argv.includes('--holdout')) layouts = ['close-support','stagger'];
  const matrix = process.argv.includes('--matrix');
  const cases = matrix ? {fields:Object.keys(TRIAL_FIELDS),armies:Object.keys(TRIAL_ARMIES)} : {};
  cases.crossings = process.argv.includes('--crossings');
  const rows = measureTrial(layouts,true,process.argv.includes('--uneven'),cases);
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows,null,2));
  else console.table(matrix ? summarizeFields(rows) : summarizeTrial(rows));
}
