import {HEX_GRID, compareSideCells, fromAxial, hexBeyond, hexDistance, hexNeighbors, insideHexGrid, sideCell, toAxial} from './hex-grid.mjs';
import {BATTLE_MAPS} from './data/design/battle-maps.mjs';
import {groundMoveFactor,traversableGround} from './data/design/battle-terrain.mjs';

// Preserve the trial's original movement distances over 650 ms of game time.
// Credit is integral, including fractional terrain speed and partial travel.
export const SIMULATION_MS = 50;
export const ATTACK_MS = 650;
export const VOLLEY_MS = 650;
export const SKILL_MS = 2600;
const STEP_COST = 10000 * 650;
export const TRIAL_MARCH_BASE = 100;
export const TRIAL_MARCH_DELAY = 0.75;
export const trialMarchFactor = troops =>
  1 + Math.max(0,troops-TRIAL_MARCH_BASE)*TRIAL_MARCH_DELAY/TRIAL_MARCH_BASE;
// Keep terrain credit integral. A larger formation needs more credit for a
// whole step, including the middle hex of a charge. Losses don't resize it.
const stepCost = u => Math.round(STEP_COST*trialMarchFactor(u.troops/(u.troopScale ?? 1)));
// Splitting a standard company distributes its striking strength between
// the new units. A deeper formation adds endurance without extra front rank.
export const trialAttackFactor = (troops,scale=1) => Math.min(1,troops/(TRIAL_MARCH_BASE*scale));
export const TROOPS = {
  halberd: {label:'戟', skill:'横扫', speed:50, range:1, attack:11, skillDamage:16},
  spear: {label:'枪', skill:'拒马', speed:50, range:1, attack:10, skillDamage:28},
  cavalry: {label:'骑', skill:'突击', speed:65, range:1, attack:25, skillDamage:30},
  archer: {label:'弓', skill:'齐射', speed:55, range:3, attack:9, skillDamage:8},
};
const LIMIT_MS = 78000;
export const DEPLOY_DEPTH = 4;
const alive = u => u.hp > 0;
const key = p => p.y * HEX_GRID.cols + p.x;
const cell = ({x,y}) => ({x,y});
const adjacent = (a,b) => hexDistance(a,b) === 1;
const depth = (u, side) => sideCell(u,side).x;
const friends = (b,u) => b.units.filter(v => alive(v) && v.side === u.side && v.id !== u.id);
const enemies = (b,u) => b.units.filter(v => alive(v) && v.side !== u.side);
const living = (b,id) => b.units.find(v => v.id === id && alive(v));
const nearest = (u,a,b) => hexDistance(u,a)-hexDistance(u,b) || compareSideCells(a,b,u.side);

const playerPosts = [
  ['halberd',3,3], ['halberd',3,4], ['archer',1,2], ['spear',1,1], ['cavalry',3,6],
];
export const TRIAL_ARMIES = {
  line:{label:'双戟混编',posts:playerPosts},
  spears:{label:'双枪混编',posts:[playerPosts[0],['spear',3,4],...playerPosts.slice(2)]},
  riders:{label:'双骑混编',posts:[playerPosts[0],['cavalry',3,0],...playerPosts.slice(2)]},
  bows:{label:'双弓混编',posts:[playerPosts[0],['archer',1,4],...playerPosts.slice(2)]},
};
export const TRIAL_FIELDS = {
  open:{label:'开阔平原',hint:'两翼均可通行。'},
  'forest-belt':{label:'两翼林带',hint:'林地中骑兵按平地移速的 65% 行进，步弓按 90% 行进。'},
  'hill-pass':{label:'中央山口',hint:'山壁封住两翼，中间两路可通行。高地移速为平地的 85%。'},
  'marsh-flats':{label:'中央湿地',hint:'中央湿地移速为平地的 60%，两翼是干地。'},
  'river-twin-bridges':{label:'南北双桥',hint:'陆军过河须走桥。桥上骑兵移速为平地的 80%，岸边湿地也会减速。'},
};

