// node scripts/audit-domestic-development.mjs warlords-194 417 360 [source] [output directory]
// Opening checks: opening / balanced / appointments. See pairs for matched 60-day runs.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [name='warlords-194',seedArg='417',length='360',root='.',out='work/domestic-development']=process.argv.slice(2);
const seed=Number(seedArg),days=Number(length);
assert.ok(Number.isSafeInteger(seed)&&Number.isSafeInteger(days)&&days>0);
const url=file=>pathToFileURL(resolve(root,file+'.mjs')).href;
const load=file=>import(url(file));
const result={name,seed,through:0,turns:[],projects:[],battles:[],pressure:[],checked:false};
mkdirSync(out,{recursive:true});
const save=()=>writeFileSync(resolve(out,name+'-'+seed+'.json'),JSON.stringify(result));
const sum=(rows,fn)=>rows.reduce((n,x)=>n+fn(x),0);
const sumField=(rows,key)=>sum(rows,r=>r[key]);
const total=()=>({grain:0,received:0,reserve:0,recruited:0,directGold:0,directGrain:0,directMen:0});
let production=total();
// Observe settlement before later transfers. In-game receipts cover only
// the player. The observer does not write game state or draw randomness.
globalThis.observeDomesticCredit=(s,c,before,income)=>{
 if(c.owner==='neutral')return;
 production.grain+=income.grain;production.received+=c.grain-before.grain;
 production.reserve+=income.manpower;production.recruited+=c.manpower-before.manpower;
 const p=c.domestic.production;
 if(p.turn===s.turn){
  production.directGold+=p.gold;production.directGrain+=p.grain;production.directMen+=p.manpower;
 }
};
const observer=registerHooks({load(file,context,next){
 const module=next(file,context);
 if(file!==url('strategic-campaign'))return module;
 const source=Buffer.from(module.source).toString();
 const line='const result=settleCityEconomy(s,c,besieged?{income:{gold:0,grain:0,manpower:0}}:{}),income=result.income;';
 assert.equal(source.split(line).length,2,'Review settlement observation point');
 return {...module,source:source.replace(line,line+'globalThis.observeDomesticCredit(s,c,before,income);')};
}});
const {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign}=await load('strategic-campaign');
observer.deregister();
const {NATIONAL_SCENARIOS}=await load('national-scenarios');
const {cityPersonnel}=await load('city-personnel');
const {assignDomestic,domesticPriority,setDomesticPriority,setDomesticAutoApprove,TECHS}=await load('domestic');
const {fillCityAppointments,fillFactionAppointments,setCityFocus}=await load('faction-affairs');
const {prepareEnemyDomestic}=await load('talent-lifecycle');
const {requestStrategicOrder}=await load('strategic-orders');
const {supportedSoldiers}=await load('economy');
const {grainCapacity}=await load('city-resources');
const {ECONOMY_RULES}=await load('data/design/economy-rules');
const {DOMESTIC_INCIDENT_RULES}=await load('data/design/domestic-incidents');
result.rules=(await load('combat-rules')).RULES_VERSION;
const jobs=(s,c)=>s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
const validate=s=>validateCampaign(JSON.parse(serializeCampaign(s)));

function opening(){
 result.cities=[];
 for(const spec of NATIONAL_SCENARIOS){
  const s=newCampaign(seed,spec.id,undefined,{allAI:true});
  const sample=s.cities.filter(c=>c.owner!=='neutral'&&cityPersonnel(s,c.id).length===2);
  for(const [f,original] of Object.entries(Object.groupBy(sample,c=>c.owner))){
   const w=newCampaign(seed,spec.id,f);
   setDomesticAutoApprove(w,true);
   const cities=original.map(x=>w.cities.find(c=>c.id===x.id));
   for(const c of cities){
    assert.equal(cityPersonnel(w,c.id).length,2);
    if(name==='balanced')assert.equal(setCityFocus(w,c.id,'balanced'),null);
   }
   assert.equal(fillFactionAppointments(w).error,undefined);
   assert.equal(beginExecution(w),null);
   for(const c of cities){
    const staff=jobs(w,c).map(a=>({who:a.officerId,direction:a.direction,work:a.action?.key,waiting:a.waiting}));
    assert.equal(new Set(staff.map(a=>a.who)).size,staff.length);
    result.cities.push({scenario:spec.id,f,city:c.name,staff,working:staff.filter(a=>a.work).length});
   }
   validate(w);
  }
  save();
 }
 result.through=1;
 result.summary={cities:result.cities.length,both:result.cities.filter(c=>c.working===2).length};
}

