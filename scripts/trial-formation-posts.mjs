// Isolated cell-based formations. A formation never supplies a roster or
// chooses its coordinates. Both deployments and entries read the local map.
import {HEX_GRID,compareSideCells,hexDistance,sideCell} from '../hex-grid.mjs';
import {DEPLOY_DEPTH,TROOPS,canEnterTrialCell,createTrialBattle,stepTrial} from '../formation-trial.mjs';
import {MUSTER_SCALE,MUSTER_MIN,trialMuster,splitMusterUnit,musterReserve,createMusterBattle} from '../trial-muster.mjs';

export const postNames={1:'殿后',2:'中军',3:'前锋'};
export const postStats=Object.freeze({initial:20,threshold:40,gain:10,cap:100});
export const enemyFormation='line';

// A complete role map in local coordinates. Only attribute modifiers are
// sparse. A bad row, missing post or duplicate modifier must fail at load.
function defineFormation(name,entries,rows,modifiers) {
  const roles={前:3,中:2,后:1};
  if(rows.length!==HEX_GRID.rows || rows.some(row=>row.length!==DEPLOY_DEPTH||/[^前中后]/u.test(row)))
    throw new Error(name+'须覆盖整个布阵区');
  const cells=rows.flatMap((row,y)=>Array.from(row,(c,x)=>[x,y,roles[c],0,0]));
  const index=(x,y)=>{
    const i=y*DEPLOY_DEPTH+x;
    if(cells[i]?.[0]!==x || cells[i]?.[1]!==y) throw new RangeError(name+'格子越界');
    return i;
  };
  const check=points=>{
    if(new Set(points.map(([x,y])=>index(x,y))).size!==points.length) throw new Error(name+'格子重复');
  };
  check(entries);
  check(modifiers);
  for(const [x,y,attack,intent] of modifiers) {
    const cell=cells[index(x,y)];
    cell[3]=attack;
    cell[4]=intent;
  }
  return {name,entries,cells};
}
export const formations={
  line:defineFormation('横阵',[[2,1],[2,6],[1,4]],[
    '后中前前','后后中前','后中中前','后后中前',
    '后后中前','后中中前','后后中前','后中前前',
  ],[[3,4,0,10],[3,6,0,-10],[2,1,10,0],[2,3,10,0],[2,6,-5,0],[1,3,-5,0]]),
  point:defineFormation('锋矢',[[3,3],[3,4],[2,4]],[
    '后后中中','后中中中','后中中前','后后前前',
    '后后中前','后中中前','后中中中','后后中中',
  ],[[3,3,0,20],[2,3,0,20],[3,2,0,-10],[3,6,10,0],[2,4,10,0],[1,3,-5,0]]),
  ring:defineFormation('方圆',[[1,2],[1,4],[2,5]],[
    '后中前前','后后中前','后后中前','后后后中',
    '后后中前','后后中中','后后后中','后中前前',
  ],[[3,2,0,-10],[3,4,10,0],[2,2,10,0],[2,3,-5,0],[1,3,0,20],[1,4,0,10],[2,5,0,-10]]),
};
export function cellPost(formation,point,side=0) {
  const {x,y}=sideCell(point,side);
  const cell=formations[formation]?.cells?.[y*DEPLOY_DEPTH+x];
  if(!cell || cell[0]!==x || cell[1]!==y) throw new RangeError('请选择阵法布阵区内的格子');
  const [,,post,attack,intent]=cell;
  return {post,attack,intent};
}
export function postLabel({post,attack,intent}) {
  const signed=n=>(n>0?'+':'')+n;
  const effects=[];
  if(attack) effects.push('攻击'+signed(attack));
  if(intent) effects.push('初始战意'+signed(intent));
  return postNames[post]+'，'+(effects.join('、')||'无加成');
}
export function cellLabel(formation,point,side=0) {
  return postLabel(cellPost(formation,point,side));
}

// A fixed test roster, independent of all three maps. The first halberd,
// archer and rider split in order. A swap is a separate placement decision.
export const weights={even:[2000,2000,2000,2000,2000],heavy:[2400,1600,2400,1600,2000]};
const fixture=[[3,2],[3,4],[1,3],[3,6],[2,3],[3,0],[2,2],[3,5]];
export function musterPosts({opponent,layout,strength,budget,count,swap=false}) {
  if(!Number.isInteger(count)||count<5||count>8) throw new RangeError('对照样本使用五至八队');
  const roster=trialMuster(opponent,'line',layout,strength);
  const cells=fixture.slice(0,count);
  if(swap) [cells[0],cells[4]]=[cells[4],cells[0]];
  weights[budget].forEach((troops,i)=>{
    const [x,y]=cells[i];
    Object.assign(roster[i],{troops,x,y});
  });
  for(const [i,slot] of [0,2,4].slice(0,count-5).entries()) {
    if(!splitMusterUnit(roster,'0-'+slot,...cells[i+5])) throw new Error('无法按同一份配兵分队');
  }
  if(musterReserve(roster)!==0) throw new Error('配兵没有守恒');
  return roster;
}