export function trialGround(field,x,y,rotated = false) {
  if (field === 'open') return 'land';
  const tiles = BATTLE_MAPS[field].tiles;
  return rotated ? tiles[HEX_GRID.rows-1-y][HEX_GRID.cols-1-x] : tiles[y][x];
}
export function canEnterTrialCell(field,x,y,rotated = false) {
  return insideHexGrid(x,y) && traversableGround(trialGround(field,x,y,rotated));
}
const INITIAL_DETACHMENT = 100;

// Every formation is declared in its army's own frame, before the player deploys.
export const TRIAL_OPPONENTS = {
  tutorial: {label:'混编五队', posts:[['halberd',3,3],['halberd',3,4],['archer',1,2],['spear',3,5],['cavalry',3,6]]},
  riders: {label:'双骑五队', posts:[['halberd',3,3],['spear',3,4],['archer',1,4],['cavalry',3,6],['cavalry',2,7]]},
  bows: {label:'三弓五队', posts:[['halberd',3,3],['halberd',3,4],['archer',1,1],['archer',1,3],['archer',2,5]]},
  column: {label:'混编六队', posts:[['halberd',3,3],['halberd',3,4],['archer',1,2],['archer',1,5],['spear',3,5],['cavalry',3,6]]},
  pikes: {label:'四枪戟一弓', posts:[['halberd',3,3],['spear',3,4],['archer',1,4],['spear',3,1],['halberd',3,6]]},
};

// Positions in the red army's frame, indexed by its permanent roster slots.
// A layout never changes a detachment, its strength, or its decision rules.
export const TRIAL_LAYOUTS = {
  tutorial:{
    standard:{label:'骑兵绕翼'},
    cover:{label:'骑兵内收',positions:{4:[3,2]},question:'敌骑靠近中路，哪一队会先和它接战？'},
    guard:{label:'留枪护弓',positions:{3:[1,1]},question:'敌枪留在弓旁，哪一路少了一队前锋？'},
  },
  riders:{
    standard:{label:'双骑同翼'},
    split:{label:'分走两翼',positions:{4:[3,1]},question:'敌骑分走两翼，哪一翼更需要守兵？'},
    centre:{label:'双骑居中',positions:{3:[3,2],4:[3,5]},question:'敌骑放弃两翼，中军能撑到援手赶来吗？'},
  },
  bows:{
    standard:{label:'双戟并列'},
    depth:{label:'双戟分层',positions:{0:[1,4]},question:'前后两层戟兵，骑兵从哪里能更快碰到弓兵？'},
    close:{label:'弓兵靠拢',positions:{2:[2,2],3:[2,3],4:[2,4]},question:'敌弓聚在一处，怎样减少齐射波及的队伍？'},
  },
  column:{
    standard:{label:'三队前锋'},
    guard:{label:'留枪护弓',positions:{4:[1,1]},question:'对方多一队，能否抢在守枪参战前突破？'},
    mass:{label:'单翼重兵',positions:{0:[3,2],1:[3,1],2:[2,1],3:[2,2],4:[3,3],5:[3,0]},question:'六队压向一翼，另一翼还来得及回援吗？'},
  },
  pikes:{
    standard:{label:'两翼展开'},
    depth:{label:'前后两列',positions:{3:[2,3],4:[2,4]},question:'敌中军还有第二排，先打哪一处？'},
    guard:{label:'双枪护弓',positions:{1:[1,3],3:[1,5],4:[3,4]},question:'两队枪兵守在弓旁，前方两队戟兵能撑多久？'},
  },
};

export const TRIAL_STRENGTHS = {
  even:{label:'均分',perUnit:INITIAL_DETACHMENT},
  focused:{label:'集中',perUnit:INITIAL_DETACHMENT},
  reinforced:{label:'增兵',perUnit:120},
};
const mainForces = {tutorial:[0,4],riders:[3,4],bows:[0,1],column:[0,5],pikes:[0,4]};

