// node scripts/audit-late-reinforcement.mjs <sourceRoot> <campaign-save.json> <days> <result.json>
// Independent paired observation. The loaded simulation only receives normal daily advances.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {warTempoReport} from './war-tempo-report.mjs';

const [root,input,length,out]=process.argv.slice(2),days=Number(length);
assert.ok(root&&input&&out&&Number.isSafeInteger(days)&&days>0&&resolve(input)!==resolve(out));
const url=file=>pathToFileURL(resolve(root,file+'.mjs')).href;
const sum=(rows,fn)=>rows.reduce((n,x)=>n+fn(x),0);
const pct=(n,total)=>total?Number((100*n/total).toFixed(2)):null;
const turns=[],departures=[],captures=[],pressure=[],battles=new Map();
let s,seen,credit;
// Observe gross paid additions before the city's per-turn counter resets.
// This includes troop allocation increases, direct mustering and completed refills.
// Returns and disbanding are not negative drafts. Recurring intake is separate.
globalThis.auditReinforcement={
 draft(world,c){if(world===s)credit.drafted+=c.drafted;},
 harvest(world,c,before,income){
  if(world!==s||c.owner==='neutral')return;
  credit.potential+=income.manpower;
  credit.received+=c.manpower-before.manpower;
 },
 march(world){
  if(world!==s)return;
  for(const a of world.armies){
   if(a.disbanded||a.defense||seen.has(a.id))continue;
   seen.add(a.id);
   const units=a.units.filter(u=>u.troops>0);
   if(!units.length)continue;
   departures.push({day:world.campaign.day,id:a.id,faction:a.faction,home:a.homeCity,target:a.target,
    task:a.task,offensive:['出征','择敌出征'].includes(a.task),units:units.length,troops:sum(units,u=>u.troops)});
  }
 }
};
const observer=registerHooks({load(file,context,next){
 const module=next(file,context);
 if(file!==url('strategic-campaign'))return module;
 let source=Buffer.from(module.source).toString();
 const settlement='const result=settleCityEconomy(s,c,besieged?{income:{gold:0,grain:0,manpower:0}}:{}),income=result.income;';
 for(const [marker,replacement] of [
  ['c.drafted=0;','globalThis.auditReinforcement.draft(s,c);c.drafted=0;'],
  [settlement,settlement+'globalThis.auditReinforcement.harvest(s,c,before,income);'],
  ['moveArmies(s);','globalThis.auditReinforcement.march(s);moveArmies(s);']
 ]){
  assert.equal(source.split(marker).length,2,'Review observation point '+marker);
  source=source.replace(marker,replacement);
 }
 return {...module,source};
}});
const {advanceCampaignDay,validateCampaign,serializeCampaign}=await import(url('strategic-campaign'));
observer.deregister();
const {supportedSoldiers}=await import(url('economy'));
const {ECONOMY_RULES}=await import(url('data/design/economy-rules'));
const bytes=readFileSync(input),sha=raw=>createHash('sha256').update(raw).digest('hex');
s=validateCampaign(JSON.parse(bytes));
assert.equal(s.campaign.allAI,true);
const startDay=s.campaign.day,end=startDay+days,owners=new Map(s.cities.map(c=>[c.id,c.owner]));
seen=new Set(s.armies.map(a=>a.id));
credit={drafted:-sum(s.cities,c=>c.drafted),potential:0,received:0};
function stock(day){
 const cities=s.cities.filter(c=>c.owner!=='neutral'),units=cities.map(c=>supportedSoldiers(s,c));
 return {day,cities:cities.length,men:sum(cities,c=>c.manpower),
  high:cities.filter(c=>10*c.manpower>=9*ECONOMY_RULES.capacity.manpowerMax).length,
  gold:sum(cities,c=>c.gold),grain:sum(cities,c=>c.grain),
  troops:sum(units,u=>u.troops),wounded:sum(units,u=>u.wounded)};
}
const initial=stock(startDay-1);
function observeBattles(){
 for(const b of [...s.campaign.battles,...s.campaign.archive]){
  if(b.endedDay!=null&&b.endedDay<startDay||!Number.isFinite(b.startedDay))continue;
  const prev=battles.get(b.id);
  battles.set(b.id,{id:b.id,startedDay:b.startedDay,endedDay:b.endedDay??prev?.endedDay,
   kind:b.kind??prev?.kind,city:b.cityId??prev?.city,banditCampId:b.banditCampId??prev?.banditCampId??null});
 }
}
observeBattles();
while(s.campaign.day<end&&!s.finished){
 const day=s.campaign.day;
 advanceCampaignDay(s);
 assert.equal(s.campaign.day,day+1);
 observeBattles();
 for(const c of s.cities){
  const from=owners.get(c.id);
  if(from!==c.owner){captures.push({day,city:c.id,from,to:c.owner});owners.set(c.id,c.owner);}
  if(c.owner!=='neutral'&&(c.hunger||c.payroll.arrears))pressure.push({day,kind:'city',id:c.id,hunger:c.hunger,arrears:c.payroll.arrears});
 }
 for(const a of s.armies)if(!a.disbanded&&a.hunger)pressure.push({day,kind:'army',id:a.id,hunger:a.hunger});
 if(day%10===0){
  turns.push({...stock(day),...credit});
  credit={drafted:0,potential:0,received:0};
 }
}
delete globalThis.auditReinforcement;
const saved=serializeCampaign(s);
assert.ok(serializeCampaign(validateCampaign(JSON.parse(saved)))===saved,'Save round-trip changed the final state');
const completedDay=s.campaign.day,final=stock(completedDay-1),events=[...battles.values()];
const run={metrics:{startDay,completedDay},battleStarts:events,battles:events.filter(b=>b.endedDay!=null),
 departures,captures,hunger:pressure.filter(x=>x.hunger),planTrace:[]};
