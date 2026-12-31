import {banditSites} from '../bandit-state.mjs';
import {metricLabel} from '../visual-metrics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,launchExpedition,beginExecution,advanceCampaignStep,chooseEncounter,serializeCampaign,validateCampaign,consolidateCityArmies} from './helpers/auto-domestic-campaign.mjs';
import {approachDestination} from './helpers/field-campaign.mjs';
import {advanceBanditCamps,banditTalentChance,nationalOfficerAverage,banditIntelligence,knownBanditCamps,observeBanditCamps} from '../bandit-state.mjs';
import {planBanditExpedition,settleBanditBattle,deliverBanditLoot} from '../bandits.mjs';
import {GENERATED_STATS} from '../generated-officers.mjs';
import {BANDIT_RULES} from '../data/design/bandits.mjs';
import {dispatchScout,scoutCandidates,advanceScouting,recallScout} from '../scouting.mjs';
import {intelligenceWorld,updateVision,visionSources} from '../strategic-vision.mjs';
import {welcomeBanditTalent} from '../talent-lifecycle.mjs';
import {banditMarkup,banditMapMarkup} from '../bandit-view.mjs';
import {mapNode} from '../map-node-data.mjs';
import {issueCommand} from '../engine.mjs';
import {finishDomesticDay} from '../domestic.mjs';
import {domesticAlertsMarkup} from '../domestic-feedback.mjs';
import {activityReportMarkup,outcomeReportData,reportTone} from '../reward-presentation.mjs';
import {campaignReportMarkup} from '../battle-report-view.mjs';
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function fixture(nodeId='junction:chenliu:xuchang',seed=521200){
 const s=newCampaign(seed,'guandu-200'),camp=s.campaign.bandits.camps.find(c=>c.nodeId===nodeId),city=s.cities.find(c=>c.id==='xuchang');return {s,camp,city};
}
function tick(s,until,max=1600){for(let i=0;i<max&&!until();i++){if(s.campaign.phase==='planning')beginExecution(s);for(const r of s.campaign.battles.filter(r=>r.awaiting))chooseEncounter(s,r.id,false);advanceCampaignStep(s);}assert.ok(until(),'real campaign did not reach the expected state');}
function contact(f=fixture()){const {s,camp,city}=f,units=city.units.slice(0,3);observeBanditCamps(s,city.owner,p=>p.id===camp.nodeId);assert.equal(launchExpedition(s,{cityId:city.id,officerIds:units.map(u=>u.id),leader:units[0].id,advisor:units[1].id,target:camp.nodeId,banditTarget:camp.id,policy:'auto'}),null);const a=s.armies.at(-1);approachDestination(s,a);tick(s,()=>s.campaign.battles.some(r=>r.banditCampId===camp.id));return {...f,a,r:s.campaign.battles.find(r=>r.banditCampId===camp.id)};}