export function trialDeployment(opponent = 'tutorial',army = 'line',layout = 'standard',strength = 'even') {
  const layouts = TRIAL_LAYOUTS[opponent];
  if (!layouts || !Object.hasOwn(layouts,layout)) throw new RangeError('未知的赤军布阵');
  if (!Object.hasOwn(TRIAL_STRENGTHS,strength)) throw new RangeError('未知的赤军配兵');
  const {positions} = layouts[layout];
  const roster = [TRIAL_ARMIES[army].posts,TRIAL_OPPONENTS[opponent].posts].flatMap((posts,side) =>
    posts.map(([type,x,y],slot) => {
      const [col,lane] = (side && positions?.[slot]) || [x,y];
      const allotment = side ? TRIAL_STRENGTHS[strength].perUnit : INITIAL_DETACHMENT;
      return {id:side+'-'+slot, side, type, troops:allotment, allotment, ...sideCell({x:col,y:lane},side)};
    }));
  if (strength === 'focused') {
    const core = mainForces[opponent];
    const red = roster.filter(u=>u.side);
    const extra = 30*(red.length-core.length)/core.length;
    red.forEach((u,i)=>{ u.troops += core.includes(i) ? extra : -30; });
  }
  return roster;
}

// The trial supplies one equal allotment for each opening slot. This budget
// belongs to the scenario; changing a unit's type or position cannot change it.
export function unassignedTrialTroops(roster,side) {
  return roster.reduce((left,u) => u.side === side ? left+(u.allotment ?? INITIAL_DETACHMENT)-u.troops : left,0);
}

export function assignTrialTroops(roster,id,count) {
  const unit = roster.find(v => v.id === id);
  if (!unit || !Number.isSafeInteger(count) || count < 1) return false;
  const available = unit.troops+unassignedTrialTroops(roster,unit.side);
  if (!Number.isSafeInteger(available) || count > available) return false;
  unit.troops = count;
  return true;
}

export function deployTrialUnit(roster,id,x,y,field = 'open') {
  const unit = roster.find(v => v.id === id);
  if (!unit || unit.side !== 0 || x >= DEPLOY_DEPTH || !canEnterTrialCell(field,x,y)) return false;
  if (roster.some(v => v !== unit && v.x === x && v.y === y)) return false;
  Object.assign(unit,{x,y});
  return true;
}

export const isGuardPost = (p,bow,side) => adjacent(p,bow) && depth(p,side) <= depth(bow,side);
export const trialWingPost = p => p.y<=1 || p.y>=HEX_GRID.rows-2;

// A screen is local and follows actual contact, not the opening lineup.
// Only one unit is needed for the display, but any surviving screen suffices.
export function trialScreen(b,bow) {
  if (bow.type!=='archer' || !alive(bow)) return;
  return friends(b,bow).filter(u=>u.type!=='archer' && depth(u,bow.side)>depth(bow,bow.side) &&
    hexDistance(u,bow)<=2).sort((a,c)=>nearest(bow,a,c))[0];
}

export function trialAttackRange(b,u) {
  if (u.type!=='archer') return TROOPS[u.type].range;
  if (enemies(b,u).some(v=>adjacent(u,v))) return 1;
  return trialScreen(b,u)?TROOPS.archer.range:2;
}

// The small action fixtures use one soldier per point. The playable muster
// converts each point to real troops without changing movement or attack clocks.
export function createTrialBattle(roster = trialDeployment(), field = 'open', rotated = false, troopScale = 1) {
  if (!Object.hasOwn(TRIAL_FIELDS,field)) throw new RangeError('未知的试玩地形');
  if (!Number.isSafeInteger(troopScale) || troopScale<1) throw new RangeError('兵力单位无效');
  const units = roster.map(v => {
    if (!canEnterTrialCell(field,v.x,v.y,rotated)) throw new RangeError('部队所在格无法通行');
    const troops = v.troops === undefined ? INITIAL_DETACHMENT : v.troops;
    if (!Number.isSafeInteger(troops) || troops < 1) throw new RangeError('每支出战部队至少需要一名士兵');
    return {...v, troops, troopScale, hp:troops, credit:0, ready:0, attackAt:0, target:null,
      home:cell(v), role:'front', partner:null, intercepted:null, missNext:false, volley:null};
  });
  const b = {units, field, rotated, timeMs:0, remainderMs:0, events:[], result:null};
  for (const u of units) {
    if (u.type === 'archer') u.role = 'archer';
    if (u.type === 'cavalry' && trialWingPost(u)) u.role = 'wing';
    if (u.type === 'spear') {
      const bow = friends(b,u).filter(v => v.type === 'archer' && isGuardPost(u,v,u.side))
        .sort((a,b) => nearest(u,a,b))[0];
      if (bow) { u.role = 'guard'; u.partner = bow.id; }
    }
  }
  return b;
}