// Use a single continuous interval for the headline gap, including both window edges.
const window=warTempoReport(run,{earlyLastTurn:Math.ceil(completedDay/10),campaignLastTurn:Math.ceil(completedDay/10)+1}).phases[0];
const cityTurns=sum(turns,t=>t.cities),potential=sum(turns,t=>t.potential),received=sum(turns,t=>t.received);
const raids=departures.filter(a=>a.offensive);
const summary={startDay,through:completedDay-1,days:completedDay-startDay,finished:s.finished,
 drafted:sum(turns,t=>t.drafted)+credit.drafted+sum(s.cities,c=>c.drafted),
 cityTurns,meanReserves:cityTurns?Math.round(sum(turns,t=>t.men)/cityTurns):null,
 highReservePct:pct(sum(turns,t=>t.high),cityTurns),potential,received,reserveLossPct:pct(potential-received,potential),
 departures:departures.length,offensiveDepartures:raids.length,offensiveUnits:sum(raids,a=>a.units),offensiveTroops:sum(raids,a=>a.troops),
 startedBattles:window.startedBattles,battles:window.settledBattles,banditBattles:window.banditBattles,
 longestQuietTurns:window.longestQuietTurns,activeTurns:window.battleActiveTurns,captures:captures.length,
 hostileCaptures:captures.filter(c=>c.from!=='neutral'&&c.to!=='neutral').length,
 cityHungerDays:window.cityHungerDays,armyHungerDays:window.armyHungerDays,arrearsDays:pressure.filter(x=>x.arrears).length,
 troops:final.troops,wounded:final.wounded};
const phases=warTempoReport(run).phases.map(({phase,observedTurns,startedBattles,settledBattles,longestQuietTurns})=>
 ({phase,observedTurns,startedBattles,settledBattles,longestQuietTurns}));
mkdirSync(dirname(resolve(out)),{recursive:true});
writeFileSync(out,JSON.stringify({scenario:s.campaign.scenarioId,requestedDays:days,inputHash:sha(bytes),finalHash:sha(saved),
 checked:true,summary,initial,final,turns,phases,departures,battles:events,captures,pressure},null,2)+'\n');
console.log(JSON.stringify(summary));
