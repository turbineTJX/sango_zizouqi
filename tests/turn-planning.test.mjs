import test from 'node:test';
import assert from 'node:assert/strict';
import {adviceStory,DOMESTIC_INCIDENTS} from '../domestic-incidents.mjs';
import {DIRECTION_STATS} from '../domestic-designs.mjs';
import {advanceCampaignDay,newCampaign,beginExecution,appointGovernor,validateCampaign,serializeCampaign} from './helpers/auto-domestic-campaign.mjs';
import {staffedCampaign} from './helpers/turn-planning.mjs';
import {busyFixture} from './helpers/domestic-orders.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {reinforcementCampaign} from './helpers/reinforcement-campaign.mjs';
import {turnPlan} from '../turn-planning.mjs';
import {turnPlanBadge,turnPlanDirectionMarkup,turnPlanMarkup} from '../turn-plan-view.mjs';
import {orderRisks,orderWarning,interruptionMarkup} from '../strategic-order-view.mjs';
import {campaignOfficers} from '../strategic-roster.mjs';
import {assignDomestic,assignmentFor,dismissDomestic} from '../domestic.mjs';
import {cancelPlayerOrder,executePendingOrder,requestStrategicOrder} from '../strategic-orders.mjs';
import {domesticStaffing} from '../domestic-staffing.mjs';
import {setCityFocus,prepareCityAppointments,factionAppointmentChanges,fillFactionAppointments} from '../faction-affairs.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {syncResourceTotals} from '../city-resources.mjs';

const idleIds=s=>turnPlan(s).idle.map(o=>o.unit.id).sort();
const own=s=>s.campaign.playerFaction;
const reload=s=>validateCampaign(JSON.parse(serializeCampaign(s)));

test('turn controls show just the outstanding counts or a check, with an independent scroll and no zero counters',()=>{
 const pending=newCampaign(19),plan=turnPlan(pending);
 const badge=s=>turnPlanBadge(s,{}),visible=s=>badge(s).replace(/<[^>]+>/g,' ').trim().split(/\s+/).filter(Boolean);
 assert.deepEqual(visible(pending),[String(plan.counts.officers),String(plan.counts.cities)]);
 assert.doesNotMatch(badge(pending),/data-tab="(battles|ready|proposals)"/);
 const ready=staffedCampaign({advance:false});
 assert.deepEqual(visible(ready),[]);assert.match(badge(ready),/data-tab="ready"/);
 const id=plan.idle[0].unit.id;
 pending.campaign.diplomacy.orders.push({faction:own(pending),officerIds:[id]});
 assert.ok(!idleIds(pending).includes(id));
 assert.equal(campaignOfficers(pending).find(o=>o.unit.id===id).availableIdle,false);
});

test('planning lists exactly the idle roster, including city units but excluding real orders, governors and personnel in transit',()=>{
 const s=newCampaign(19),id='dun',home=s.cities.find(c=>c.id==='xuchang');
 assert.ok(home.units.some(u=>u.id===id));assert.ok(idleIds(s).includes(id));
 assert.ok(!idleIds(s).includes(home.governor));
 assert.equal(assignDomestic(s,home.id,'commerce',id),null);
 assert.ok(!idleIds(s).includes(id));
 assert.equal(dismissDomestic(s,id),null);assert.ok(idleIds(s).includes(id));
 const q={kind:'transfer',cityId:home.id,officerIds:[id],target:'chenliu'};
 assert.ok(requestStrategicOrder(s,q).applied);assert.ok(!idleIds(s).includes(id));
 assert.deepEqual(idleIds(s),campaignOfficers(s).filter(r=>r.availableIdle).map(r=>r.unit.id).sort());
 assert.deepEqual(idleIds(reload(s)),idleIds(s));
 const before=serializeCampaign(s);turnPlanMarkup(s,{});turnPlanBadge(s,{});assert.equal(serializeCampaign(s),before);
 assert.equal(beginExecution(s),null);assert.equal(turnPlan(s),null);assert.equal(turnPlanBadge(s,{}),'');
});