// Compare the jobs themselves before military orders change the available pool.
function appointments(){
 result.cities=[];
 for(const spec of NATIONAL_SCENARIOS){
  const ai=newCampaign(seed,spec.id,spec.factions[0],{allAI:true});
  prepareEnemyDomestic(ai);
  for(const f of spec.factions){
   const player=newCampaign(seed,spec.id,f),priority=domesticPriority(ai,f);
   assert.equal(setDomesticPriority(player,priority),null);
   const cities=ai.cities.filter(c=>c.owner===f);
   for(const c of cities)if(c.domestic.focus)assert.equal(setCityFocus(player,c.id,c.domestic.focus.mode),null);
   assert.equal(fillFactionAppointments(player).error,undefined);
   for(const c of cities){
    const posts=w=>jobs(w,c).map(a=>[a.officerId,a.direction,!!a.automatic]).sort();
    const staff=posts(player);
    assert.deepEqual(posts(ai),staff,[spec.id,f,c.name].join(' '));
    result.cities.push({scenario:spec.id,f,city:c.name,priority,focus:c.domestic.focus?.mode,staff});
   }
  }
 }
 result.summary={scenarios:NATIONAL_SCENARIOS.length,cities:result.cities.length};
}

const xu=['guandu-200','cao','xuchang'],wu=['warlords-194','force-24','town-24'];
const xin=['red-cliffs-208','force-2','town-29','military'];
const pairs={
 wu,'wu-rotate':wu,xuchang:xu,'xuchang-six':xu,'xuchang-commerce':[...xu,'commerce'],
 'jianye-tech':['guandu-200','sunce','town-23','technology'],
 'xinye-military':xin,'xinye-spare':xin,'xinye-commerce':[...xin.slice(0,3),'commerce']
};
function paired(){
 const [spec,faction,id,focus]=pairs[name],s=newCampaign(seed,spec,faction);
 if(id==='town-24')assert.equal(setDomesticPriority(s,['military',...domesticPriority(s).filter(d=>d!=='military')]),null);
 setDomesticAutoApprove(s,true);
 if(focus)assert.equal(setCityFocus(s,id,focus),null);
 assert.ok(fillFactionAppointments(s).count);
 const snapshot=serializeCampaign(s);
 for(const manual of [false,true]){
  const w=validateCampaign(JSON.parse(snapshot)),c=w.cities.find(x=>x.id===id);
  const people=cityPersonnel(w,id).map(o=>o.unit);
  const roster=()=>jobs(w,c).map(a=>a.officerId).sort();
  const original=roster();
  assert.equal(original.length,{'town-24':2,xuchang:focus?7:6,'town-23':7,'town-29':focus==='commerce'?7:8}[id]);
  const officer=who=>people.find(u=>u.name===who).id;
  const move=(dir,...names)=>{for(const who of names)assert.equal(assignDomestic(w,id,dir,officer(who)),null);};
  if(manual){
   if(id==='town-24')move('military','严舆');
   else if(id==='town-23'){move('technology','周瑜','鲁肃');move('commerce','程秉');}
   else if(name==='xinye-commerce'){move('commerce','马良');move('technology','诸葛亮','庞统');move('agriculture','孙乾');}
   else if(id==='town-29'){move('military','关羽','张飞');move('martial','周仓','赵云');}
   else if(focus){move('commerce','荀彧','郭嘉');move('technology','荀攸');}
   else {move('commerce','郭嘉');move('technology','陈群');}
  }
  assert.deepEqual(roster(),original);
  if(manual&&name==='xinye-spare'){
   move('commerce','马良','伊籍');move('agriculture','诸葛亮','黄月英');move('technology','庞统','徐庶');
   assert.equal(roster().length,original.length+3);
  }
  for(let d=1;d<=60;d++){
   if(w.campaign.phase==='planning'){
    if(d>1&&name==='xuchang-six'){
     // Do not silently replace the vacant farmer with a seventh resident.
     for(const other of w.cities)if(other.owner===faction&&other.id!==id)fillCityAppointments(w,other);
    }else if(d>1)assert.equal(fillFactionAppointments(w).error,undefined);
    if(manual&&name==='wu-rotate'&&d===21){
     const order=requestStrategicOrder(w,{kind:'assign',cityId:id,direction:'commerce',officerIds:[officer('严舆')]},'after');
     assert.ok(order.queued||order.applied,order.error);
    }
    assert.equal(beginExecution(w),null);
    // An idle post can end. Do not let either side borrow a seventh officer.
    if(name==='xuchang-six')assert.ok(roster().every(id=>original.includes(id)));
   }
   assert.ok(advanceCampaignDay(w).dayEnded);
   if(d%10===0)result.turns.push({manual,d,owner:c.owner,staff:roster(),...supportedSoldiers(w,c),gold:c.gold,grain:c.grain,reserve:c.manpower,
    market:c.commerce,barracks:c.barracks,tech:[...c.domestic.techs],progress:c.domestic.research?.progress||0});
  }
  validate(w);
 }
 result.through=60;
 result.summary=result.turns.filter(x=>x.d===60);
}

