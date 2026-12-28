// node scripts/audit-historical-service.mjs [days=0] [seed=417] [scenario]
// No funding, order injection, time skips or disabled battles. JSON on stdout.
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {nationalPersonnel,NATIONAL_SCENARIOS} from '../national-scenarios.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {servingPeople} from '../serving-people.mjs';
import {HISTORICAL_SERVICE} from '../data/design/historical-service.mjs';
import {factionHasMainCity} from '../city-classification.mjs';

const days=Number(process.argv[2]??0),seed=Number(process.argv[3]??417),key=process.argv[4];
assert(Number.isSafeInteger(days)&&days>=0&&Number.isSafeInteger(seed));
const scenarios=NATIONAL_SCENARIOS.filter(s=>s.kind==='historical'&&(!key||s.id===key));
assert(scenarios.length,'请指定三国历史剧本编号');

function audit(spec){
 const s=newCampaign(seed,spec.id,undefined,{allAI:true}),roster=HISTORICAL_SERVICE[spec.id];
 const people=nationalPersonnel(spec.id,s.cities),start=servingPeople(s),first=new Map();
 const rows=people.filter(p=>Object.hasOwn(roster,p.id)&&p.debutDate).map(p=>{
  const expected=roster[p.id],now=start.get(p.id);
  const group=!expected?'outside':now?'opening':p.state==='serving'?'scheduled':p.debutDate.year>spec.year?'futureFree':'free';
  return {id:p.id,name:OFFICER_BY_ID[p.id].name,expected,group,year:p.debutDate.year,assigned:now?.faction??p.faction??null};
 });
 while(s.campaign.day<=days&&!s.finished){
  const day=s.campaign.day;
  advanceCampaignDay(s);
  assert(s.campaign.day>day||s.finished);
  // Report history is bounded. Read it at settlement, never infer a signing
  // from end ownership (a hire may have resigned, been captured or switched).
  for(const e of s.campaign.talent.reports)if(e.day===day&&e.code==='signed'&&(e.signing||e.banditVolunteer)&&!first.has(e.personId)){
   first.set(e.personId,{day,faction:e.faction,via:e.banditVolunteer?'volunteer':'project',cost:e.cost,attempts:e.attempts});
  }
 }
 const raw=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(raw))),raw);
 const end=servingPeople(s);
 for(const row of rows){
  row.first=first.get(row.id)??null;
  row.current=end.get(row.id)?.faction??null;
  row.surviving=row.expected?factionHasMainCity(s,row.expected):null;
 }
 const group=name=>rows.filter(r=>r.group===name);
 const planned=name=>({total:group(name).length,matching:group(name).filter(r=>r.assigned===r.expected).length});
 const free=group('free'),signed=free.filter(r=>r.first);
 return {scenario:spec.id,seed,days:s.campaign.day-1,opening:planned('opening'),scheduled:planned('scheduled'),
  outside:group('outside').length,futureFree:group('futureFree').length,
  free:{total:free.length,signed:signed.length,matching:signed.filter(r=>r.first.faction===r.expected).length,
   stillServing:free.filter(r=>r.current===r.expected).length,unavailable:free.filter(r=>!r.surviving).length},rows};
}
console.log(JSON.stringify(scenarios.map(audit),null,2));
