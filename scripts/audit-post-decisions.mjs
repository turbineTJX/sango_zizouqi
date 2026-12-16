// node scripts/audit-post-decisions.mjs --source path/to/old/tree --json > before.json
// node scripts/audit-post-decisions.mjs --against before.json --json > after.json
// Observe the committed event stream only. No scoring callback participates in play.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const arg=name=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:null;
const root=arg('--source')?pathToFileURL(resolve(arg('--source'))+'/'):new URL('../',import.meta.url);
const {hexDistance}=await import(new URL('hex-grid.mjs',root));
const {TRIAL_FIELDS,TRIAL_LAYOUTS}=await import(new URL('formation-trial.mjs',root));
const {formations,musterPosts,createPostBattle,stepPostBattle}=await import(new URL('scripts/trial-formation-posts.mjs',root));
const melee=u=>u.type!=='archer';
const adjacent=(a,b)=>hexDistance(a,b)===1;

function observe(b,roster,reserveIds) {
  const live=new Map(), stats=new Map(), links=new Map();
  const left=new Map(roster.map(u=>[u.id,u.troops]));
  const units=new Map(b.units.map(u=>[u.id,u]));
  let bowLoss=0;
  function enter(id,ms) {
    const u=units.get(id);
    live.set(id,{id,side:u.side,type:u.type,...u.home});
    if(u.side) return;
    const contact=melee(u)&&[...live.values()].some(v=>v.side&&adjacent(v,u.home))?{ms,lane:u.home.y}:null;
    stats.set(id,{id,type:u.type,post:u.post,lane:u.home.y,entered:ms,last:ms,
      idle:0,moves:0,damage:0,contact,first:null,help:false,outnumbered:false,guard:false,relief:false});
  }
  for(const u of roster) if(!reserveIds.includes(u.id)) enter(u.id,0);
  // Inactivity spans entry to exit, broken by movement or damage dealt.
  // It can include deliberate waiting and does not establish a pathfinding bug.
  function clock(s,ms) {
    s.idle=Math.max(s.idle,ms-s.last);
    s.last=ms;
  }
  // A fight requires a prior positive melee hit AND uninterrupted adjacency.
  // Count the other allies already holding those enemies, excluding the helper.
  function support(s,enemy) {
    const allies=links.get(enemy);
    if(!allies) return;
    for(const ally of allies) {
      if(ally.id===s.id || !melee(ally)) continue;
      s.help=true;
      const foes=[...links.values()].filter(group=>group.has(ally));
      const friends=new Set(foes.flatMap(group=>[...group].filter(v=>melee(v)&&v.id!==s.id)));
      if(foes.length>friends.size) s.outnumbered=true;
    }
  }
  for(let i=0;i<b.events.length;) {
    const start=i, ms=b.events[i].timeMs;
    while(i<b.events.length && b.events[i].timeMs===ms) i++;
    const tick=b.events.slice(start,i);
    for(const e of tick) if(e.kind==='move') {
      Object.assign(live.get(e.actor),{x:e.x,y:e.y});
      const s=stats.get(e.actor);
      if(s) {s.moves++;clock(s,ms);}
    }
    for(const [enemy,group] of links) for(const ally of group) {
      if(!live.has(enemy.id)||!live.has(ally.id)||!adjacent(enemy,ally)) group.delete(ally);
    }
    const red=[...live.values()].filter(u=>u.side);
    for(const u of live.values()) if(!u.side && melee(u)) {
      const s=stats.get(u.id);
      if(!s.contact && red.some(v=>adjacent(u,v))) s.contact={ms,lane:u.y};
    }
    const hits=tick.filter(e=>e.amount>0);
    for(const e of hits) {
      const u=live.get(e.actor), v=live.get(e.target);
      left.set(v.id,left.get(v.id)-e.amount);
      if(u.side) {
        if(melee(u)&&!melee(v)) bowLoss+=e.amount;
        continue;
      }
      const s=stats.get(u.id);
      s.damage+=e.amount;
      clock(s,ms);
      s.first??={ms,targets:[]};
      if(s.first.ms===ms) {
        s.first.targets.push(v.id); // A sweep can hit more than one enemy on the first tick.
        if(s.post===2 && melee(u)) support(s,v);
      }
      if(s.post===1 && melee(u) && melee(v)) {
        if([...live.values()].some(a=>!a.side&&!melee(a)&&hexDistance(a,v)<=2)) s.guard=true;
        if([...(links.get(v)??[])].some(a=>!melee(a))) s.relief=true;
      }
    }
    // Same-tick hits cannot create a prior engagement for another attacker.
    for(const e of hits) {
      const u=live.get(e.actor), v=live.get(e.target);
      const [enemy,ally]=u.side?[u,v]:[v,u];
      if(!melee(enemy)||!melee(u)||!adjacent(enemy,ally)) continue;
      if(!links.has(enemy)) links.set(enemy,new Set());
      links.get(enemy).add(ally);
    }
    for(const e of tick) if(e.kind==='rout') {
      live.delete(e.actor);
      if(stats.has(e.actor)) clock(stats.get(e.actor),ms);
    }
    for(const e of tick) if(e.kind==='entry') enter(e.actor,ms);
  }
  for(const s of stats.values()) if(live.has(s.id)) clock(s,b.timeMs);
  for(const u of b.units) assert.equal(left.get(u.id),u.hp);
  return {winner:b.result,time:b.timeMs,timeout:b.result==='draw'&&live.size>0,bowLoss,
    remaining:Object.fromEntries(left),waiting:b.reserve.map(u=>u.id),units:[...stats.values()]};
}