function record(b,kind,u,details = {}) {
  b.events.push({timeMs:b.timeMs,kind,actor:u.id,...details});
}

// Neighbour ordering only depends on side and the mover's current lane.
const neighborOrders = [0,1].map(side => Array.from({length:HEX_GRID.rows},(_,lane) =>
  Array.from({length:HEX_GRID.rows*HEX_GRID.cols},(_,i) => {
    const origin = {x:i%HEX_GRID.cols,y:Math.floor(i/HEX_GRID.cols)};
    return hexNeighbors(origin).filter(([x,y]) => insideHexGrid(x,y)).map(([x,y]) => ({x,y}))
      .sort((a,c) => Math.abs(a.y-lane)-Math.abs(c.y-lane) || depth(c,side)-depth(a,side) || compareSideCells(a,c,side));
  })));

// One flood fill per decision. A route ends on a free firing/contact cell.
function routes(b,u) {
  const seen = new Uint8Array(HEX_GRID.cols*HEX_GRID.rows);
  for (const v of b.units) if (alive(v)) seen[key(v)] = 1;
  const origin = {...cell(u), steps:0, first:null};
  const queue = [origin], neighbors = neighborOrders[u.side][u.y];
  for (let i=0; i<queue.length; i++) {
    const at = queue[i];
    for (const p of neighbors[key(at)]) {
      const id = key(p);
      if (seen[id]) continue;
      seen[id] = 1;
      if (!traversableGround(trialGround(b.field,p.x,p.y,b.rotated))) continue;
      const path = {...p,steps:at.steps+1,first:at.first || p};
      queue.push(path);
    }
  }
  return queue;
}

function move(u,to) {
  if (to && u.credit >= stepCost(u)) return {kind:'move',to};
}

function skillReady(b,u) {
  return b.timeMs >= u.ready && (!b.postStats || u.intent >= b.postStats.threshold);
}

function actAgainst(b,u,v,near) {
  u.target = v.id;
  if (b.timeMs < u.attackAt) return;
  if (skillReady(b,u)) {
    if (u.type === 'spear' && u.intercepted === v.id) return {kind:'brace',target:v};
    if (u.type === 'halberd' && near.length >= 2) return {kind:'sweep',targets:near};
    if (u.type === 'archer' && trialAttackRange(b,u)===TROOPS.archer.range &&
        enemies(b,u).some(e => adjacent(v,e))) return {kind:'aim',at:cell(v),target:v};
  }
  return {kind:u.missNext ? 'miss' : 'hit',target:v};
}

function charge(b,u,v) {
  if (u.type !== 'cavalry' || !skillReady(b,u) || b.timeMs < u.attackAt || u.credit < stepCost(u) || hexDistance(u,v) !== 2) return;
  const middle = hexNeighbors(u).map(([x,y]) => ({x,y})).find(p => sameCell(hexBeyond(u,p),v));
  if (!middle || !canEnterTrialCell(b.field,middle.x,middle.y,b.rotated) ||
      b.units.some(e => alive(e) && sameCell(e,middle))) return;
  return {kind:'charge',to:middle,target:v};
}

function sameCell(a,b) { return a.x === b.x && a.y === b.y; }

function attackOptions(foes,paths,range) {
  return foes.map(v => {
    const route = paths.find(p => hexDistance(p,v) <= range);
    return {v,route};
  }).filter(c => c.route);
}
function attackRoute(u,foes,paths,laneFirst,range=TROOPS[u.type].range) {
  const candidates = attackOptions(foes,paths,range);
  candidates.sort((a,c) => (laneFirst ? Math.abs(a.v.y-u.home.y)-Math.abs(c.v.y-u.home.y) : 0) ||
    a.route.steps-c.route.steps || nearest(u,a.v,c.v));
  return candidates[0];
}