test('bandit generals use a saved national mean, unique procedural identities and current levels',()=>{
 const {s}=fixture(),b=s.campaign.bandits,average=nationalOfficerAverage(s),names=new Set();assert.ok(b.camps.length>0&&b.camps.length<=BANDIT_RULES.maximumCamps);
 for(const c of b.camps){assert.deepEqual(c.average,average);assert.ok(c.units.length>=BANDIT_RULES.minGenerals&&c.units.length<=BANDIT_RULES.maxGenerals);
  const total=c.units.reduce((sum,u)=>sum+u.troops,0),size=c.units.length;
  assert.ok(total>=900+300*size&&total<=900+500*size);
  for(const u of c.units){
   assert.ok(u.name&&u.courtesy);
   assert.equal(u.level,Math.round(average.level)+(size===1?1:0));
   assert.ok(!names.has(u.id));names.add(u.id);for(const k of GENERATED_STATS)assert.ok(u[k]<=Math.floor(average[k]*BANDIT_RULES.abilityMaximum));assert.ok(u.troops>=BANDIT_RULES.minTroops+c.gain&&u.troops<=BANDIT_RULES.maxTroops+c.gain);
  }
 }
 assert.deepEqual(restore(s).campaign.bandits,b);s.cities[0].units.forEach(u=>u.level=9);assert.deepEqual(b,fixture().s.campaign.bandits);
 const bad=JSON.parse(serializeCampaign(fixture().s));bad.campaign.bandits.camps[0].units[0].force++;assert.throws(()=>validateCampaign(bad),/贼将/);
});
for(const troops of [1500,2000])test('a level-one officer can train against a lone bandit with '+troops+' troops',()=>{
 const {s,camp}=fixture('junction:atlas-qiao:xuchang',521204);
 const city=s.cities.find(c=>c.id==='atlas-qiao'),officer=city.units[0];
 assert.equal(officer.level,1);
 assert.equal(camp.units.length,1);
 officer.troops=troops;observeBanditCamps(s,city.owner,p=>p.id===camp.nodeId);
 assert.equal(launchExpedition(s,{cityId:city.id,officerIds:[officer.id],leader:officer.id,advisor:officer.id,target:camp.nodeId,banditTarget:camp.id,policy:'auto'}),null);
 approachDestination(s,s.armies.at(-1));
 tick(s,()=>s.campaign.battles.some(r=>r.banditCampId===camp.id&&r.settled));
 const {report,attackSide}=s.campaign.battles.find(r=>r.banditCampId===camp.id);
 assert.equal(report.winner,attackSide);
 const {initial,remaining}=report.stats[attackSide];
 assert.equal(initial,troops);
 assert.ok(remaining>initial*.4&&remaining<initial*.95);
 const growth=report.growth.find(g=>g.id===officer.id);
 assert.ok(growth.gained>=20&&growth.gained<=50);
});

test('actual scouts discover camps once and each faction keeps its own dated report',()=>{
 const {s,camp,city}=fixture();assert.equal(banditIntelligence(s,camp.id,'cao'),null);assert.doesNotMatch(banditMapMarkup(s),new RegExp(camp.id));
 const officer=scoutCandidates(s,city.id)[0];assert.equal(dispatchScout(s,city.id,officer.unit.id,'chenliu'),null);
 for(let day=0;day<16&&!banditIntelligence(s,camp.id,'cao');day++){advanceScouting(s);if(!banditIntelligence(s,camp.id,'cao')){finishDomesticDay(s);s.campaign.day++;s.turn=Math.ceil(s.campaign.day/10);s.campaign.phase='executing';}}updateVision(s);
 assert.ok(banditIntelligence(s,camp.id,'cao'));assert.equal(banditIntelligence(s,camp.id,'yuan'),null);assert.ok(s.campaign.scouting.tasks[0].contacts.some(c=>c.kind==='bandit'&&c.id===camp.id));
 assert.deepEqual(restore(s).campaign.scouting.tasks[0].contacts,s.campaign.scouting.tasks[0].contacts);
 assert.equal(intelligenceWorld(s,'yuan').campaign.bandits.camps.some(c=>c.id===camp.id),false);
 const report=structuredClone(banditIntelligence(s,camp.id,'cao'));s.campaign.scouting.tasks=[];officer.unit.scouting=null;s.campaign.day=Math.max(s.campaign.day,...s.campaign.vision.factions.cao.scouted.map(v=>v.expiresDay))+1;camp.units[0].troops--;updateVision(s);assert.deepEqual(banditIntelligence(s,camp.id,'cao'),report);
});