test('officer-first directions count queued appointments and reopen the last slot after cancellation',()=>{
 const {s,c,id}=busyFixture();
 const direction='agriculture',cityId=c.id;
 const free=turnPlan(s).idle.filter(o=>o.city.id===cityId);
 const remaining=domesticStaffing(s,cityId,direction).remaining;
 const {unit}=free[remaining-1];
 for(const row of free.slice(0,remaining-1))assert.equal(assignDomestic(s,cityId,direction,row.unit.id),null);
 const command={kind:'assign',cityId,direction,officerIds:[id]};
 assert.ok(requestStrategicOrder(s,command,'after').queued);
 const next=reload(s),candidate={...command,officerIds:[unit.id]};
 const disabled=()=>{
  const before=serializeCampaign(next);
  const view=turnPlanDirectionMarkup(next,cityId,unit);
  const button=view.match(/<button\b[^>]*data-direction="agriculture"[^>]*>/)?.[0];
  assert.ok(button);
  assert.ok(before===serializeCampaign(next));
  return /\bdisabled\b/.test(button);
 };
 assert.ok(disabled());
 assert.ok(requestStrategicOrder(next,candidate).error);
 const order=next.campaign.domestic.orders.find(q=>q.officerIds.includes(id));
 assert.ok(cancelPlayerOrder(next,order.id));
 assert.ok(!disabled());
 assert.ok(requestStrategicOrder(next,candidate).applied);
 assert.equal(assignmentFor(next,unit.id).direction,direction);
 assert.ok(assignmentFor(next,id).action);
});

test('city readiness tracks real gaps independently of the idle count and does not require every direction or a vacant city to be staffed',()=>{
 const s=staffedCampaign({advance:false}),city=s.cities.find(c=>c.id==='chenliu'),id=city.governor;
 assert.equal(turnPlan(s).ready,true);assert.equal(turnPlan(s).proposals.length,0);
 assert.equal(appointGovernor(s,city.id,null),null);
 const plan=turnPlan(s);assert.equal(plan.idle.length,0);assert.equal(plan.counts.cities,1);assert.equal(plan.ready,false);
 assert.equal(appointGovernor(s,city.id,id),null);assert.equal(turnPlan(s).ready,true);
 const fresh=newCampaign(5),other=fresh.cities.find(c=>c.id==='chenliu');
 assert.ok(turnPlan(fresh).cities.find(x=>x.city.id===other.id).needsStaff);
 assert.equal(setCityFocus(fresh,other.id,'balanced'),null);
 assert.equal(turnPlan(fresh).cities.find(x=>x.city.id===other.id).needsStaff,false);
 fieldFromCity(fresh,other.id,{target:'xuchang',ids:other.units.map(u=>u.id)});
 fresh.campaign.idle=fresh.campaign.idle.filter(o=>o.location!==other.id);
 assert.equal(cityPersonnel(fresh,other.id).length,0);
 assert.equal(turnPlan(fresh).cities.find(x=>x.city.id===other.id).pending,false);
});

test('own delegated and deployed battles remain arranged, pending encounters and councils require attention and third-party battles stay out',()=>{
 const {s,r}=reinforcementCampaign({manual:false});
 // Project the same encounter into the individual planning states.
 s.campaign.phase='planning';
 assert.equal(turnPlan(s).counts.battles,0);assert.equal(turnPlan(s).battles.length,1);
 r.control='manual';assert.equal(turnPlan(s).counts.battles,0);
 r.battle.reinforcementCouncil='pending';assert.equal(turnPlan(s).counts.battles,1);
 r.battle.reinforcementCouncil=null;r.battle.deploymentLocked=false;assert.equal(turnPlan(s).counts.battles,1);
 r.awaiting=true;r.control='auto';assert.ok(turnPlan(s).battles[0].awaiting);
 r.settled=true;assert.equal(turnPlan(s).battles.length,0);
 r.settled=false;r.battle.sides.find(x=>x.faction===own(s)).faction='other';assert.equal(turnPlan(s).battles.length,0);
 s.pendingAppointments=[{armyId:s.armies.find(a=>a.faction===own(s)).id,battleId:r.id}];assert.equal(turnPlan(s).counts.battles,1);
});