function pursue(b,u,best,near) {
  if (!best) return;
  if (!best.route.steps) return actAgainst(b,u,best.v,near);
  const rush = charge(b,u,best.v);
  if (rush) return rush;
  if (b.units.filter(alive).length === 2 && hexDistance(u,best.v)>trialAttackRange(b,best.v) &&
      compareSideCells(u,best.v,Number(b.rotated)) > 0) {
    // When both survivors are out of range, use the same approach from both
    // ends. Two unscreened bows on opposite bridges can otherwise swap banks
    // forever, just like two melee pursuers.
    const approach = routes(b,best.v).find(p => adjacent(p,u));
    if (approach) return move(u,approach);
  }
  return move(u,best.route.first);
}

function escort(b,u,bow,paths) {
  const now = toAxial(bow), start = toAxial(u.escortOrigin ?? bow.home), post = toAxial(u.home);
  const desired = fromAxial({q:now.q+post.q-start.q,r:now.r+post.r-start.r});
  const best = paths.filter(p => adjacent(p,bow)).sort((a,c) => hexDistance(a,desired)-hexDistance(c,desired) ||
    a.steps-c.steps)[0] || paths.sort((a,c) => hexDistance(a,bow)-hexDistance(c,bow) || a.steps-c.steps)[0];
  return move(u,best?.first);
}

function advanceWing(b,u,foes,paths,near) {
  if (!u.breached && !u.wingClosed) {
    const next = {x:u.x+(u.side ? -1 : 1),y:u.y};
    const blocker = b.units.find(v => alive(v) && sameCell(v,next));
    const passable = canEnterTrialCell(b.field,next.x,next.y,b.rotated);
    if (!blocker && passable) {
      const ahead = foes.find(v => v.y === u.y && depth(v,u.side) === depth(u,u.side)+2);
      return (ahead && charge(b,u,ahead)) || move(u,next);
    }
    // An ally holds this file. Look for a forward step in the same outer two lanes.
    const detour = paths.find(p => p.steps === 1 && depth(p,u.side) >= depth(next,u.side) &&
      (u.home.y <= 1 ? p.y <= 1 : p.y >= HEX_GRID.rows-2));
    if (detour) return move(u,detour);
    if (!passable) u.wingClosed = true;
  }
  if (u.wingClosed && !u.breached) return pursue(b,u,attackRoute(u,foes,paths,false),near);
  const bow = attackRoute(u,foes.filter(v => v.type === 'archer'),paths,false);
  if (bow && bow.route.steps > hexDistance(u,bow.v)-1) {
    const blocker = near.find(v => hexDistance(v,bow.v) < hexDistance(u,bow.v));
    if (blocker) return actAgainst(b,u,blocker,near);
  }
  return pursue(b,u,bow || attackRoute(u,foes,paths,false),near);
}

function movementGain(b,u) {
  const ground = trialGround(b.field,u.x,u.y,b.rotated);
  return TROOPS[u.type].speed * Math.round(100*groundMoveFactor(ground,u.type));
}

export const trialMoveSpeed = (b,u) => movementGain(b,u)*1000/stepCost(u);