function summarize(rows) {
  const units=rows.flatMap(r=>r.units), role=p=>units.filter(u=>u.post===p&&melee(u));
  const front=role(3),middle=role(2),rear=role(1);
  return {battles:rows.length,wins:rows.filter(r=>r.winner===0).length,timeouts:rows.filter(r=>r.timeout).length,
    front:front.length,contact:front.filter(u=>u.contact).length,onLane:front.filter(u=>u.contact?.lane===u.lane).length,
    middle:middle.length,help:middle.filter(u=>u.help).length,outnumbered:middle.filter(u=>u.outnumbered).length,
    rear:rear.length,guard:rear.filter(u=>u.guard).length,relief:rear.filter(u=>u.relief).length,
    bowLoss:rows.reduce((n,r)=>n+r.bowLoss,0),entered:units.length,noHits:units.filter(u=>!u.damage).length,
    idle5s:units.filter(u=>u.idle>=5000).length,waiting:rows.reduce((n,r)=>n+r.waiting.length,0)};
}

const rows=[], inputs=[];
for(const [opponent,layouts] of Object.entries(TRIAL_LAYOUTS)) for(const layout of Object.keys(layouts))
  for(const strength of ['even','focused']) for(const budget of ['even','heavy']) for(const count of [5,8]) {
    const scenario={opponent,layout,strength,budget,count};
    const reserveIds=count===8?['0-7','0-6']:[];
    const roster=Object.freeze(musterPosts(scenario).map(Object.freeze));
    const input=inputs.push({...scenario,reserveIds,roster})-1;
    for(const field of Object.keys(TRIAL_FIELDS)) for(const formation of Object.keys(formations)) {
      const b=createPostBattle({roster,reserveIds,formation,field,mode:'full'});
      while(b.result===null) stepPostBattle(b);
      rows.push({input,field,formation,...observe(b,roster,reserveIds)});
    }
  }
const summary={all:summarize(rows)};
for(const name of Object.keys(formations)) summary[name]=summarize(rows.filter(r=>r.formation===name));
const report={summary,inputs,rows};
if(arg('--against')) {
  const before=JSON.parse(readFileSync(arg('--against'),'utf8').replace(/^\uFEFF/,''));
  assert.deepEqual(inputs,before.inputs);
  assert.equal(rows.length,before.rows.length);
  let gained=0,lost=0;
  for(const [i,r] of rows.entries()) {
    const a=before.rows[i];
    assert.deepEqual([r.input,r.field,r.formation],[a.input,a.field,a.formation]);
    gained+=Number(a.winner!==0 && r.winner===0);
    lost+=Number(a.winner===0 && r.winner!==0);
  }
  report.comparison={before:before.summary,gained,lost};
}
if(process.argv.includes('--json')) console.log(JSON.stringify(report));
else {
  if(report.comparison) console.table(report.comparison.before);
  console.table(summary);
  if(report.comparison) console.log({gained:report.comparison.gained,lost:report.comparison.lost});
}