for(const day of [1,11])test(`day ${day} scouting orders wait for execution before revealing camps or drawing sight`,()=>{
 const {s,camp,city}=fixture();while(s.campaign.day<day){finishDomesticDay(s);s.campaign.day++;s.turn=Math.floor((s.campaign.day-1)/10)+1;}updateVision(s);

 const officer=scoutCandidates(s,city.id)[0],seed=s.campaign.scouting.seed,observations=structuredClone(s.campaign.bandits.observations);
 assert.equal(dispatchScout(s,city.id,officer.unit.id,camp.nodeId),null);
 const task=s.campaign.scouting.tasks[0];assert.equal(task.lastDay,0);assert.deepEqual(task.contacts,[]);
 assert.deepEqual(s.campaign.bandits.observations,observations);assert.equal(s.campaign.scouting.seed,seed);
 assert.equal(visionSources(s).some(v=>v.kind==='scout'),false);assert.equal(s.campaign.vision.factions.cao.scouted.length,0);
 const saved=serializeCampaign(s),resumed=restore(s);updateVision(resumed);assert.equal(serializeCampaign(resumed),saved,'reload and visibility refresh cannot execute the order');
 const cancelled=restore(s);assert.equal(recallScout(cancelled,officer.unit.id),null);assert.equal(banditIntelligence(cancelled,camp.id,'cao'),null);assert.equal(cancelled.campaign.vision.factions.cao.scouted.length,0);
 for(const state of [s,resumed]){
  const order=state.campaign.scouting.tasks[0];
  for(let i=1;i<=order.plannedDays;i++){
   advanceScouting(state);
   assert.equal(!!banditIntelligence(state,camp.id,'cao'),i===order.plannedDays);
   if(i<order.plannedDays){finishDomesticDay(state);state.campaign.day++;state.turn=Math.ceil(state.campaign.day/10);}
  }
  assert.ok(order.contacts.some(c=>c.kind==='bandit'&&c.id===camp.id));
 }
 assert.equal(serializeCampaign(s),serializeCampaign(resumed));
});
test('real bandit contact uses the common battlefield and deterministic save continuation',()=>{
 const {s,camp,r}=contact();assert.ok(r.battle.sides[1-r.attackSide].units.every(u=>u.generatedOfficer));assert.equal(r.battle.buildingSiteId,null);assert.ok(r.name.includes('贼寨'));assert.equal(camp.battleId,r.id);
 const resumed=restore(s);tick(s,()=>r.settled);const other=resumed.campaign.battles.find(x=>x.id===r.id);tick(resumed,()=>other.settled);assert.equal(serializeCampaign(resumed),serializeCampaign(s));assert.equal(r.report.winner,r.attackSide);assert.ok(r.battle.tick>0);assert.ok(r.report.stats[1-r.attackSide].killed>0);restore(s);
});
test('bandit spoils conserve real stock, follow the survivors and credit a city once on return',()=>{
 const {s,camp,r}=contact();tick(s,()=>r.settled);const loot=r.report.banditLoot,carrier=s.armies.flatMap(a=>a.units).find(u=>u.spoilsGold>0);assert.ok(carrier);assert.equal(carrier.spoilsGold,loot.gold);assert.equal(carrier.spoilsGrain,loot.grain);assert.equal(camp.gold,0);assert.equal(camp.grain,0);assert.equal(loot.gold+loot.lostGold,loot.beforeGold);assert.equal(loot.grain+loot.lostGrain,loot.beforeGrain);
 const events=s.campaign.activity.nodes.filter(n=>n.faction==='cao'&&(n.result.banditLoot?.battleId===r.id||n.phase==='settled'&&n.result.battleId===r.id));
 assert.equal(events.length,2);
 const markup=domesticAlertsMarkup(s,events),report=campaignReportMarkup(s,r);
 assert.ok(report.indexOf('战利品')>0&&report.indexOf('战利品')<report.indexOf('result-strength'));
 for(const n of [loot.gold,loot.grain])assert.ok(report.includes('+'+n.toLocaleString('zh-CN')));
 assert.doesNotMatch(report,/随军|返城入库|仍须休养/);assert.match(report,/data-art-portrait/);
 assert.ok(markup.includes(report));assert.equal(markup.match(/aria-label="本场战果"/g).length,1);
 for(const e of events){assert.ok(activityReportMarkup(s,e).includes(report));assert.equal(reportTone(e),'notice');}
 for(const u of r.battle.sides.flatMap(t=>t.units))assert.ok(report.includes('<th scope="row">'+u.name+'</th>'));
 assert.doesNotMatch(markup,/本方败退/);
 const saved=serializeCampaign(s);settleBanditBattle(s,r);assert.equal(serializeCampaign(s),saved);tick(s,()=>s.campaign.activity.nodes.some(n=>n.phase==='bandit-delivery'));
 const receipt=s.campaign.activity.nodes.find(n=>n.phase==='bandit-delivery');
 assert.equal(outcomeReportData(s,receipt).title,'战利品入库');assert.equal(reportTone(receipt),'notice');
 const receipts=s.campaign.activity.nodes.filter(n=>n.phase==='bandit-delivery');assert.equal(receipts.reduce((n,x)=>n+x.result.gold,0)+(carrier.spoilsGold||0),loot.gold);assert.equal(receipts.reduce((n,x)=>n+x.result.grain,0)+(carrier.spoilsGrain||0),loot.grain);const before=s.gold;deliverBanditLoot(s);assert.equal(s.gold,before);restore(s);
});
test('bandit AI uses only observed camps and the same paid real expedition, retaining a garrison',()=>{
 // This nearby camp is reachable with the current actual carrying capacity.
 // Keep the national roads, people, resources and generated camp unchanged.
 const {s,camp,city}=fixture('junction:chenliu:xuchang');
 assert.equal(planBanditExpedition(s,'cao'),null);observeBanditCamps(s,'cao',p=>p.id===camp.nodeId);const ids=city.units.map(u=>u.id),grain=city.grain,other=structuredClone(s);other.campaign.bandits.seed^=0x7fffffff;other.seed=77;for(const c of other.campaign.bandits.camps)if(c.id!==camp.id){c.gold=1;c.grain=1;c.units.forEach(u=>u.troops=1);}
 const alternate=planBanditExpedition(other,'cao');
 const result=planBanditExpedition(s,'cao');assert.ok(result);assert.deepEqual(result,alternate);assert.deepEqual(s.armies.at(-1),other.armies.at(-1));const a=s.armies.find(a=>a.id===result.armyId),source=s.cities.find(c=>c.id===a.homeCity);assert.equal(a.banditTarget,camp.id);assert.ok(a.units.every(u=>ids.includes(u.id))||source.id!==city.id);assert.ok(source.units.some(u=>u.troops>0));if(source===city)assert.equal(city.grain+a.supply,grain);assert.equal(planBanditExpedition(s,'cao'),null);restore(s);
 const poor=fixture();observeBanditCamps(poor.s,'cao',p=>p.id===poor.camp.nodeId);for(const c of poor.s.cities)c.grain=0;assert.equal(planBanditExpedition(poor.s,'cao'),null);
});
test('a real retreat leaves the same surviving bandits in place and awards no loot',()=>{
 const {s,camp,r}=contact(),identities=camp.units.map(u=>u.id);chooseEncounter(s,r.id,false);assert.equal(issueCommand(r.battle,'retreat',null,r.attackSide),null);tick(s,()=>r.settled);assert.notEqual(r.report.winner,r.attackSide);assert.equal(r.report.banditLoot,undefined);assert.equal(camp.clearedDay,null);assert.equal(camp.battleId,null);assert.deepEqual(camp.units.map(u=>u.id),identities);assert.ok(camp.units.every(u=>u.troops>0));assert.ok(!s.armies.some(a=>a.banditCampId));restore(s);
});
test('talent rewards transfer an existing free person without cloning or teleporting',()=>{
 const {s,city}=fixture(),p=s.campaign.domestic.people.find(p=>p.status==='FREE'&&!p.travel&&p.cityId!==city.id);assert.ok(p);const id=p.id,origin=p.cityId;assert.equal(welcomeBanditTalent(s,id,'cao',city.id,'山中贼寨'),true);assert.equal(s.campaign.domestic.people.some(p=>p.id===id),false);const o=s.campaign.idle.find(o=>o.unit.id===id);assert.equal(o.location,origin);assert.equal(o.destination,city.id);assert.ok(o.remainingDays>0);assert.equal(o.unit.troops,0);assert.equal(welcomeBanditTalent(s,id,'cao',city.id,'山中贼寨'),false);restore(s);
});
test('bandit views show only discovered reports and reuse the standard expedition picker',()=>{
 const {s,camp}=fixture();assert.doesNotMatch(banditMarkup(s,camp.id).body,/campaign-pick/);observeBanditCamps(s,'cao',p=>p.id===camp.nodeId);const html=banditMarkup(s,camp.id).body;assert.match(html,/data-task="expedition"/);assert.match(html,new RegExp(camp.units[0].name));assert.match(banditMapMarkup(s),/data-bandit-node=/);const before=serializeCampaign(s);banditMarkup(s,camp.id);banditMapMarkup(s);assert.equal(serializeCampaign(s),before);
});