// End-of-day stocks include deliveries and direct work as well as harvests.
// The denominator keeps every owned town, including those with no staff.
function stores(s,d){
 const cities=s.cities.filter(c=>c.owner!=='neutral'),row={d,cities:cities.length};
 for(const key of ['grain','manpower']){
  const full=[],near=[];
  let room=Infinity;
  for(const c of cities){
   const cap=key==='grain'?grainCapacity(c):ECONOMY_RULES.capacity.manpowerMax;
   room=Math.min(room,cap-c[key]);
   if(c[key]>=cap)full.push(c.id);
   if(c[key]*100>=cap*95)near.push(c.id);
  }
  row[key]={full:full.length,near:near.length,room,...(d%10?{}:{ids:full})};
 }
 result.stores.push(row);
}

// Read saved rolls and settlements, including unsuccessful checks. Never
// re-run the chooser or add a draw to the campaign's random stream.
function observeIncidents(s,d,log){
 const incidents=s.campaign.domestic.incidents;
 for(const [faction,check]of Object.entries(incidents.factionChecks)){
  if(check.day!==d)continue;
  log.checks++;
  if(check.roll<DOMESTIC_INCIDENT_RULES.triggerChance)log.passed++;
  if(check.groupKey)log.selected++;
  if(check.code){
   const rows=incidents.events.filter(e=>e.day===d&&e.participants[0].faction===faction);
   assert.equal(rows.length,1);
   const [e]=rows;
   assert.equal(e.code,check.code);
   assert.ok(e.resources.after.manpower>=e.resources.reserved);
   log.stories.push({d,faction,city:e.cityId,code:e.code,source:e.sourceDirection,direction:e.direction,
    pair:[e.sourceOfficerId,e.otherOfficerId],relation:e.relationship.delta,delta:e.resources.delta});
  }
 }
}
function campaign(){
 const s=newCampaign(seed,name,undefined,{allAI:true});
 const log=result.incidents={checks:0,passed:0,selected:0,stories:[],opportunities:[],losses:[],actions:[]};
 result.stores=[];
 stores(s,0);
 const scouts=new Set(),contracts=new Set(),battles=new Set();
 let sequence=0,signings=0,contacts=0;
 for(let d=1;d<=days&&!s.finished;d++){
  assert.equal(s.campaign.day,d);
  const tick=advanceCampaignDay(s);assert.ok(tick.dayEnded||s.finished);
  observeIncidents(s,d,log);
  result.through=d;
  stores(s,d);
  for(const a of s.campaign.scouting.tasks)scouts.add(a.id);
  for(const a of s.campaign.diplomacy.contracts)if(!a.initial)contracts.add(a.id);
  for(const n of s.campaign.activity.nodes){
   if(n.sequence<=sequence)continue;
   if(n.category==='talent'&&n.phase==='signed')signings++;
   if(n.category!=='domestic')continue;
   const item={d:n.day,city:n.cityId,f:n.faction};
   if(n.phase==='event'&&n.result.opportunity){
    const kind=n.result.opportunity,c=s.cities.find(c=>c.id===n.cityId);
    const event=c?.domestic.opportunities.find(e=>e.kind===kind);
    const post=['master','capture'].includes(kind)?'technology':'agriculture';
    log.opportunities.push({...item,kind,amount:n.result.amount??event?.amount,staffed:jobs(s,c).some(a=>a.direction===post)});
   }
   if(n.phase==='event'&&Number.isFinite(n.result.loss))log.losses.push({...item,kind:n.result.hazard,amount:n.result.amount,loss:n.result.loss,prevented:n.result.prevented});
   if(['harvest','store','master','imitate'].includes(n.key)&&['start','complete','failure'].includes(n.phase))
    log.actions.push({...item,key:n.key,phase:n.phase});
   if(n.phase==='start'&&['hire','persuade'].includes(n.key))contacts++;
   const r=n.result?.reward;
   if(n.phase!=='complete'||!r)continue;
   const entry={day:n.day,id:n.cityId,f:n.faction};
   if(r.kind==='building'&&r.mode==='build')result.projects.push({...entry,building:r.buildingKey});
   if(r.kind==='technology')result.projects.push({...entry,tech:r.technologyId,tier:TECHS[r.technologyId].tier});
  }
  sequence=s.campaign.activity.nextSequence-1;
  const siege=new Set();
  for(const b of s.campaign.battles){
   if(!b.settled&&b.kind==='siege')siege.add(b.cityId);
   if(!b.settled||battles.has(b.id))continue;
   battles.add(b.id);
   const c=s.cities.find(c=>c.id===b.cityId);
   const sides=b.report.stats.map(t=>({f:t.faction,initial:t.initial,loss:t.initial-t.remaining,wounded:t.retainedWounded}));
   result.battles.push({d:b.endedDay,kind:b.kind,name:b.name,sides,bandit:sides.some(t=>t.f==='neutral'),
    ...(c?{city:c.id,owner:c.owner,gold:c.gold,grain:c.grain,men:c.manpower}:{})});
  }
  const cities=s.cities.filter(c=>c.owner!=='neutral');
  for(const c of cities)if(c.hunger||c.payroll.arrears)result.pressure.push({day:d,city:c.name,owner:c.owner,besieged:siege.has(c.id),hunger:c.hunger,arrears:c.payroll.arrears});
  for(const a of s.armies)if(!a.disbanded&&a.hunger)result.pressure.push({day:d,army:a.id,f:a.faction,hunger:a.hunger});
  if(d%10===0){
   result.turns.push({d,...production,cities:cities.length,troops:sum(cities,c=>supportedSoldiers(s,c).troops),
    gold:sumField(cities,'gold'),food:sumField(cities,'grain'),men:sumField(cities,'manpower'),scouts:scouts.size,treaties:contracts.size,contacts,signings});
   production=total();
  }
  if(d%60===0||d===days){
   const {turns,projects}=result,buildings=projects.filter(p=>p.building);
   const lost=(k,a,rows=turns)=>Number((100*(1-sumField(rows,a)/sumField(rows,k))).toFixed(2));
   const early=buildings.filter(p=>p.day<=180);
   result.summary={through:d,foodLoss:lost('grain','received'),reserveLoss:lost('reserve','recruited'),
    lastFood:lost('grain','received',turns.slice(-3)),lastReserve:lost('reserve','recruited',turns.slice(-3)),
    early:early.length,food:early.filter(r=>['farm','granary'].includes(r.building)).length,workshops:early.filter(r=>r.building==='workshop').length,
    advanced:projects.filter(r=>r.tier===2).map(r=>r.tech),battles:result.battles.filter(r=>!r.bandit).length,raids:result.battles.filter(r=>r.bandit).length,
    troops:turns.at(-1)?.troops,pressure:result.pressure.length,scouts:scouts.size,treaties:contracts.size,contacts,signings};
   console.log(name,JSON.stringify(result.summary));save();
  }
 }
 assert.equal(result.through,days);validate(s);
}
if(['opening','balanced'].includes(name))opening();
else if(name==='appointments')appointments();
else if(Object.hasOwn(pairs,name))paired();
else campaign();
result.checked=true;save();console.log(JSON.stringify(result.summary));