function chooseAction(b,u,priorities) {
  const foes = enemies(b,u);
  if (!foes.length) return;
  const range = trialAttackRange(b,u);
  if (u.volley) {
    if (range<TROOPS.archer.range) return {kind:'interrupt',reason:range===1?'contact':'screen'};
    if (b.timeMs >= u.volley.releaseAt) return {kind:'release',at:cell(u.volley)};
    return;
  }
  if (u.role === 'guard' && !living(b,u.partner)) u.role = 'front';
  const near = foes.filter(v => hexDistance(u,v) <= range).sort((a,c) => nearest(u,a,c));
  const forced = near.find(v => v.id === u.intercepted);
  if (!forced) u.intercepted = null;
  const held = near.find(v => v.id === u.target);
  const pending=u.pendingDecision;
  if (pending && (forced || pending.target!==held?.id)) u.pendingDecision=null;
  if (forced || held) {
    const action=actAgainst(b,u,forced || held,near);
    // A target can be acquired between swings. At the first actual attack
    // check that its original reason still applies, without retargeting.
    if (action && u.pendingDecision) {
      const current=priorities?.(b,u,foes)?.select([{v:held,route:{steps:0}}])?.decision;
      if (current?.kind===pending.kind && current.ally===pending.ally) action.decision=pending;
      u.pendingDecision=null;
    }
    return action;
  }
  u.target = null;
  if (u.role === 'wing' && !u.breached) {
    const front = foes.filter(v => v.role === 'front');
    if (!front.length || front.some(v => depth(u,u.side) > depth(v,u.side))) u.breached = true;
  }
  const freeWing = u.role === 'wing' && !u.breached && !u.wingClosed;
  const blockingWing = freeWing && near.find(v => v.y === u.y && depth(v,u.side) > depth(u,u.side));
  if (blockingWing) return actAgainst(b,u,blockingWing,near);
  // A formation experiment can rank free choices only. It cannot break an
  // existing engagement, interrupt a volley or override physical interception.
  const readyToMove = u.credit >= stepCost(u);
  const order = priorities && (near.length || readyToMove) && u.role !== 'wing' && u.role !== 'guard'
    ? priorities(b,u,foes) : null;
  if (near.length && u.role !== 'wing') {
    if (u.type === 'halberd') near.sort((a,c) => Math.abs(a.y-u.home.y)-Math.abs(c.y-u.home.y) || nearest(u,a,c));
    const choice=order?.select(near.map(v=>({v,route:{steps:0}})));
    const action=actAgainst(b,u,choice?.v ?? near[0],near);
    if(choice?.decision) {
      if(action) action.decision=choice.decision;
      else u.pendingDecision=choice.decision;
    }
    return action;
  }
  if (!readyToMove && !(u.role === 'wing' && near.length)) return;
  const paths = routes(b,u);
  if (u.role === 'guard') return escort(b,u,living(b,u.partner),paths);
  if (u.role === 'wing') return advanceWing(b,u,foes,paths,near);
  if (u.type === 'archer') {
    const cover = friends(b,u).filter(v => v.role === 'front' && depth(v,u.side) > depth(u,u.side))
      .sort((a,c) => Math.abs(a.y-u.home.y)-Math.abs(c.y-u.home.y) || nearest(u,a,c))[0];
    if (cover) {
      const post = paths.find(p => adjacent(p,cover) && depth(p,u.side) < depth(cover,u.side));
      if (post?.first || (post && !cover.target)) return move(u,post.first);
    }
  }
  if(!order) return pursue(b,u,attackRoute(u,foes,paths,u.type === 'halberd',range),near);
  const choice=order.select(attackOptions(foes,paths,range));
  // A crowded crossing may have no free attack hex. Close one legal step
  // without locking an unreachable target, then reassess the actual board.
  if(!choice) {
    const rally=order.rally?.length?order.rally:foes;
    const distance=p=>Math.min(...rally.map(v=>hexDistance(p,v)));
    const here=distance(u);
    const next=paths.find(p=>p.steps===1 && (order.limit==null || depth(p,u.side)<=order.limit) && distance(p)<here);
    return move(u,next);
  }
  const action=pursue(b,u,choice,near);
  if (!choice.decision && action?.to && order.limit != null && depth(action.to,u.side) > order.limit) return;
  if (action && choice.decision) action.decision=choice.decision;
  return action;
}

function resolveMoves(b,plans) {
  const claims = new Map(), moved = new Set();
  for (const plan of plans) {
    if (!plan.action?.to) continue;
    const destination = key(plan.action.to);
    if (!claims.has(destination)) claims.set(destination,[]);
    claims.get(destination).push(plan);
  }
  for (const group of claims.values()) {
    // A straight approach keeps its lane at equal credit. Resolve any exact
    // tie geometrically in the hex's frame, independent of faction and roster.
    const to = group[0].action.to;
    const frame = to.x < HEX_GRID.cols/2 ? 0 : 1;
    group.sort((a,c) => c.unit.credit/stepCost(c.unit)-a.unit.credit/stepCost(a.unit) || Math.abs(a.unit.y-to.y)-Math.abs(c.unit.y-to.y) ||
      compareSideCells(a.unit,c.unit,frame));
    const {unit,action} = group[0];
    if (action.kind === 'charge') {
      record(b,'charge',unit,{target:action.target.id});
      unit.ready = b.timeMs+SKILL_MS;
      unit.attackAt = b.timeMs+ATTACK_MS;
      unit.target = action.target.id;
    }
    Object.assign(unit,cell(action.to));
    unit.credit -= stepCost(unit);
    const movedTo=cell(unit);
    if(action.kind==='move' && action.decision) movedTo.decision=action.decision;
    record(b,'move',unit,movedTo);
    moved.add(unit);
  }
  return moved;
}

