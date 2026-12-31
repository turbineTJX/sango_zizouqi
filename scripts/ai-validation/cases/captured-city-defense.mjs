import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source,save}) {
 const load=file=>import(pathToFileURL(join(source,file)));
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {planStrategicAI,observeStrategicThreat,validateStrategicAI}=await load('strategic-ai.mjs');
 const {serializeCampaign,validateCampaign}=await load('strategic-campaign.mjs');
 const {advancePersonnel}=await load('personnel-movement.mjs');
 const {gateDurability}=await load('building-durability.mjs');
 const {initializeVision}=await load('strategic-vision.mjs');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);

 const original=planningFront();
 planStrategicAI(original.s);
 const faction=original.home.owner,targetId=original.target.id;
 const planId=original.s.campaign.ai.plans.find(p=>p.faction===faction&&p.target===targetId).id;
 const state=serializeCampaign(original.s);
 const city=(s,id)=>s.cities.find(c=>c.id===id);
 const plan=s=>s.campaign.ai.plans.find(p=>p.id===planId);
 // Model the first review after occupation and redeployment. Use the actual
 // opening plan and its units, with the former defenders now on the frontier.
 function front({gate=6000,guards=0,enemy=750,departing=false,guardOfficer='wen'}={}) {
  const s=JSON.parse(state),home=city(s,original.home.id),target=city(s,targetId),rear=city(s,original.rear.id);
  const army=s.armies.find(a=>a.faction===faction);
  for(const a of s.armies.filter(a=>a.faction===faction))home.units.push(...a.units);
  s.armies=s.armies.filter(a=>a.faction!==faction);
  const opponent=target.units.find(u=>u.id==='cao');
  Object.assign(opponent,{troops:enemy,wounded:0,homeCity:rear.id});
  rear.owner=rear.domestic.owner='cao';rear.units=enemy?[opponent]:[];rear.x=16;
  target.owner=target.domestic.owner=faction;
  Object.assign(target,{units:[],garrison:0,manpower:0,gold:0});
  if(guards){
   const officer=home.units.find(u=>u.id===guardOfficer);
   home.units=home.units.filter(u=>u!==officer);
   Object.assign(officer,{troops:guards,wounded:0,homeCity:target.id});
   if(departing){
    Object.assign(army,{units:[officer],leader:officer.id,advisor:officer.id,location:target.id,target:home.id,route:[home.id],travel:null});
    s.armies.push(army);
   }else target.units.push(officer);
  }
  s.roads=[[home.id,target.id],[target.id,rear.id]];
  for(const edge of s.roads)s.roadSegments[[...edge].sort().join(':')]={distance:7.5};
  gateDurability(target).hp=gate;
  s.campaign.day=91;s.turn=10;initializeVision(s);
  assert.equal(observeStrategicThreat(s,target).nearby>0,enemy>0);
  return s;
 }
 function review(options) {
  const s=front(options);planStrategicAI(s);return plan(s).phase;
 }
 // A guard transfer carries real troops, has no cargo, and is distinct from
 // civil staffing and transport orders issued in the same ordinary review.
 function guardTransfers(s){
  return s.campaign.idle.filter(o=>o.faction===faction&&o.destination===targetId&&o.unit.troops>0
   &&o.journey?.route.at(-1)===targetId&&!o.journey.blocked
   &&!Object.values(o.cargo||{}).some(Boolean)
   &&!s.campaign.ai.staffing.some(p=>p.officerId===o.unit.id)
   &&!s.campaign.ai.concentrations.some(p=>p.status==='active'&&p.officerIds.includes(o.unit.id)));
 }
 const s=front(),copy=JSON.parse(serializeCampaign(s));
 for(const world of [s,copy])planStrategicAI(world);
 validateStrategicAI(s);
 const waiting=plan(s).phase==='consolidate',dispatch=guardTransfers(s);
 const checks={
  wallsCannotHoldEmptyCity:waiting,
  mannedWallCountsOnce:review({gate:600,guards:100})==='consolidate',
  // Current roster: 104.31 field strength against 254.39 required. Check both
  // sides of the unrounded gate/6 boundary as well as a well-funded defense.
  marginalMannedWallWaits:review({gate:900,guards:100})==='consolidate',
  marginalMannedWallCompletes:review({gate:901,guards:100})==='complete',
  adequateMannedWallCompletes:review({gate:1200,guards:100})==='complete',
  departingArmyCannotHoldCity:review({gate:0,guards:3000,departing:true})==='consolidate',
  sufficientRealGuardCompletes:review({gate:0,guards:3000})==='complete',
  safeCityCanComplete:review({gate:0,enemy:0})==='complete',
  sendsRealGuard:dispatch.length===1&&!city(s,targetId).units.some(u=>u.id===dispatch[0].unit.id),
  deterministicReview:serializeCampaign(s)===serializeCampaign(copy),
 };
 // Replay a review with an already-funded guard on the road. A new review
 // can check that promise, but completion still needs its witnessed arrival.
 const waitingState=front({gate:0});
 const {requestFactionOrder}=await load('strategic-orders.mjs');
 const guardId=city(waitingState,original.home.id).units.find(u=>!plan(waitingState).officerIds.includes(u.id)).id;
 const order={kind:'transfer',cityId:original.home.id,officerIds:[guardId],target:targetId,cargo:{gold:0,grain:0,manpower:0},route:[targetId],safeOnly:true};
 assert.equal(requestFactionOrder(waitingState,faction,order,'now').error,undefined);
 planStrategicAI(waitingState);
 const inbound=guardTransfers(waitingState);
 checks.noDuplicateGuard=plan(waitingState).phase==='consolidate'&&inbound.length===1&&inbound[0].unit.id===guardId;
 const arriving=waitingState.campaign.idle.find(o=>o.unit.id===guardId);
 for(let day=92;day<=100&&arriving.destination;day++){waitingState.campaign.day=day;advancePersonnel(waitingState,arriving);}
 assert.ok(city(waitingState,targetId).units.some(u=>u.id===guardId&&u.troops>0));
 waitingState.campaign.day=101;waitingState.turn=11;initializeVision(waitingState);planStrategicAI(waitingState);
 checks.realArrivalCompletes=plan(waitingState).phase==='complete';

 const starving=front({gate:0});
 city(starving,targetId).grain=0;planStrategicAI(starving);
 checks.noUnfundedGuard=plan(starving).phase==='consolidate'&&guardTransfers(starving).length===0;

 const outgoing=front({gate:0,guards:3000,guardOfficer:guardId});
 const enemyCity=city(outgoing,original.rear.id),laterThreat=enemyCity.units;
 enemyCity.units=[];initializeVision(outgoing);
 const futureDeparture={kind:'expedition',cityId:targetId,officerIds:[guardId],leader:guardId,advisor:guardId,target:original.home.id,route:[original.home.id],notBeforeDay:96};
 assert.ok(requestFactionOrder(outgoing,faction,futureDeparture,'now').queued);
 enemyCity.units=laterThreat;initializeVision(outgoing);planStrategicAI(outgoing);
 checks.outboundOrderCannotHoldCity=plan(outgoing).phase==='consolidate'
  &&outgoing.campaign.domestic.orders.some(q=>q.kind==='expedition'&&q.officerIds.includes(guardId));

 const queued=front({gate:0});
 const donor=city(queued,original.home.id);
 Object.assign(donor,{governor:'shao',farm:5,grain:45000,gold:20000});
 const {assignDomestic,beginDomesticTurn,assignmentFor}=await load('domestic.mjs');
 assert.equal(assignDomestic(queued,donor.id,'technology',guardId,{scheduled:true,faction}),null);
 // Keep the paid technology assignment under explicit city management. An
 // automatic review could make this officer the only food producer instead.
 const {setCityFocus}=await load('faction-affairs.mjs');
 assert.equal(setCityFocus(queued,donor.id,'balanced',{scheduled:true,faction}),null);
 beginDomesticTurn(queued);
 assert.equal(assignmentFor(queued,guardId).direction,'technology');
 const paidId=assignmentFor(queued,guardId).action.id;
 assert.ok(requestFactionOrder(queued,faction,order,'after').queued);
 planStrategicAI(queued);
 checks.respectsQueuedGuard=plan(queued).phase==='consolidate'&&guardTransfers(queued).length===0
  &&assignmentFor(queued,guardId)?.action?.id===paidId
  &&queued.campaign.domestic.orders.some(q=>q.kind==='transfer'&&q.target===targetId&&q.officerIds.includes(guardId));
 return checks;
}