test('the next real turn can bring an optional reassignment with no idle officer, without changing the state or repeating it after acceptance',()=>{
 const s=staffedCampaign(),before=serializeCampaign(s);
 const plan=turnPlan(s),p=plan.proposals[0];
 assert.ok(plan.ready&&p);assert.equal(plan.counts.officers,0);assert.equal(p.direction,'agriculture');
 assert.match(turnPlanBadge(s,{}),/data-tab="ready".*data-tab="proposals"/);
 assert.equal(new Set(plan.proposals.map(p=>p.city.id)).size,plan.proposals.length);
 const keys=x=>turnPlan(x).proposals.map(p=>p.key);
 assert.deepEqual(keys(reload(s)),keys(s));assert.deepEqual(keys(intelligenceWorld(s)),keys(s));
 const keep={keptProposals:new Set([p.key])};
 assert.ok(!turnPlan(s,keep).proposals.some(x=>x.key===p.key));assert.equal(turnPlan(s,keep).ready,true);
 assert.equal(serializeCampaign(s),before);
 const command={kind:'assign',cityId:p.city.id,officerIds:[p.unit.id],direction:p.direction};
 assert.ok(orderRisks(s,command).some(([name])=>name===p.unit.name));
 assert.ok(requestStrategicOrder(s,command,'now').applied);assert.equal(assignmentFor(s,p.unit.id).direction,p.direction);
 assert.ok(!keys(s).includes(p.key));assert.equal(turnPlan(reload(s)).ready,true);
});

test('proposed changes respect work, later orders and the wait choice, preserving paid progress and the original save on cancellation',()=>{
 const {s,c,id}=busyFixture();c.grain=3000;syncResourceTotals(s);
 const row=turnPlan(s).cities.find(x=>x.city.id===c.id);
 let i=0;
 for(const {unit} of row.free)assert.equal(assignDomestic(s,c.id,['commerce','military','martial','technology','talent'][i++%5],unit.id),null);
 const p=turnPlan(s).proposals.find(x=>x.unit.id===id);assert.ok(p?.from.action);
 s.campaign.domestic.incidents.enabled=true;
 for(let seed=1;seed<100;seed++){
  s.seed=seed;if(turnPlan(s).proposals.find(x=>x.key===p.key)?.adviceCode)break;
 }
 const code=turnPlan(s).proposals.find(x=>x.key===p.key).adviceCode;assert.ok(code);
 const work=structuredClone(p.from.action),before=serializeCampaign(s);
 const command={kind:'assign',cityId:c.id,officerIds:[id],direction:p.direction,adviceKey:p.key};
 const {confirmation}=requestStrategicOrder(s,command);
 assert.equal(confirmation.work[0].cost,work.cost);
 assert.ok(interruptionMarkup(s,confirmation).includes(String(work.cost)));
 assert.equal(serializeCampaign(s),before);
 const immediate=reload(s);
 assert.ok(requestStrategicOrder(immediate,confirmation.command,'now').applied);
 assert.equal(assignmentFor(immediate,id).direction,p.direction);
 assert.equal(assignmentFor(reload(immediate),id).adviceCode,undefined);
 assert.ok(requestStrategicOrder(s,confirmation.command,'after').queued);
 assert.equal(reload(s).campaign.domestic.orders.find(q=>q.officerIds.includes(id)).adviceCode,code);
 const waited=reload(s);
 assert.equal(beginExecution(waited),null);
 for(let day=0;day<60&&assignmentFor(waited,id).direction!==p.direction;day++){
  if(waited.campaign.phase==='planning')assert.equal(beginExecution(waited),null);
  advanceCampaignDay(waited);
 }
 assert.equal(assignmentFor(waited,id).direction,p.direction);
 assert.equal(assignmentFor(waited,id).adviceCode,code);
 const rushed=reload(s),order=rushed.campaign.domestic.orders.find(q=>q.officerIds.includes(id));
 assert.ok(executePendingOrder(rushed,order.id).applied);
 assert.equal(assignmentFor(rushed,id).direction,p.direction);
 assert.equal(assignmentFor(reload(rushed),id).adviceCode,undefined);
 assert.deepEqual(assignmentFor(s,id).action,work);
 const copy=reload(s);assert.ok(!idleIds(copy).includes(id));assert.ok(!turnPlan(copy).proposals.some(x=>x.unit.id===id));
 const replacement={...command,direction:'commerce'};
 assert.ok(orderRisks(copy,replacement).length>=2);
 assert.equal(requestStrategicOrder(copy,replacement).confirmation.replacing.length,1);
});