// A fixed planning-day fixture isolates growth from wars, appointments and AI.
function planningDay(s,day){
 for(let next=Math.ceil(s.campaign.day/10)*10+1;next<=day;next+=10){
  s.campaign.day=next;s.turn=Math.ceil(next/10);
  s.campaign.domestic.lastFinishedDay=s.campaign.talent.lastDay=next-1;
  advanceBanditCamps(s);
 }
}
test('rallies and new camps vary independently of opening size and survive reload without leaking reports',()=>{
 const {s,camp}=fixture(),b=s.campaign.bandits,opening=structuredClone(b.camps);
 observeBanditCamps(s,'cao',p=>p.id===camp.nodeId);
 const report=structuredClone(banditIntelligence(s,camp.id));
 planningDay(s,61);
 assert.ok(b.camps.every(c=>c.units.length<=3&&c.units.every(u=>u.troops<=1500)));
 assert.ok(opening.every((c,i)=>b.camps[i].gain-c.gain<=150));
 const resumed=restore(s);
 planningDay(s,951);planningDay(resumed,951);
 assert.deepEqual(resumed.campaign.bandits,b);
 const snapshot=structuredClone(b);
 advanceBanditCamps(s);
 assert.deepEqual(b,snapshot);
 assert.deepEqual(banditIntelligence(s,camp.id),report);
 assert.ok(banditMarkup(s,camp.id).body.includes(metricLabel('金')+' '+report.data.gold+'　'));
 assert.ok(!banditMarkup(s,camp.id).body.includes(metricLabel('金')+' '+camp.gold+'　'));
 const newCamps=b.camps.slice(opening.length);
 assert.ok(newCamps.length>0&&newCamps.some(c=>c.createdDay>501));
 assert.equal(new Set(b.camps.map(c=>c.nodeId)).size,b.camps.length);
 assert.ok(newCamps.every(c=>!banditIntelligence(s,c.id)&&mapNode(s,c.nodeId).kind!=='port'));
 const solo=opening.filter(c=>c.units.length===1).map(c=>b.camps.find(x=>x.id===c.id).units.length);
 assert.ok(Math.min(...solo)<=3&&Math.max(...solo)>6);
 const ids=new Set(),count=x=>x.units.reduce((sum,u)=>sum+u.troops,0);
 for(const [index,c] of b.camps.entries()){
  assert.ok(c.units.length<=BANDIT_RULES.armyLimit);
  for(const u of c.units){assert.ok(!ids.has(u.id));ids.add(u.id);}
  const start=opening[index];if(!start)continue;
  assert.deepEqual(c.units.slice(0,start.units.length).map(u=>u.id),start.units.map(u=>u.id));
  assert.ok(c.units.every(u=>u.level>=start.units[0].level&&u.troops<=BANDIT_RULES.maxTroops+BANDIT_RULES.maxGain));
  assert.equal(c.gold-start.gold,Math.round(count(c)*BANDIT_RULES.goldPerTroop)-Math.round(count(start)*BANDIT_RULES.goldPerTroop));
  assert.equal(c.grain-start.grain,Math.round(count(c)*BANDIT_RULES.grainPerTroop)-Math.round(count(start)*BANDIT_RULES.grainPerTroop));
  assert.ok(banditTalentChance(c)>=banditTalentChance(start));
 }
 observeBanditCamps(s,'cao',p=>p.id===camp.nodeId||p.id===newCamps[0].nodeId);
 assert.equal(banditIntelligence(s,camp.id).data.gold,camp.gold);
 assert.ok(banditIntelligence(s,newCamps[0].id));
 assert.deepEqual(restore(s).campaign.bandits,b);
 const bad=JSON.parse(serializeCampaign(s));bad.campaign.bandits.camps[0].gain=BANDIT_RULES.maxGain+1;
 assert.throws(()=>validateCampaign(bad),/贼寨/);
});