function interceptArrivals(b,moved) {
  const horses = [...moved].filter(u => u.type === 'cavalry');
  for (const side of [0,1]) {
    const pairs = [];
    for (const guard of b.units) {
      if (guard.side === side || !alive(guard) || guard.role !== 'guard') continue;
      const bow = living(b,guard.partner);
      if (!bow || enemies(b,guard).some(v => adjacent(guard,v) && !horses.includes(v))) continue;
      for (const horse of horses) if (horse.side === side && adjacent(horse,guard)) {
        pairs.push({guard,horse,distance:hexDistance(horse,bow)});
      }
    }
    pairs.sort((a,c) => a.distance-c.distance || compareSideCells(a.horse,c.horse,side) ||
      compareSideCells(a.guard,c.guard,1-side));
    for (const {guard,horse} of pairs) {
      if (guard.intercepted !== null || horse.intercepted !== null) continue;
      horse.intercepted = horse.target = guard.id;
      guard.intercepted = guard.target = horse.id;
      record(b,'intercept',guard,{target:horse.id});
    }
  }
}

// Check the same post-move, pre-loss contacts for every blow. The defender
// has only one current opponent; a second unit on the same face cannot flank.
function pinningAlly(b,unit,target) {
  if (unit.type === 'archer' || target.type === 'archer' || target.target === unit.id || !adjacent(unit,target)) return;
  const ally = living(b,target.target);
  if (ally && ally.side === unit.side && ally.type !== 'archer' && ally.target === target.id &&
      adjacent(ally,target) && !adjacent(ally,unit)) return ally;
}