test('changing a waiting appointment and displacing automatic staff are both visible before committing, while a compatible dual role is allowed',()=>{
 const s=newCampaign(506,'guandu-200'),cityId='xuchang',c=s.cities.find(c=>c.id===cityId);
 const cmd={kind:'assign',cityId,direction:'commerce',officerIds:[c.governor]};
 assert.equal(orderWarning(s,cmd),'');assert.equal(assignDomestic(s,cityId,cmd.direction,c.governor),null);
 assert.ok(orderWarning(s,{...cmd,direction:'talent'}));assert.equal(orderWarning(s,cmd),'');
 assert.equal(orderRisks(s,{...cmd,kind:'scout'}).length,2);
 assert.ok(orderWarning(s,{...cmd,kind:'diplomacy'}));
 assert.ok(orderWarning(s,{...cmd,kind:'governor',officerIds:['dun']}));
 assert.equal(setCityFocus(s,cityId,'military'),null);prepareCityAppointments(s);
 const first=s.campaign.domestic.assignments.find(a=>a.cityId===cityId&&a.direction==='military');
 const changed={...cmd,direction:'military'},before=serializeCampaign(s);
 assert.ok(orderRisks(s,changed).length>1);assert.equal(serializeCampaign(s),before);
 assert.ok(requestStrategicOrder(s,changed).applied);assert.equal(assignmentFor(s,first.officerId),undefined);
 assert.ok(assignmentFor(s,c.governor));assert.ok(c.governor);
});

test('unified appointment preview only lists automatic posts actually replaced, with no simulation changes',()=>{
 const s=newCampaign(203,'guandu-200');
 setCityFocus(s,'xuchang','technology');prepareCityAppointments(s);
 setCityFocus(s,'xuchang','military');
 const old=structuredClone(s.campaign.domestic.assignments),raw=serializeCampaign(s);
 const rows=factionAppointmentChanges(s);assert.equal(serializeCampaign(s),raw);assert.ok(rows.length);
 fillFactionAppointments(s);
 const changed=old.filter(a=>assignmentFor(s,a.officerId)?.direction!==a.direction);
 assert.deepEqual(new Set(rows.map(r=>r.officerId)),new Set(changed.map(a=>a.officerId)));
 for(const row of rows)assert.equal(row.to,assignmentFor(s,row.officerId)?.direction);
});

test('no proposals or planning controls for observers, finished games or hidden rivals',()=>{
 const s=newCampaign(220,'guandu-200');
 const view=turnPlan(s);assert.ok(view.cities.every(x=>x.city.owner===own(s)));
 assert.deepEqual(idleIds(s),idleIds(intelligenceWorld(s)));
 s.campaign.allAI=true;assert.equal(turnPlan(s),null);
 s.campaign.allAI=false;s.finished=true;assert.equal(turnPlan(s),null);
});