test('nearby war increases recruitment without strengthening every camp in lockstep',()=>{
 const {s}=fixture(),war=structuredClone(s);
 war.campaign.battles.push({cityId:'xuchang',settled:false});
 planningDay(s,601);planningDay(war,601);
 const local=x=>x.campaign.bandits.camps.filter(c=>c.createdDay===1&&x.roads.some(([a,b])=>a===c.nodeId&&b==='xuchang'||b===c.nodeId&&a==='xuchang'));
 const troops=x=>local(x).flatMap(c=>c.units).reduce((sum,u)=>sum+u.troops,0);
 assert.ok(troops(war)>troops(s));
 assert.deepEqual(war.campaign.bandits.camps[0],s.campaign.bandits.camps[0]);
});

test('a cleared site stays quiet, then a distinct camp can appear without reusing its receipt or old reports',()=>{
 const {s,camp,r}=contact();tick(s,()=>r.settled);
 const receipt=structuredClone(camp.receipt),b=s.campaign.bandits;
 assert.ok(receipt);
 // Isolate the only free road point. All others are occupied or march targets.
 const empty=banditSites(s).filter(n=>!b.camps.some(c=>c.nodeId===n.id));
 s.armies=empty.map((n,i)=>i%2?{location:n.id,units:[]}:{target:n.id,units:[]});
 observeBanditCamps(s,'yuan',()=>true);
 const before=b.camps.length;
 planningDay(s,111);assert.equal(b.camps.length,before);
 planningDay(s,1601);
 const fresh=b.camps.at(-1);
 assert.equal(b.camps.length,before+1);
 assert.equal(fresh.nodeId,camp.nodeId);assert.notEqual(fresh.id,camp.id);
 assert.ok(fresh.createdDay>=camp.clearedDay+BANDIT_RULES.quietDays);
 assert.equal(fresh.receipt,null);assert.deepEqual(camp.receipt,receipt);
 assert.equal(banditIntelligence(s,fresh.id,'yuan'),null);
 observeBanditCamps(s,'yuan',p=>p.id===camp.nodeId);
 assert.deepEqual(knownBanditCamps(s,'yuan').filter(c=>c.nodeId===camp.nodeId&&c.clearedDay===null).map(c=>c.id),[fresh.id]);
});