function resolveAttacks(b,plans,moved) {
  const incoming = new Map(), braced = new Set();
  function queueHit(unit,target,kind,amount,decision) {
    const pin = (kind === 'hit' || kind === 'impact') && pinningAlly(b,unit,target);
    if (pin) amount = Math.round(amount*1.5);
    // Opening strength sets the per-hit amount. Remaining soldiers still cap
    // each hit, using the common pre-loss snapshot for simultaneous attacks.
    // In the attribute trial combine the attack and deployment fractions
    // before rounding, so a half point cannot fall just below the boundary.
    const power=b.postStats
      ? amount*Math.min(unit.troops,TRIAL_MARCH_BASE*unit.troopScale)*(kind==='hit'?100+unit.attack:100)/(100*TRIAL_MARCH_BASE)
      : amount*unit.troopScale*trialAttackFactor(unit.troops,unit.troopScale);
    amount = Math.min(Math.max(1,Math.round(power)),unit.hp);
    if (!incoming.has(target)) incoming.set(target,[]);
    incoming.get(target).push({unit,kind,amount,pin,decision});
  }
  for (const {unit,action} of plans) {
    if (!action) continue;
    const {kind,target,at} = action, stats = TROOPS[unit.type];
    if (kind === 'move') continue;
    if (kind === 'interrupt') {
      unit.volley=null;
      record(b,kind,unit,{reason:action.reason});
      continue;
    }
    if (kind === 'charge') {
      if (moved.has(unit) && !unit.intercepted && adjacent(unit,target)) queueHit(unit,target,'impact',stats.skillDamage,action.decision);
      continue;
    }
    unit.attackAt = b.timeMs+ATTACK_MS;
    if (kind === 'aim' || kind === 'sweep' || kind === 'brace') unit.ready = b.timeMs+SKILL_MS;
    switch (kind) {
      case 'aim':
        unit.volley = {...at,releaseAt:b.timeMs+VOLLEY_MS};
        record(b,kind,unit,{...at,target:target.id,...(action.decision?{decision:action.decision}:{})});
        break;
      case 'release':
        unit.volley = null;
        record(b,kind,unit,at);
        for (const v of enemies(b,unit)) if (hexDistance(v,at) <= 1) queueHit(unit,v,'volley',stats.skillDamage);
        break;
      case 'brace':
        braced.add(target);
        queueHit(unit,target,kind,stats.skillDamage);
        break;
      case 'sweep':
        for (const v of action.targets) queueHit(unit,v,kind,stats.skillDamage,action.decision?.target===v.id?action.decision:undefined);
        break;
      case 'miss':
        unit.missNext = false;
        record(b,kind,unit,{target:target.id});
        break;
      case 'hit': queueHit(unit,target,kind,stats.attack,action.decision); break;
    }
  }
  for (const v of braced) v.missNext = true;
  // All committed attacks land even if their source is also defeated. Share
  // overkill proportionally so logged losses still sum to actual casualties.
  for (const [v,hits] of incoming) {
    const total = hits.reduce((n,h) => n+h.amount,0), loss = Math.min(v.hp,total);
    if (total > loss) {
      let remainder = loss;
      for (const h of hits) {
        const share = h.amount*loss;
        h.amount = Math.floor(share/total);
        h.fraction = share%total;
        remainder -= h.amount;
      }
      hits.sort((a,c) => c.fraction-a.fraction || compareSideCells(a.unit,c.unit,1-v.side));
      for (let i=0; i<remainder; i++) hits[i].amount++;
    }
    for (const h of hits) {
      const details = {target:v.id,amount:h.amount};
      if (h.pin && h.amount) details.flankBy = h.pin.id;
      if (h.decision && h.amount) details.decision=h.decision;
      record(b,h.kind,h.unit,details);
    }
    v.hp -= loss;
  }
  if (b.postStats) {
    const {cap,gain}=b.postStats;
    const earn=u=>{ if(alive(u)) u.intent=Math.min(cap,u.intent+gain); };
    for (const [target,hits] of incoming) for (const h of hits) if(h.amount>0) {
      earn(target);
      if(h.kind==='hit') earn(h.unit);
    }
  }
  for (const v of incoming.keys()) if (!alive(v)) record(b,'rout',v);
}

export function stepTrial(b,priorities,reinforce) {
  if (b.result !== null) return;
  b.timeMs += SIMULATION_MS;
  const live = b.units.filter(alive);
  // AI may update its own target and role while planning. Other units always
  // see the pre-resolution board, including when several clocks expire together.
  const plans = live.map(unit => {
    const gain = movementGain(b,unit)*SIMULATION_MS;
    const draft = {...unit,credit:Math.min(stepCost(unit)+gain-1,unit.credit+gain)};
    return {unit,draft,action:chooseAction(b,draft,priorities)};
  });
  for (const {unit,draft} of plans) Object.assign(unit,draft);
  const moved = resolveMoves(b,plans);
  if (moved.size) interceptArrivals(b,moved);
  resolveAttacks(b,plans,moved);
  // Experiment-only replacement happens after simultaneous losses. Arrivals
  // can prevent defeat but cannot act in the tick that admitted them.
  if (reinforce) reinforce(b);
  const remaining = [0,1].map(side => b.units.some(u => u.side === side && alive(u)));
  if (!remaining[0] && !remaining[1]) b.result = 'draw';
  else if (!remaining[0] || !remaining[1]) b.result = remaining[0] ? 0 : 1;
  else if (b.timeMs >= LIMIT_MS) b.result = 'draw';
}

export function advanceTrial(b,elapsedMs) {
  if (!Number.isSafeInteger(elapsedMs) || elapsedMs < 0) throw new RangeError('需要非负整数毫秒');
  if (b.result !== null) return;
  b.remainderMs += elapsedMs;
  while (b.remainderMs >= SIMULATION_MS && b.result === null) {
    b.remainderMs -= SIMULATION_MS;
    stepTrial(b);
  }
  if (b.result !== null) b.remainderMs = 0;
}