test('advice fixes good, bad or quiet before acceptance and settles only during actual execution',()=>{
 const base=staffedCampaign();base.campaign.domestic.incidents.enabled=true;
 for(const [seed,code] of [[2,'protectHarvest'],[3,'bullyRecruits'],[4,null]]){
  const s=structuredClone(base);s.seed=seed;
  const before=serializeCampaign(s),p=turnPlan(s).proposals[0];
  assert.equal(p.adviceCode,code);assert.equal(turnPlan(reload(s)).proposals[0].adviceCode,code);
  assert.equal(serializeCampaign(s),before);
  const command={kind:'assign',cityId:p.city.id,officerIds:[p.unit.id],direction:p.direction};
  const manual=structuredClone(s);assert.ok(requestStrategicOrder(manual,command,'now').applied);
  assert.equal(assignmentFor(manual,p.unit.id).adviceCode,undefined);
  assert.ok(requestStrategicOrder(s,{...command,adviceKey:p.key},'now').applied);
  assert.equal(s.campaign.domestic.incidents.events.length,0);
  const copy=reload(s);copy.campaign.domestic.loyalty[p.unit.id]=50;
  assert.equal(beginExecution(copy),null);advanceCampaignDay(copy);
  const events=x=>x.campaign.domestic.incidents.events.filter(r=>r.advice);
  assert.deepEqual(events(copy).map(r=>r.code),code?[code]:[]);
  if(code)assert.equal(events(copy)[0].sourceOfficerId,p.unit.id);
  const next=reload(copy);advanceCampaignDay(next);assert.deepEqual(events(next),events(copy));
 }
});

test('ability and loyalty independently improve the share of favorable advice without drawing world RNG',()=>{
 const s=staffedCampaign(),p=turnPlan(s).proposals[0];s.campaign.domestic.incidents.enabled=true;
 function favorable(ability,loyalty){
  const u={...p.unit,[DIRECTION_STATS[p.direction]]:ability};s.campaign.domestic.loyalty[u.id]=loyalty;
  let good=0;
  for(let seed=1;seed<=1000;seed++){
   s.seed=seed;const code=adviceStory(s,p.city,u,p.direction);
   if(DOMESTIC_INCIDENTS[code]?.story.amount>0)good++;
  }
  return good;
 }
 const low=favorable(20,20);
 assert.ok(favorable(90,20)>low);assert.ok(favorable(20,90)>low);
});

test('two cities roll independently but double hits spend just one faction incident',()=>{
 const s=staffedCampaign();s.campaign.domestic.incidents.enabled=true;
 const ps=turnPlan(s).proposals;assert.equal(ps.length,2);
 let either=0,both=0;
 for(let seed=1;seed<=10000;seed++){
  s.seed=seed;const codes=ps.map(p=>adviceStory(s,p.city,p.unit,p.direction));
  if(codes.some(Boolean))either++;
  if(codes.every(Boolean))both++;
 }
 assert.ok(either>4900&&either<5300);assert.ok(both>800&&both<1000);
 s.seed=1;
 for(const p of turnPlan(s).proposals){
  assert.ok(p.adviceCode);
  assert.ok(requestStrategicOrder(s,{kind:'assign',cityId:p.city.id,direction:p.direction,officerIds:[p.unit.id],adviceKey:p.key},'now').applied);
 }
 const copy=reload(s);assert.equal(beginExecution(copy),null);advanceCampaignDay(copy);
 const reports=x=>x.campaign.domestic.incidents.events.filter(r=>r.participants[0].faction===own(x));
 const events=reports(copy);assert.equal(events.length,1);assert.ok(events[0].advice);
 assert.equal(events[0].cityId,ps[0].city.id);
 const next=reload(copy);advanceCampaignDay(next);assert.deepEqual(reports(next),events);
});