test('a randomly formed bandit army uses real reserves and relieves casualties after reload',()=>{
 const f=fixture(),{s,camp,city}=f;
 planningDay(s,1201);
 observeBanditCamps(s,'cao',p=>p.id===camp.nodeId);
 const bench=camp.units.length-6;
 assert.ok(bench>0);
 assert.equal(banditIntelligence(s,camp.id).data.reserves,bench);
 assert.ok(banditMarkup(s,camp.id).body.includes('后备 '+bench+' 队'));
 // Let two experienced regular officers fight long enough to test relief.
 for(const u of city.units)u.troops=8000;
 const {gold,grain}=camp;
 const {r}=contact(f),side=1-r.attackSide,units=r.battle.sides[side].units;
 assert.equal(units.filter(u=>u.status==='active').length,6);
 const reserves=units.filter(u=>u.status==='reserve').map(u=>u.id);
 assert.equal(reserves.length,bench);
 const resumed=restore(s),other=resumed.campaign.battles.find(x=>x.id===r.id);
 const relieved=record=>record.battle.sides[side].units.some(u=>reserves.includes(u.id)&&u.status==='active');
 tick(s,()=>relieved(r)||r.settled);
 assert.ok(relieved(r));
 tick(resumed,()=>relieved(other)||other.settled);
 assert.equal(serializeCampaign(s),serializeCampaign(resumed));
 restore(s);
 tick(s,()=>r.settled);restore(s);
 assert.equal(r.report.banditLoot?.gold,gold);
 assert.ok(r.report.banditLoot.grain>0&&r.report.banditLoot.grain<=grain);
});

test('retreat permanently stops growth without replacing casualties or awarding new stores',()=>{
 const {s,camp,r}=contact();
 chooseEncounter(s,r.id,false);assert.equal(issueCommand(r.battle,'retreat',null,r.attackSide),null);
 tick(s,()=>r.settled);const resumed=restore(s),saved=structuredClone(camp);
 assert.ok(camp.engaged&&camp.clearedDay===null);
 planningDay(resumed,951);
 assert.deepEqual(resumed.campaign.bandits.camps.find(c=>c.id===camp.id),saved);
});