function assignCell(b,u) {
  const own=u.side===b.player;
  const marked=cellPost(own?b.formation:enemyFormation,u,u.side);
  // Disabling roles is only for the controlled experiment, never a type of cell.
  const stats=!own||b.mode==='bonus'||b.mode==='full';
  u.post=!own||b.mode==='posts'||b.mode==='full'?marked.post:0;
  u.attack=stats?marked.attack:0;
  u.initialIntent=stats?marked.intent:0;
  u.intent=Math.max(0,Math.min(b.postStats.cap,b.postStats.initial+u.initialIntent));
}

// Off-board troops have no deployment hex. Check the combined budget, then
// validate deployment occupancy using only actual starters. Both sides use
// the same rules. The opponent holds its formation fixed when blue changes.
export function createPostBattle({roster,formation,field='open',rotated=false,reserveIds=[],mode='full'}) {
  if(!Object.hasOwn(formations,formation)||!['plain','posts','bonus','full'].includes(mode))
    throw new RangeError('阵法或试验分组无效');
  if(roster.some(u=>![0,1].includes(u.side))||new Set(roster.map(u=>u.id)).size!==roster.length||musterReserve(roster)<0)
    throw new RangeError('编队重复或超过出战兵力');
  const player=Number(rotated);
  const team=roster.map(({id,side,type,troops,x,y})=>({id,side:side^player,type,troops,...sideCell({x,y},player)}));
  const queue=new Set(reserveIds);
  if(queue.size!==reserveIds.length) throw new RangeError('后备重复');
  const reserve=reserveIds.map(id=>{
    const u=team.find(v=>v.id===id&&v.side===player);
    if(!u||!id||!Object.hasOwn(TROOPS,u.type)||!Number.isSafeInteger(u.troops)||u.troops<MUSTER_MIN)
      throw new RangeError('后备不合法');
    return {id,side:u.side,type:u.type,troops:u.troops};
  });
  const b=createMusterBattle(team.filter(u=>!queue.has(u.id)),field,rotated);
  Object.assign(b,{formation,mode,player,reserve,postStats,capacity:b.units.filter(u=>u.side===player).length});
  for(const u of b.units) assignCell(b,u);
  preparePosts(b);
  return b;
}

function entryCells(b) {
  const {field,rotated,player}=b;
  const entries=formations[b.formation].entries.map(([x,y])=>sideCell({x,y},player));
  const open=[];
  for(let x=0;x<DEPLOY_DEPTH;x++) for(let y=0;y<HEX_GRID.rows;y++) {
    const p=sideCell({x,y},player);
    if(canEnterTrialCell(field,p.x,p.y,rotated) && !b.units.some(u=>u.hp>0&&u.x===p.x&&u.y===p.y)) open.push(p);
  }
  const priority=p=>{
    const i=entries.findIndex(v=>v.x===p.x&&v.y===p.y);
    return i<0?entries.length:i;
  };
  const anchor=entries[0];
  return open.sort((a,c)=>priority(a)-priority(c) || hexDistance(a,anchor)-hexDistance(c,anchor) ||
    Math.abs(a.y-anchor.y)-Math.abs(c.y-anchor.y) || compareSideCells(a,c,player));
}

export function reinforcePosts(b) {
  if(!b.reserve.length || b.result!==null) return;
  const active=b.units.filter(u=>u.hp>0&&u.side===b.player);
  const vacancies=b.capacity-active.length;
  if(vacancies<=0) return;
  const cells=entryCells(b).slice(0,Math.min(vacancies,b.reserve.length));
  if(!cells.length) return;
  const incoming=cells.map((p,i)=>({...b.reserve[i],...p}));
  // Use the actual positions of surviving bows for new escorts. Do not
  // reinitialise any active unit or let a reserve take part before arriving.
  const batch=createTrialBattle([...incoming,...active.filter(u=>u.type==='archer')],b.field,b.rotated,MUSTER_SCALE);
  batch.units=batch.units.slice(0,incoming.length);
  for(const u of batch.units) assignCell(b,u);
  preparePosts(batch);
  for(const u of batch.units) {
    if(u.role==='guard') {
      const bow=active.concat(batch.units).find(v=>v.id===u.partner);
      u.escortOrigin={x:bow.x,y:bow.y};
    }
    const {x,y,post,attack,initialIntent}=u;
    b.events.push({kind:'entry',timeMs:b.timeMs,actor:u.id,x,y,post,attack,intent:initialIntent});
  }
  b.reserve.splice(0,incoming.length);
  b.units.push(...batch.units);
}

