// Natural national play. Keep the original cohort, including towns lost or
// conquered later. No treasury pooling, fixture officers, forced wars or aid.
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,activeBattles,validateCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {NATIONAL_SCENARIOS,NATIONAL_FACTIONS} from '../national-scenarios.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {fillFactionAppointments} from '../faction-affairs.mjs';
import {setDomesticAutoApprove} from '../domestic.mjs';

const [scenario='warlords-194',length='180',player,seedText='417']=process.argv.slice(2);
const days=Number(length),seed=Number(seedText);
assert.ok(Number.isSafeInteger(days)&&days>=10&&Number.isSafeInteger(seed));
const spec=NATIONAL_SCENARIOS.find(v=>v.id===scenario);
const s=newCampaign(seed,scenario,player||undefined,{allAI:!player});
if(player)setDomesticAutoApprove(s,true);
const snapshot=c=>({gold:c.gold,grain:c.grain,reserve:c.manpower,active:c.units.reduce((n,u)=>n+u.troops,0)});
const cities=f=>s.cities.filter(c=>c.owner===f);
const cohort=spec.factions.map(f=>{
 const start=cities(f).map(c=>({id:c.id,name:c.name,officers:cityPersonnel(s,c.id).length,...snapshot(c)}));
 return {f,name:NATIONAL_FACTIONS[f].name,start,people:start.reduce((n,c)=>n+c.officers,0),
  cityDays:0,siegeDays:0,emptyDays:0,hunger:0,arrears:0,armyDays:0,armyHunger:0,
  scouts:new Set(),envoys:new Set(),contracts:new Set(),armies:new Set(),pairs:new Set(),lost:[]};
}).filter(r=>player?r.f===player:r.people<=5);
assert.ok(cohort.length);
const total={cityDays:0,hunger:0,arrears:0,armyHunger:0};
for(let i=0;i<days&&!s.finished;i++){
 const day=s.campaign.day;
 if(player&&s.campaign.phase==='planning'){
  assert.equal(fillFactionAppointments(s).error,undefined);
  assert.equal(beginExecution(s),null);
 }
 const result=advanceCampaignDay(s);
 if(!result.dayEnded&&!s.finished){
  assert.ok(player&&activeBattles(s).some(b=>b.awaiting||b.control!=='auto'),'Unexpected interruption');
  console.log(JSON.stringify({day,stop:'player battle'}));break;
 }
 assert.ok(s.campaign.day>day||s.finished);
 const siege=new Set(activeBattles(s).filter(b=>b.kind==='siege').map(b=>b.cityId));
 for(const c of s.cities.filter(c=>c.owner!=='neutral')){
  total.cityDays++;total.hunger+=Number(c.hunger>0);total.arrears+=Number(c.payroll.arrears>0);
 }
 total.armyHunger+=s.armies.filter(a=>!a.disbanded&&a.hunger>0).length;
 for(const r of cohort){
  const owned=cities(r.f);
  for(const c of owned){
   r.cityDays++;r.siegeDays+=Number(siege.has(c.id));r.emptyDays+=Number(!cityPersonnel(s,c.id).length);
   r.hunger+=Number(c.hunger>0);r.arrears+=Number(c.payroll.arrears>0);
  }
  for(const c of r.start)if(!owned.some(v=>v.id===c.id)&&!r.lost.includes(c.name))r.lost.push(c.name);
  for(const a of s.armies.filter(a=>a.faction===r.f&&!a.disbanded&&!a.defense)){
   r.armyDays++;r.armies.add(a.id);r.armyHunger+=Number(a.hunger>0);
  }
  for(const t of s.campaign.scouting.tasks)if(t.faction===r.f)r.scouts.add(t.id);
  for(const p of s.campaign.diplomacy.proposals)if(p.factions[0]===r.f)r.envoys.add(p.id);
  for(const p of s.campaign.diplomacy.contracts)if(!p.initial&&p.factions[0]===r.f)r.contracts.add(p.id);
  for(const o of Object.values(s.campaign.domestic.cooperation))if(o.day===day&&o.gain>=2&&o.success&&o.actual>0&&owned.some(c=>c.id===o.cityId))r.pairs.add(day+':'+o.actionId);
 }
}
validateCampaign(JSON.parse(serializeCampaign(s)));
console.log(JSON.stringify({scenario,seed,through:s.campaign.day-1,mode:player?'统一委任':'全AI',total,
 factions:cohort.map(r=>({...r,end:cities(r.f).map(c=>({name:c.name,officers:cityPersonnel(s,c.id).length,...snapshot(c)}))}))},
 (k,v)=>v instanceof Set?v.size:v));
