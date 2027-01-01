import {isRoutineMerit} from './journal-record.mjs';
import {observeBanditCamps,knownBanditCamps} from './bandit-state.mjs';
import {validGeneratedOfficer} from './generated-officers.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {mapNode} from './map-node-data.mjs';
import {BUILDING_DESIGNS} from './data/design/buildings.mjs';
import {cityVisionRadius} from './city-technology.mjs';
import {roadDistance,roadCost} from './road-metrics.mjs';
import {travelPosition} from './road-geometry.mjs';
import {inheritRoadQueries} from './road-network.mjs';
import {inheritMetropolitanTopology} from './metropolitan-areas.mjs';
import {MOVEMENT_RULES} from './data/design/movement-rules.mjs';
import {playerFaction} from './player-faction.mjs';
import {NATIONAL_FACTIONS as FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {scoutAssignments,scoutVisionProxy} from './scouting-state.mjs';
import {activityByFaction,activityByDay} from './activity-query-index.mjs';
import {metropolitanRegions,regionContains} from './metropolitan-region-data.mjs';
import {regionalWatchtower} from './regional-watchtower.mjs';
import {cityReportData,reportedCityMilitary} from './city-military.mjs';

const perspective=Symbol('intelligence perspective');
const origin=Symbol('intelligence origin');
const observationSignatures=new WeakMap();
const queryScopes=new WeakMap();
export const armyReportLimit=200;
const chronicleLimit=300;
// If today's events filled a chronicle, a repeated observation can reinsert
// an event that was just evicted. Such days still need each individual step.
export function hasFullDayChronicle(s){
 return Object.values(s.campaign.vision?.factions||{}).some(r=>r.chronicle.length===chronicleLimit&&r.chronicle.at(-1).day===s.campaign.day);
}

// Retain observations independently of the hidden, current army roster.
export function excessArmyReports(reports){
 if(reports.length<=armyReportLimit)return [];
 const newestFirst=(a,b)=>b.day-a.day||Number(b.data.id.slice(1))-Number(a.data.id.slice(1));
 return reports.slice().sort(newestFirst).slice(armyReportLimit);
}
function trimArmyMemory(armies){
 for(const report of excessArmyReports(Object.values(armies)))delete armies[report.data.id];
}
// Sharing is limited to one synchronous, read-only evaluation. Never retain a
// projected world across an appointment, payment, movement or observation.
export function withIntelligenceQueries(s,evaluate){
 s=s[origin]||s;if(queryScopes.has(s))return evaluate();
 queryScopes.set(s,{sources:new Map(),views:new Map(),supplyViews:new Map(),blockadeViews:new Map(),armies:new Map(),armyFacts:new WeakMap(),unknown:new Map(),areas:null});
 try{return evaluate();}finally{queryScopes.delete(s);}
}
const clone=x=>structuredClone(x);
export const visionEnabled=s=>!!s.campaign?.vision;
export const isIntelligenceView=s=>!!s[origin];
export function visionPosition(s,o){
 return o.travel?travelPosition(s,o):mapNode(s,o.location);
}
export function missionVisionProxy(s,u){
 const m=u.mission,to=m.route[0];
 return {location:m.location,travel:to?{from:m.location,to,progress:roadDistance(s,m.location,to)*m.progress/roadCost(s,m.location,to)}:null};
}
export function armyVisionRadius(a){
 const intellect=Math.max(0,...a.units.filter(u=>u.id===a.leader||u.id===a.advisor).map(u=>u.intellect));
 return MOVEMENT_RULES.vision.army+intellect*MOVEMENT_RULES.vision.armyIntellectPerPoint;
}
// Spotting a column in the open is easier than inspecting a garrison.
export const cityDetailRadius=radius=>Math.round(radius*MOVEMENT_RULES.vision.cityDetailFactor);
const sightAreas=new WeakMap();
function sightRegionsByCity(s){
 if(!s.campaign.scenarioId)return new Map();
 const regions=metropolitanRegions(s);
 if(sightAreas.has(regions))return sightAreas.get(regions);
 const areas=new Map();
 for(const region of regions){
  if(!areas.has(region.ownerId))areas.set(region.ownerId,[]);
  areas.get(region.ownerId).push(region);
 }
 sightAreas.set(regions,areas);
 return areas;
}
// Road sight reveals the field. A settlement, its occupants and its camp
// require a visit to that node. Older trail records can end on the incoming leg.
export function scoutSight(s,proxy,spot=visionPosition(s,proxy)){
 const {location,travel}=proxy;
 const siteId=!travel?.progress?location:travel.progress===roadDistance(s,travel.from,travel.to)?travel.to:null;
 return {...spot,kind:'scout',radius:spot.expiresDay?MOVEMENT_RULES.vision.scoutTrail:MOVEMENT_RULES.vision.scout,siteId,object:proxy};
}
export function visionSources(s,faction=playerFaction(s)){
 return collectVisionSources(s,faction,null);
}
function collectVisionSources(s,faction,areas){
 s=s[origin]||s;const scope=queryScopes.get(s);if(scope?.sources.has(faction))return scope.sources.get(faction);
 const rules=MOVEMENT_RULES.vision,sources=[];
 areas??=scope?.areas||sightRegionsByCity(s);
 if(scope)scope.areas=areas;
 for(const c of s.cities)if(c.owner===faction){
  const tower=regionalWatchtower(c);
  sources.push({...c,radius:tower?rules.city:cityVisionRadius(c,rules.city),kind:'city',regions:areas.get(c.id)?.slice()||[]});
  if(tower?.radius)sources.push({...tower,kind:'watchtower',object:{location:c.id}});
 }
 for(const a of s.armies)if(a.faction===faction&&!a.disbanded&&a.units.some(u=>u.troops>0))sources.push({...visionPosition(s,a),radius:armyVisionRadius(a),kind:'army',object:a});
 for(const t of scoutAssignments(s))if(t.faction===faction&&!t.paused&&t.lastDay>0){const proxy=scoutVisionProxy(s,t);sources.push(scoutSight(s,proxy));}
 for(const v of s.campaign.vision?.factions[faction]?.scouted||[])if(v.expiresDay>s.campaign.day)sources.push(scoutSight(s,{location:v.location,travel:v.travel},v));
 scope?.sources.set(faction,sources);return sources;
}
export function sourceContains(v,p){
 if(v.kind==='scout'&&p.id&&(p.kind||p.units)&&v.siteId!==p.id)return false;
 const dx=p.x-v.x,dy=p.y-v.y;
 const radius=(v.kind==='army'||v.kind==='city')&&p.id&&(p.kind==='city'||p.units)?cityDetailRadius(v.radius):v.radius;
 if(Math.abs(dx)<=radius&&Math.abs(dy)<=radius&&Math.hypot(dx,dy)<=radius)return true;
 if(v.regions)for(const region of v.regions)if(regionContains(region,p))return true;
 return false;
}
export function pointVisible(s,point,faction=playerFaction(s),sources=null){
 if(!visionEnabled(s))return true;
 return !!point&&(sources||visionSources(s,faction)).some(v=>sourceContains(v,point));
}
export function directPointVisible(s,point,faction=playerFaction(s)){
 if(!visionEnabled(s))return true;return !!point&&visionSources(s,faction).some(v=>v.kind!=='scout'&&sourceContains(v,point));
}
export function cityVisible(s,id,faction=playerFaction(s),sources=null){return pointVisible(s,mapNode(s[origin]||s,id),faction,sources);}
export function armyVisible(s,a,faction=playerFaction(s),sources=null){
 return !a.disbanded&&(a.faction===faction||pointVisible(s,visionPosition(s[origin]||s,a),faction,sources));
}
export function battleVisible(s,r,faction=playerFaction(s),sources=null){
 return !visionEnabled(s)||r.battle?.sides.some(x=>x.faction===faction)||pointVisible(s,r.point,faction,sources);
}
const newVisionRecord=chronicle=>({cities:{},dispatches:{},armies:{},towers:{},scouted:[],nextSightId:1,battles:[],chronicle});
export function registerIndependentVision(s,faction,parent){
 const vision=s.campaign.vision.factions;
 const record=vision[faction]=newVisionRecord([]);
 // The founder remembers political boundaries, never other garrisons or orders.
 for(const c of s.cities)record.cities[c.id]={day:null,owner:vision[parent].cities[c.id].owner,data:null};
}
export function initializeVision(s){
 const factions=[...new Set(s.cities.map(c=>c.owner).filter(f=>f!=='neutral'))];
 s.campaign.vision={version:3,explored:'national',factions:Object.fromEntries(factions.map(f=>[f,newVisionRecord(clone(s.logs))]))};
 // Geography and the opening political map are common knowledge; garrisons are not.
 for(const record of Object.values(s.campaign.vision.factions))for(const c of s.cities)record.cities[c.id]={day:null,owner:c.owner,data:null};
 updateVision(s);
}
// A fixed city's sight over other settlement locations depends only on
// public geometry and its current radius. Never cache the controlling
// faction, mobile observers, tower positions or the resulting reports.
const citySightByArea=new WeakMap();
function visibleSettlements(s,sources,areas){
 // Mixed point fixtures can lack a garrison and use a different
 // detail radius. Only index the normal settlement topology.
 if(!s.campaign.scenarioId||s.cities.some(c=>!c.units))
  return new Set(s.cities.filter(c=>sources.some(v=>sourceContains(v,c))).map(c=>c.id));
 let index=citySightByArea.get(areas);
 if(!index){
  index=new Map();
  citySightByArea.set(areas,index);
 }
 const seen=new Set();
 for(const source of sources){
  if(source.kind!=='city'){
   for(const c of s.cities)if(!seen.has(c.id)&&sourceContains(source,c))seen.add(c.id);
   continue;
  }
  let entry=index.get(source.id);
  if(!entry||entry.radius!==source.radius){
   const ids=s.cities.filter(c=>sourceContains(source,c)).map(c=>c.id);
   index.set(source.id,entry={radius:source.radius,ids});
  }
  for(const id of entry.ids)seen.add(id);
 }
 return seen;
}
export function updateVision(s){
 const vision=s.campaign.vision;if(!vision)return;
 const today=activityByDay(s.campaign.activity?.nodes||[],s.campaign.day);
 const observedCities=new Map(),areas=sightRegionsByCity(s),towers=s.cities.map(regionalWatchtower);
 for(const [f,record]of Object.entries(vision.factions)){
  record.scouted=record.scouted.filter(v=>v.expiresDay>s.campaign.day);
  const sources=collectVisionSources(s,f,areas),visible=p=>pointVisible(s,p,f,sources),sight=visibleSettlements(s,sources,areas);
  observeBanditCamps(s,f,p=>sources.some(v=>['army','scout'].includes(v.kind)&&sourceContains(v,p)));
  for(const [index,c] of s.cities.entries()){const tower=towers[index];if(tower&&(c.owner===f||visible(tower)))record.towers[c.id]={day:s.campaign.day,data:clone(tower)};
   else if(record.towers?.[c.id]?.data.owner===f)record.towers[c.id]={day:s.campaign.day,data:{...record.towers[c.id].data,owner:c.owner}};
  }
  for(const c of s.cities)if(c.owner===f||sight.has(c.id)){
   sight.add(c.id);
   delete record.dispatches[c.id];
   let observed=observedCities.get(c.id);
   if(!observed){const data=cityReportData(s,c);observed={data,signature:JSON.stringify([s.campaign.day,data])};observedCities.set(c.id,observed);}
   if(observationSignatures.get(record.cities[c.id])===observed.signature)continue;
   const report={day:s.campaign.day,owner:c.owner,data:clone(observed.data)};
   record.cities[c.id]=report;observationSignatures.set(report,observed.signature);
  }
  else if(record.cities[c.id]?.owner===f){
   // Losing our own city confirms the new owner without observing its new garrison.
   const old=record.cities[c.id];
   record.cities[c.id]={...old,owner:c.owner,data:old.data?{...old.data,owner:c.owner,observedOwner:f}:null};
  }
  for(const a of s.armies)if(!a.disbanded&&a.faction!==f&&visible(visionPosition(s,a)))record.armies[a.id]={day:s.campaign.day,receivedDay:s.campaign.day,data:armyObservation(s,a)};
  trimArmyMemory(record.armies);
  // A glimpse of a foreign battle does not reveal its later, unseen outcome.
  for(const r of s.campaign.battles)if((r.battle.sides.some(x=>x.faction===f)||r.settled&&visible(r.point))&&!record.battles.includes(r.id))record.battles.push(r.id);
  record.battles=record.battles.filter(id=>s.campaign.battles.some(r=>r.id===id)||s.campaign.archive?.some(r=>r.id===id));
  const known=new Set(record.chronicle.map(l=>l.sourceId)),unseen=new Set();
  for(const n of today){
   if(known.has(n.sourceId))continue;
   if(n.faction!==f){
    if(!n.cityId||n.result?.submission||n.phase==='revolt-warning'||n.phase.startsWith('SCOUT'))continue;
    if(unseen.has(n.cityId))continue;
    if(!sight.has(n.cityId)){
     if(!visible(mapNode(s,n.cityId))){unseen.add(n.cityId);continue;}
     sight.add(n.cityId);
    }
    // Each side has its own receipt. A third party with sight sees only the capture.
    if(n.category==='occupation'&&(n.phase==='lost'||n.result.previous===f))continue;
   }
   record.chronicle.unshift({day:n.day,routineMerit:isRoutineMerit(n),turn:Math.floor((n.day-1)/10)+1,type:n.category==='battle'?'war':'event',text:n.text,sourceId:n.sourceId});known.add(n.sourceId);
  }
  if(record.chronicle.length>chronicleLimit)record.chronicle.length=chronicleLimit;
 }
}
// An exchanged dispatch is a remembered troop count, never a sight source,
// a city snapshot, or authority to inspect a named officer.
export function dispatchOffers(s,faction,enemy){
 const reports=s.campaign.vision?.factions[faction]?.cities||{};
 return Object.values(reports).filter(r=>r.owner===enemy&&r.data&&!r.data.observedOwner&&r.day>=s.campaign.day-60)
  .map(r=>({from:faction,owner:enemy,cityId:r.data.id,day:r.day,troops:reportedCityMilitary(r.data).troops}))
  .sort((a,b)=>b.day-a.day||b.troops-a.troops||a.cityId.localeCompare(b.cityId));
}
export function receivedDispatch(s,id,faction=playerFaction(s)){
 const base=s[origin]||s,record=base.campaign.vision?.factions[faction],note=record?.dispatches[id];
 if(!note||note.day<=record.cities[id].day||cityVisible(base,id,faction))return null;
 return note;
}
export function exchangeDispatches(s,clauses){
 // Both sides must gain information. Decide both deliveries before writing either.
 const deliveries=clauses.map(c=>{
  const receiver=s.campaign.vision.factions[c.to];
  const offers=dispatchOffers(s,c.from,c.enemy).filter(r=>r.day>Math.max(receiver.cities[r.cityId].day,receiver.dispatches[r.cityId]?.day||0)&&!cityVisible(s,r.cityId,c.to));
  return {to:c.to,notes:offers.slice(0,3)};
 });
 if(deliveries.length!==2||deliveries.some(x=>!x.notes.length))return null;
 for(const {to,notes} of deliveries)for(const note of notes)s.campaign.vision.factions[to].dispatches[note.cityId]={...note,receivedDay:s.campaign.day};
 return deliveries;
}
export function dispatchText(s,note){
 return FACTIONS[note.from].name+'转报 · '+campaignDate(s,{day:note.day})+' '+mapNode(s,note.cityId).name+'驻兵约'+note.troops+'人';
}
export function cityIntelligence(s,id,faction=playerFaction(s)){
 const base=s[origin]||s,c=mapNode(base,id),live=cityVisible(base,id,faction),record=base.campaign.vision?.factions[faction]?.cities[id];
 return {visible:live,day:live?base.campaign.day:record?.day??null,owner:live?c?.owner:record?.owner||'neutral',data:live?c:record?.data??null};
}
export function intelligenceLabel(s,id){const i=cityIntelligence(s,id);if(i.visible){const base=s[origin]||s,p=mapNode(base,id),until=Math.max(0,...visionSources(base,playerFaction(s)).filter(v=>v.kind==='scout'&&v.expiresDay&&sourceContains(v,p)).map(v=>v.expiresDay));return !directPointVisible(base,p)&&until>base.campaign.day?`当前视野 · 侦察视野剩余 ${until-base.campaign.day} 天`:'当前视野';}const note=receivedDispatch(s,id);if(note)return dispatchText(s,note)+' · 无当前视野';return i.day===null?'尚未侦察':`${campaignDate(s,{day:i.day})}情报 · 已失去视野`;}
function observeArmyCasualties(s,a,units){
 const battle=s.campaign.battles.find(r=>!r.settled&&r.armyIds.includes(a.id));
 if(!battle)return;
 const fighting=battle.battle.sides.flatMap(side=>side.units).filter(u=>u.armyId===a.id);
 for(const unit of units){const live=fighting.find(u=>u.id===unit.id);if(live)unit.troops=live.hp;}
 return battle;
}
export function armyObservation(s,a){
 const data=clone(a);
 const battle=observeArmyCasualties(s,a,data.units);
 delete data.banditTarget;
 const moving=a.travel&&a.route.length&&!battle&&a.cooldownDay<=s.campaign.day;
 return {...data,route:[],target:null,supplyLine:null,task:moving?'行军中':'驻扎'};
}
export function armyIntelligence(s,id,faction=playerFaction(s)){
 const base=s[origin]||s,a=base.armies.find(a=>a.id===id),live=a&&armyVisible(base,a,faction);
 return live?{day:base.campaign.day,receivedDay:base.campaign.day,data:a.faction===faction?a:armyObservation(base,a)}:base.campaign.vision?.factions[faction]?.armies[id]||null;
}
const hiddenFields=['gold','grain','manpower','wounded',...Object.keys(BUILDING_DESIGNS),'order','hunger','garrison'];
function unknownCity(c,owner,scope=null){
 const key=c.id+':'+owner;if(scope?.unknown.has(key))return scope.unknown.get(key);
 const data={...c,owner,units:[],observedArmies:[],governor:null,project:null,domestic:null,buildings:null,payroll:null};
 delete data.pendingArmyGrain;
 for(const key of hiddenFields)data[key]=null;
 scope?.unknown.set(key,data);return data;
}
function projectedCity(s,c,faction,visible,scope){
 if(c.owner===faction||visible)return c;
 const i=s.campaign.vision.factions[faction]?.cities[c.id];return i?.data||unknownCity(c,i?.owner||'neutral',scope);
}
// The same city value as intelligenceWorld, without projecting other cities,
// armies, personnel or history. Views remain read-only and never persist here.
export function cityObservation(s,id,faction=playerFaction(s)){
 if(!visionEnabled(s)||s[perspective]===faction)return mapNode(s,id);
 s=s[origin]||s;const c=mapNode(s,id);
 if(!c||!s.cities.includes(c))return c;
 return projectedCity(s,c,faction,c.owner===faction||cityVisible(s,id,faction),queryScopes.get(s));
}
function observedBattle(s,r,faction){
 if(r.battle.sides.some(x=>x.faction===faction))return r;
 // Foreign battles expose the present observation, not earlier unseen days.
 const battle={...r.battle,logs:[],moments:[]};
 return {...r,battle,replay:undefined,templates:{},snapshots:[{day:s.campaign.day,tick:battle.tick,data:battle}],report:r.report?{reason:r.report.reason,winner:r.report.winner,growth:[],stats:[]}:null};
}
function observedBattles(s,faction,sources){return s.campaign.battles.filter(r=>battleVisible(s,r,faction,sources)).map(r=>observedBattle(s,r,faction));}
// The army projection is also used by read-only threat assessments. Preserve
// the caller's perspective without building unrelated city and history views.
export function observedArmies(s,faction=playerFaction(s)){
 if(!visionEnabled(s)||s[perspective]===faction)return s.armies;
 s=s[origin]||s;if(!s.armies.length)return s.armies;
 const scope=queryScopes.get(s);if(scope?.armies.has(faction))return scope.armies.get(faction);
 const sources=visionSources(s,faction);
 const result=s.armies.filter(a=>armyVisible(s,a,faction,sources)).map(a=>{
  if(a.faction===faction)return a;
  if(scope?.armyFacts.has(a))return scope.armyFacts.get(a);
  // Observers see the same present facts only after passing their own visibility check.
  const observed=armyObservation(s,a);
  scope?.armyFacts.set(a,observed);return observed;
 });
 scope?.armies.set(faction,result);return result;
}
// Depot routing reads geography, legal city/army observations, battles and
// passage permissions. It never needs a personnel directory or work history.
// Keep this contract narrow; it is not a world for decisions or execution.
export function supplyRoutingWorld(s,faction,{blockadesOnly=false}={}){
 if(!visionEnabled(s)||s[perspective]===faction)return s;
 return withIntelligenceQueries(s,()=>readSupplyRoutingWorld(s,faction,blockadesOnly));
}
function observedBlockades(s,faction,sources,scope){
 if(scope.armies.has(faction))return scope.armies.get(faction);
 return s.armies.filter(a=>armyVisible(s,a,faction,sources)).map(a=>{
  if(a.faction===faction)return a;
  if(scope.armyFacts.has(a))return scope.armyFacts.get(a);
  const units=a.units.map(u=>({id:u.id,troops:u.troops}));
  observeArmyCasualties(s,a,units);
  return {id:a.id,faction:a.faction,disbanded:a.disbanded,location:a.location,travel:a.travel,units};
 });
}
function readSupplyRoutingWorld(s,faction,blockadesOnly){
 const base=s[origin]||s,scope=queryScopes.get(base);
 const cache=blockadesOnly?scope.blockadeViews:scope.supplyViews;
 if(cache.has(faction))return cache.get(faction);
 // Routing and personnel queries can use the same city reports, but the
 // lighter blockade projection must never stand in for a combat roster.
 const prior=scope.views.get(faction)||scope.supplyViews.get(faction)||scope.blockadeViews.get(faction);
 const sources=visionSources(base,faction),result={
  cities:prior?.cities??base.cities.map(c=>projectedCity(base,c,faction,c.owner===faction||pointVisible(base,c,faction,sources),scope)),
  armies:blockadesOnly?observedBlockades(base,faction,sources,scope):observedArmies(s,faction),
  roads:base.roads,junctions:base.junctions,roadSegments:base.roadSegments,
  campaign:{day:base.campaign.day,scenarioId:base.campaign.scenarioId,playerFaction:faction,
   battles:prior?.campaign.battles??observedBattles(base,faction,sources),diplomacy:base.campaign.diplomacy}
 };
 inheritRoadQueries(base,result);inheritMetropolitanTopology(base,result);cache.set(faction,result);return result;
}
// All UI consumers use this read-only projection; never pass it to a mutation.
export function intelligenceWorld(s,faction=playerFaction(s)){
 if(!visionEnabled(s)||s[perspective]===faction)return s;
 s=s[origin]||s;const scope=queryScopes.get(s);if(scope?.views.has(faction))return scope.views.get(faction);
 const record=s.campaign.vision.factions[faction],sources=visionSources(s,faction),visibleCities=visibleSettlements(s,sources,scope?.areas||sightRegionsByCity(s));
 const cities=s.cities.map(c=>projectedCity(s,c,faction,visibleCities.has(c.id),scope));
 const armies=observedArmies(s,faction);
 const idle=s.campaign.idle.filter(o=>o.faction===faction||!o.unit.mission&&!o.destination&&!o.retreating&&visibleCities.has(o.location));
 const ownIds=new Set([...s.cities.filter(c=>c.owner===faction).flatMap(c=>c.units),...s.armies.filter(a=>a.faction===faction).flatMap(a=>a.units),...s.campaign.idle.filter(o=>o.faction===faction).map(o=>o.unit)].map(u=>u.id));
 // Officer details are live sight, never a dated personnel report. Hidden city
 // snapshots may retain aggregate garrison facts, but cannot reveal loyalty.
 const knownLoyaltyIds=new Set([...ownIds,...s.cities.filter(c=>visibleCities.has(c.id)).flatMap(c=>c.units.filter(u=>!u.mission)).map(u=>u.id),...idle.map(o=>o.unit.id),...armies.flatMap(a=>a.units).map(u=>u.id),...s.campaign.domestic.people.filter(p=>p.status==='CAPTIVE'&&p.fate?.captor===faction).map(p=>p.id)]);
 const activity=s.campaign.activity;
 // Most strategy queries only inspect cities and armies. Defer the potentially
 // large factual list until requested, retaining this projection's boundary.
 const activityNodes=activity?.nodes,throughSequence=activityNodes?.at(-1)?.sequence??0;
 let projectedNodes;
 const projectedActivity=activity?{...activity,meritTotals:{[faction]:activity.meritTotals[faction]||{}},records:Object.fromEntries(Object.entries(activity.records).filter(([id])=>ownIds.has(id))),
  get nodes(){return projectedNodes??=activityByFaction(activityNodes,faction,throughSequence);},
  set nodes(value){projectedNodes=value;}}:activity;
 // Current sight may reveal an appointment. Debts, loyalty losses and a
 // hidden officer's recent change of service must stay private.
 const visibleTerms={};
 const remember=(id,employer)=>{
  const r=s.campaign.stipends?.[id];
  if(!ownIds.has(id)&&r&&r.faction===employer)visibleTerms[id]={grade:r.grade,since:r.since};
 };
 for(const o of idle)remember(o.unit.id,o.faction);
 for(const c of s.cities)if(visibleCities.has(c.id))for(const u of c.units)if(!u.mission)remember(u.id,c.owner);
 for(const a of armies)for(const u of a.units)remember(u.id,a.faction);
 const campaign={...s.campaign,court:{rulers:{...s.campaign.court?.rulers},losses:{},accessions:{...s.campaign.court?.accessions}},visibleTerms,districts:s.campaign.districts.filter(d=>d.faction===faction&&ownIds.has(d.id)),stipends:Object.fromEntries(Object.entries(s.campaign.stipends||{}).filter(([id,r])=>r.faction===faction&&ownIds.has(id))),bandits:s.campaign.bandits?{version:s.campaign.bandits.version,camps:knownBanditCamps(s,faction),observations:{[faction]:s.campaign.bandits.observations[faction]||{}}}:undefined,playerFaction:faction,idle,scouting:{...s.campaign.scouting,tasks:scoutAssignments(s).filter(t=>t.faction===faction)},battles:observedBattles(s,faction,sources),archive:(s.campaign.archive||[]).filter(r=>record?.battles.includes(r.id)),
  personnelEvents:s.campaign.personnelEvents.filter(e=>ownIds.has(e.officerId)),ai:s.campaign.ai?{...s.campaign.ai,factions:{},plans:[],supports:[],decisions:[]}:undefined,
  ...(s.campaign.talent?{talent:{...s.campaign.talent,knowledge:{[faction]:s.campaign.talent.knowledge[faction]||{}},reports:s.campaign.talent.reports.filter(r=>r.faction===faction)}}:{}),
  domestic:{...s.campaign.domestic,...(s.campaign.domestic.leads?{leads:s.campaign.domestic.leads.filter(o=>o.faction===faction)}:{}),loyalty:Object.fromEntries(Object.entries(s.campaign.domestic.loyalty).filter(([id])=>knownLoyaltyIds.has(id))),priorities:{[faction]:s.campaign.domestic.priorities[faction]},orders:s.campaign.domestic.orders.filter(q=>q.faction===faction),assignments:s.campaign.domestic.assignments.filter(a=>ownIds.has(a.officerId)),people:s.campaign.domestic.people.filter(p=>p.fate&&(p.fate.originalFaction===faction||p.fate.captor===faction))},
  activity:projectedActivity};
 if(s.campaign.revolts){
  const {warnings,commands}=s.campaign.revolts;
  campaign.revolts={warnings:Object.fromEntries(Object.entries(warnings).filter(([,w])=>w.parent===faction)
   .map(([id,w])=>[id,w.kind==='rumor'?{...w,kind:'governor'}:w])),
   commands:Object.fromEntries(Object.entries(commands).filter(([,x])=>x.faction===faction))};
 }
 if(faction!==s.campaign.playerFaction)delete campaign.openingScoutLesson;
 const result={...s,cities,armies,campaign,logs:record?.chronicle||[]};result[perspective]=faction;result[origin]=s;
 inheritRoadQueries(s,result);inheritMetropolitanTopology(s,result);scope?.views.set(faction,result);return result;
}
export function fogMaskContent(s,id='world-fog',project=null){
 return '<rect width="1024" height="1024" fill="white"/>'+visionSources(s).map(v=>{const p=project?(v.kind==='city'?project({location:v.id}):project(v.object)):v;return `<circle cx="${p.x}" cy="${p.y}" r="${v.radius}" fill="url(#${id}-edge)"/>`+(!project?(v.regions||[]).map(r=>`<polygon data-vision-region="${r.id}" points="${r.points}" fill="black" stroke="black" stroke-width=".08"/>`).join(''):'');}).join('');
}
export function fogMarkup(s,id='world-fog',project=null){
 if(!visionEnabled(s))return '';
 return `<defs><radialGradient id="${id}-edge"><stop offset="0" stop-color="black"/><stop offset=".42" stop-color="black"/><stop offset=".74" stop-color="black" stop-opacity=".55"/><stop offset="1" stop-color="black" stop-opacity="0"/></radialGradient><filter id="${id}-feather"><feGaussianBlur stdDeviation="2"/></filter><mask id="${id}-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">${fogMaskContent(s,id,project)}</mask></defs><g class="war-fog" filter="url(#${id}-feather)" aria-hidden="true" pointer-events="none"><rect width="1024" height="1024" fill="#515a55" opacity=".28" mask="url(#${id}-mask)"/></g>`;
}
export function watchtowerObservations(s,faction=playerFaction(s)){
 const base=s[origin]||s,result=new Map(Object.entries(base.campaign.vision?.factions[faction]?.towers||{}));
 const sources=visionSources(base,faction),visible=p=>pointVisible(base,p,faction,sources);
 for(const c of base.cities){const tower=regionalWatchtower(c);if(tower&&(c.owner===faction||visible(tower)))result.set(c.id,{day:base.campaign.day,data:tower});}
 return [...result.values()].map(r=>({...r,visible:base.cities.find(c=>c.id===r.data.cityId)?.owner===faction||visible(r.data)}));
}
export function validObservedArmyId(s,id){
 if(typeof id!=='string')return false;
 const serial=Number(id.slice(1));
 return Number.isSafeInteger(serial)&&serial>0&&id==='a'+serial&&serial<s.nextId;
}
export function validCityArmyReport(s,data){
 const rows=data.observedArmies;
 if(!Array.isArray(rows))return false;
 const seen=new Set();
 for(const row of rows){
  if(!row||!validObservedArmyId(s,row.id)||seen.has(row.id)||Object.keys(row).length!==4)return false;
  if(!Number.isSafeInteger(row.units)||row.units<=0||!Number.isSafeInteger(row.troops)||row.troops<0||
     !Number.isSafeInteger(row.wounded)||row.wounded<0)return false;
  seen.add(row.id);
 }
 return true;
}
export function validArmyReport(s,observer,id,report){
 const data=report?.data;
 if(!validObservedArmyId(s,id)||data?.id!==id||typeof data.faction!=='string'||data.faction===observer||
    !(data.faction==='neutral'||Object.hasOwn(s.campaign.vision.factions,data.faction)))return false;
 if(!Number.isSafeInteger(report.day)||report.day<1||!Number.isSafeInteger(report.receivedDay)||
    report.receivedDay<report.day||report.receivedDay>s.campaign.day)return false;
 if(!Array.isArray(data.route)||data.route.length||data.target!==null||data.supplyLine!==null||
    !mapNode(s,data.location)||typeof data.name!=='string')return false;
 const travel=data.travel;
 if(travel!=null){
  const road=travel.road??'main';
  if(travel.from!==data.location||!Object.hasOwn(MOVEMENT_RULES.roadVariants,road)||!Number.isFinite(roadCost(s,travel.from,travel.to,road)))return false;
  if(!Number.isFinite(travel.progress)||travel.progress<0||travel.progress>roadDistance(s,travel.from,travel.to))return false;
 }
 return Array.isArray(data.units)&&data.units.every(u=>typeof u?.id==='string'&&
  (Object.hasOwn(OFFICER_BY_ID,u.id)||validGeneratedOfficer(u))&&Number.isFinite(u.troops)&&u.troops>=0);
}
export function validateVision(s){
 const v=s.campaign.vision,fail=x=>{if(!x)throw Error('战争迷雾情报存档无效');};
 fail(v?.version===3&&v.explored==='national'&&v.factions&&typeof v.factions==='object'&&!Array.isArray(v.factions));
 fail(Object.keys(v.factions).length>0&&Object.keys(v.factions).length<=Object.keys(FACTIONS).length);
 fail(s.cities.every(c=>c.observedArmies===undefined&&c.observedOwner===undefined));
 for(const [f,r]of Object.entries(v.factions)){
  fail(r.towers&&typeof r.towers==='object'&&!Array.isArray(r.towers)&&Object.keys(r.towers).length<=s.cities.length);
  for(const [id,t]of Object.entries(r.towers||{})){
   const a=t?.data,c=s.cities.find(c=>c.id===id),area=c&&metropolitanRegions(s).find(p=>p.id===a?.siteId&&p.centerId===id);
   fail(c&&a?.cityId===id&&area&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&regionContains(area,a)&&Number.isSafeInteger(t.day)&&t.day>=1&&t.day<=s.campaign.day&&(a.owner==='neutral'||Object.hasOwn(FACTIONS,a.owner))&&typeof a.name==='string'&&['active','damaged','construction'].includes(a.phase)&&Number.isFinite(a.progress)&&a.progress>=0&&a.progress<=100&&[0,32,38].includes(a.radius)&&Number.isSafeInteger(a.hp)&&a.hp>=0&&Number.isSafeInteger(a.maxHp)&&a.maxHp>0&&a.hp<=a.maxHp);
  }
  fail(Object.hasOwn(FACTIONS,f)&&r&&r.cities&&Object.keys(r.cities).length===s.cities.length&&Array.isArray(r.battles)&&new Set(r.battles).size===r.battles.length&&r.battles.length<=1100&&r.battles.every(id=>s.campaign.battles.some(b=>b.id===id)||s.campaign.archive?.some(b=>b.id===id))&&Array.isArray(r.chronicle)&&r.chronicle.length<=chronicleLimit);
  fail(r.dispatches&&typeof r.dispatches==='object'&&!Array.isArray(r.dispatches));
  for(const [id,n] of Object.entries(r.dispatches))fail(n&&n.cityId===id&&Object.hasOwn(r.cities,id)&&
   new Set([f,n.from,n.owner]).size===3&&[n.from,n.owner].every(k=>Object.hasOwn(s.campaign.vision.factions,k))&&
   Number.isSafeInteger(n.day)&&n.day>0&&Number.isSafeInteger(n.receivedDay)&&n.day<=n.receivedDay&&n.receivedDay<=s.campaign.day&&n.receivedDay-n.day<=60&&
   Number.isSafeInteger(n.troops)&&n.troops>=0&&Object.keys(n).length===6);
  for(const c of s.cities){const i=r.cities[c.id];fail(i&&(i.owner==='neutral'||Object.hasOwn(FACTIONS,i.owner))&&(i.day===null?i.data===null:Number.isSafeInteger(i.day)&&i.day>=1&&i.day<=s.campaign.day&&i.data?.id===c.id&&i.data.owner===i.owner));
   if(i.data?.pendingArmyGrain!==undefined)fail(Number.isSafeInteger(i.data.pendingArmyGrain)&&i.data.pendingArmyGrain>=0&&Number.isSafeInteger(i.data.grain+i.data.pendingArmyGrain));
   if(i.data?.observedOwner!==undefined)fail(i.data.observedOwner===f&&i.owner!==f);
   if(i.data)fail(validCityArmyReport(s,i.data));
   if(i.data){const d=i.data;fail(d.x===c.x&&d.y===c.y&&Number.isSafeInteger(d.wounded)&&d.wounded>=0&&Array.isArray(d.units)&&d.units.length<=Object.keys(OFFICER_BY_ID).length&&d.units.every(u=>Object.hasOwn(OFFICER_BY_ID,u.id)&&Number.isFinite(u.troops)&&u.troops>=0&&!u.mission));for(const k of ['gold','grain','manpower','walls','granary','farm','commerce','barracks'])fail(Number.isFinite(d[k])&&d[k]>=0);}
  }
  fail(Array.isArray(r.scouted)&&r.scouted.length<=10000&&Number.isSafeInteger(r.nextSightId)&&r.nextSightId>=1&&new Set(r.scouted.map(v=>v.id)).size===r.scouted.length);
  // Already established wards may have the former 100-day lifetime.
  const maxSavedSightDays=Math.max(100,MOVEMENT_RULES.scouting.baseMaximumDays+MOVEMENT_RULES.scouting.intellectExtension);
  for(const sight of r.scouted)fail(Number.isSafeInteger(sight.id)&&sight.id>=1&&sight.id<r.nextSightId&&Object.hasOwn(OFFICER_BY_ID,sight.officerId)&&Number.isFinite(sight.x)&&Number.isFinite(sight.y)&&Number.isSafeInteger(sight.seenDay)&&sight.seenDay>=1&&sight.seenDay<=s.campaign.day&&Number.isSafeInteger(sight.expiresDay)&&sight.expiresDay>sight.seenDay&&sight.expiresDay<=sight.seenDay+maxSavedSightDays&&mapNode(s,sight.location)&&(!sight.travel||Number.isFinite(roadCost(s,sight.travel.from,sight.travel.to))&&sight.travel.from===sight.location&&Number.isFinite(sight.travel.progress)&&sight.travel.progress>=0&&sight.travel.progress<=roadDistance(s,sight.travel.from,sight.travel.to)));
  fail(r.armies&&typeof r.armies==='object'&&!Array.isArray(r.armies)&&Object.keys(r.armies).length<=armyReportLimit);
  for(const [id,report]of Object.entries(r.armies))fail(validArmyReport(s,f,id,report));
  fail(r.chronicle.every(l=>Number.isSafeInteger(l.turn)&&l.turn>=1&&typeof l.type==='string'&&typeof l.text==='string'&&l.text.length<2000&&(l.day===undefined||Number.isSafeInteger(l.day)&&l.day>=1&&l.day<=s.campaign.day)&&(l.routineMerit===undefined||typeof l.routineMerit==='boolean')));
 }
 fail(s.cities.every(c=>c.owner==='neutral'||Object.hasOwn(v.factions,c.owner)));

}
