import test from 'node:test';
import assert from 'node:assert/strict';
import {S11_ELITE,s11Identity} from '../data/design/s11-abilities.mjs';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {emptyRelations,withOfficerLibrary,officerTemplate} from '../officer-catalog.mjs';
import {lineupGuide,lineupRole,lineupGroup} from '../s11-lineup-reference.mjs';
import {lineupDraft,prepareLineup} from '../scripts/player-lineups.mjs';
import {validateCustomBattle} from '../custom-battle-rules.mjs';
import {battleStratagems,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {troopAptitude} from '../tactic-learning.mjs';
import {rank} from '../field-rules.mjs';
import {bondOverview} from '../bond-reference.mjs';

const docs=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠').map(s=>nationalScenario(s.id).customDocument);
const main=docs.find(d=>d.name==='血色衣冠'),libraries=docs.map(d=>d.officerLibrary);
const lookup=key=>lineupGuide().find(e=>e.p.key===key).p;
test('only the home force or explicitly named free agents fill each main-campaign lineup',()=>{
 const posts=new Map(main.officers.map(o=>[o.id,o]));
 const eligible=main.forces.filter(f=>main.officers.filter(o=>o.state==='serving'&&o.faction===f.id).length>=6);
 assert.equal(lineupGuide().length,0);
 for(const lib of libraries)withOfficerLibrary(lib,()=>{
  const guides=lineupGuide(),mains=guides.filter(({p})=>p.key===p.id),native=mains.filter(({p})=>!p.recruits.length);
  assert.deepEqual([guides.length,mains.length,native.length],[81,78,63]);
  assert.deepEqual(new Set(native.map(({p})=>p.faction)),new Set(eligible.map(f=>f.id)));
  assert.equal(eligible.length,31);
  assert.equal(new Set(mains.map(({p})=>(p.naval?'water':'land')+p.roster.slice(0,6).map(u=>u.id+u.type).sort().join())).size,mains.length);
  for(const {p,text,access} of guides){
   assert.match(access,/本篇/);
   assert.ok(p.roster.length>=6&&p.roster.length<=8&&p.roster.length===new Set(p.roster.map(u=>u.id)).size);
   assert.equal(p.roster.reduce((n,u)=>n+u.troops,0),30000);
   assert.equal(new Set(p.roster.slice(0,6).map(u=>u.x+','+u.y)).size,6);
   const recruits=[];
   for(const u of p.roster){
    const o=lib.officers.find(o=>o.id===u.id),post=posts.get(u.id);
    assert.equal(o.name,u.name);
    if(post.state==='free')recruits.push(o.name);
    else assert.deepEqual([post.state,post.faction],['serving',p.faction],p.key+' '+u.name);
    const a=o.aptitudes;
    if(Math.max(a.spear,a.halberd,a.cavalry,a.archer)>0)assert.ok(troopAptitude(o,u.type)>0,p.key+u.name);
   }
   if(p.naval){
    const canSail=u=>lib.officers.find(o=>o.id===u.id).aptitudes.ship>0;
    // 吴只有五人适合水战，东汉只有两人。两队由擅长水战者领船，其余按登陆分工。
    const sailors=p.roster.slice(0,6).filter(canSail);
    assert.equal(sailors.length,p.key==='han-east-river'?2:p.key==='wu-sea'?5:6);
    assert.ok(p.roster.slice(0,2).every(canSail));
   }
   assert.deepEqual(p.recruits,recruits);
   assert.deepEqual(p.roles.flatMap(i=>officerTemplate(p.roster[i].id).stratagems),p.orders.split(' '),p.key);
   assert.equal(new Set(p.orders.split(' ')).size,2);
   assert.ok(text.includes(p.tip));
   if(lib===main.officerLibrary)validateCustomBattle(lineupDraft(p,88103));
  }
 });
 assert.equal(lineupGroup(),null);
 assert.ok(!bondOverview().groups.some(g=>g.name==='阵容'));
});

test('counts use distinct starting jobs, exclude substitutes and never require inappropriate bonds',()=>{
 const lib=main.officerLibrary;
 withOfficerLibrary(lib,()=>{
  const id=name=>lib.officers.find(o=>o.name===name).id;
  const fewerSeats={嬴政:1,商鞅:0,杨素:1,高熲:1,慕容恪:1,拓跋焘:1,乐毅:0};
  for(const o of lib.officers.filter(o=>S11_ELITE.includes(s11Identity(o)))){
   const role=lineupRole(o.id);
   assert.ok(role.note&&role.special,o.name);
   if(Object.hasOwn(fewerSeats,o.name))assert.equal(role.total,fewerSeats[o.name],o.name);
   else assert.ok(role.total>=2,o.name);
   if(!role.total)assert.ok(lineupGroup(o.id).rows[0][3].includes(role.special.name));
  }
  const han=lineupRole(id('韩信'));
  assert.deepEqual([han.native,han.extra,han.total],[3,0,3]);
  assert.deepEqual([...han.routes.keys()],['戟兵','枪兵','弓弩']);
  assert.deepEqual([...lineupRole(id('李世民')).routes.keys()],['枪兵','骑兵','弓弩','水战']);
  assert.equal(lineupRole(id('岳飞')).native,4);
  assert.deepEqual(lineupRole(id('刘秀')).routes.get('随船登陆'),['岑彭渡江']);
  assert.equal(lineupRole(id('刘基')).routes.has('水战'),false);
  assert.equal(lineupRole(id('薛仁贵')).routes.has('水战'),false);
  assert.equal(lineupRole(id('杨再兴')).native,0);
  assert.equal(lineupRole(id('杨再兴')).extra,2);
  for(const name of ['李信','灌婴','杨再兴'])assert.ok(!officerTemplate(id(name)).bonds.bondSpear);
  for(const name of ['萧绰','吕雉'])assert.ok(!officerTemplate(id(name)).bonds.bondCharm);
  const slots=new Set(lookup('han-wall').roster.slice(0,6).map(u=>u.id));
  assert.match(lineupGroup(null,slots).rows[0][2],/首发六人已齐/);
  assert.ok(!lineupGroup(null,slots).rows.some(row=>row[0]==='巨鹿破釜'));
  assert.equal(lineupGroup(null,new Set()),null);
  assert.match(lineupGroup(id('韩信')).rows[0][3],/明修暗渡/);
  const other=structuredClone(lib);
  other.officers.find(o=>o.name==='韩信').name='同槽新人';
  withOfficerLibrary(other,()=>assert.ok(!lineupGuide().some(e=>e.p.id==='han-wall')));
  assert.equal(lookup('han-wall').roster[0].name,'韩信');
  assert.deepEqual(lookup('tang-guard').roster,lookup('tang-guard.raid').roster);
  assert.notEqual(lookup('tang-guard').orders,lookup('tang-guard.raid').orders);
 });
});

for(const key of ['chu-axe','han-wall','han-wall.book','tang-guard','song-last','song-river','zhao','wei-ride'])test('real deployment, battle and resume · '+key,()=>{
 const lib=libraries[0],p=withOfficerLibrary(lib,()=>lookup(key));
 const officers=lib.officers.filter(o=>p.roster.some(u=>u.id===o.id)).map(o=>({...o,relations:emptyRelations()}));
 withOfficerLibrary({...emptyOfficerLibrary(),officers},()=>{
  const state=prepareLineup(p,88103).player;
  const b=state.battle;
  validateSave(structuredClone(state));
  for(const u of p.roster.slice(0,6)){
   const on=b.sides[0].units.find(v=>v.id===u.id);
   assert.deepEqual([on.status,on.x,on.y,on.type,on.initial],['active',u.x,u.y,u.type,u.troops]);
  }
  assert.equal(lockDeployment(b),null);
  assert.deepEqual(new Set(battleStratagems(b,0)),new Set(p.orders.split(' ')));
  if(key==='chu-axe'){
   assert.equal(rank(b,0,'bondMight'),3);
   assert.equal(rank(b,0,'bondCharm'),0);
  }
  if(key==='han-wall'){
   assert.equal(rank(b,0,'bondRelief'),2);
   assert.equal(rank(b,0,'bondHalberd'),5);
   assert.equal(b.sides[0].units.find(u=>u.id===p.roster[6].id).status,'reserve');
  }
  if(key==='han-wall.book'){
   assert.equal(rank(b,0,'bondRelief'),0);
   assert.equal(rank(b,0,'bondHalberd'),5);
   assert.equal(b.sides[0].units.find(u=>u.id===p.roster[6].id).status,'reserve');
  }
  if(key==='tang-guard')assert.equal(rank(b,0,'bondWarlord'),3);
  if(key==='song-last'){
   assert.equal(rank(b,0,'bondDefiant'),4);
   assert.equal(rank(b,0,'bondEscape'),4);
   assert.equal(rank(b,0,'bondMight'),4);
  }
  const step=x=>stepBattle(x,{aiSides:[0,1]});
  for(let i=0;i<5;i++)step(b);
  if(p.naval)assert.ok(b.sides[0].units.every(u=>u.equipment.ship));
  const copy=validateSave(structuredClone(state)).battle;
  for(let i=0;i<12&&!b.result;i++){step(b);step(copy);}
  assert.deepEqual(copy,b);
 });
});