export function stepPostBattle(b) {
  stepTrial(b,postPriorities,reinforcePosts);
}

// A wing post can send a vanguard rider around a flank. Only a rearguard
// spear may start on escort duty. Both still need the usual physical position.
export function preparePosts(b) {
  for(const u of b.units) {
    if(!u.post) continue;
    if((u.role==='wing' && u.post!==3) || (u.role==='guard' && u.post!==1)) {
      u.role='front';
      u.partner=null;
    }
  }
}

// Only rank actual attack routes (or enemies already in range). All units
// read the pre-movement snapshot, so path claims cannot affect another order.
function chooseRoute(u,options,opportunities) {
  if(!options.length) return;
  const shortest=Math.min(...options.map(o=>o.route.steps));
  const lane=v=>Math.abs(v.y-u.home.y);
  function priority({v,route}) {
    const extra=route.steps-shortest;
    if(u.post===3) return !lane(v) && extra<=1 ? 1 : 0;
    const task=opportunities.get(v);
    return task && extra<=task.detour ? task.rank : 0;
  }
  const keepLane=u.post===3 || u.type==='halberd';
  const best=options.sort((a,c)=>priority(c)-priority(a) || a.route.steps-c.route.steps ||
    (keepLane?lane(a.v)-lane(c.v):0) || hexDistance(u,a.v)-hexDistance(u,c.v) || compareSideCells(a.v,c.v,u.side))[0];
  const job=priority(best)?opportunities.get(best.v):null;
  if(!job && u.post!==3) return best;
  const kind=job?.kind ?? (lane(best.v)?'near':'lane');
  return {...best,decision:{kind,target:best.v.id,ally:job?.ally.id??null}};
}

export function postPriorities(b,u,foes) {
  if(!u.post) return;
  const jobs=new Map();
  const select=options=>chooseRoute(u,options,jobs);
  if(u.post===3) return {select};
  const allies=b.units.filter(v=>v.side===u.side && v.hp>0);
  const ahead=allies.filter(v=>v.post>u.post && v.type!=='archer');
  const depth=v=>sideCell(v,u.side).x;
  const local=ahead.filter(v=>Math.abs(u.home.y-v.home.y)<=1);
  const lead=ahead.length?Math.max(...(local.length?local:ahead).map(depth)):null;
  const friends=allies.filter(v=>v.id!==u.id).sort((a,c)=>hexDistance(u,a)-hexDistance(u,c) ||
    compareSideCells(a,c,u.side));
  function offer(v,ally,kind,rank,detour) {
    if((jobs.get(v)?.rank??0)<rank) jobs.set(v,{ally,kind,rank,detour});
  }
  let limit=lead;
  const rally=[];
  if(u.post===2) {
    if(local.length) limit=lead-1;
    for(const ally of friends) {
      if(ally.type==='archer') continue;
      const engaged=foes.filter(v=>hexDistance(ally,v)===1);
      if(engaged.length) rally.push(ally);
      for(const enemy of engaged) {
        if(engaged.length>1) offer(enemy,ally,'relieve',2,2);
        else offer(enemy,ally,'join',1,1);
      }
    }
  } else {
    if(lead!==null) limit=lead-1;
    const bows=allies.filter(v=>v.type==='archer');
    if(bows.length) {
      // A direct breach takes priority over a possible threat one step out.
      for(const bow of bows) for(const enemy of foes) {
        const distance=hexDistance(enemy,bow);
        if(distance===1) offer(enemy,bow,'guardBow',2,3);
        else if(distance===2) offer(enemy,bow,'guardBow',1,1);
      }
    } else if(friends.length) {
      // No bow remains. Protect allies fighting at the back of the line.
      const rear=Math.min(...friends.map(depth));
      for(const ally of friends) if(depth(ally)===rear) for(const enemy of foes) {
        if(hexDistance(enemy,ally)===1) offer(enemy,ally,'guardRear',1,2);
      }
    }
  }
  return {select,limit,rally,preferred:[...jobs.keys()]};
}
