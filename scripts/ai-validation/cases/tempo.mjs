import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {exercise as scouts} from './frontier-scouts.mjs';
import {exercise as muster} from './visible-muster.mjs';
import {exercise as columns} from './long-column.mjs';

export async function baggage({source}){
 const load=name=>import(pathToFileURL(join(source,name+'.mjs')));
 const {planningFront}=await load('tests/helpers/strategic-planning');
 const {offensiveFacts}=await load('strategic-ai');
 const {assessRecoveryCapacity}=await load('ai-policy/pool-recovery');
 const {armySupplyCapacity}=await load('army-supply');
 const {localFoodUse}=await load('city-logistics');
 const {serializeCampaign}=await load('strategic-campaign');
 const {s,home,target}=planningFront(),units=home.units.slice(0,3);
 home.wounded=201;
 const before=serializeCampaign(s),checks={};
 for(const [label,assaultDays] of [['near',1],['far',19]]){
  const {facts}=offensiveFacts(s,{faction:home.owner,staging:home,target,groups:[{c:home,units,days:0}],assaultDays,siegeDays:2});
  const input=facts.recoveryInputs,c=input.cities[0],days=input.returnDays;
  // Isolate rations. Keep unrelated depot draws and the city's wounded.
  c.dailyFood+=31;
  Object.assign(c,{operations:[],incoming:[],income:{grain:0,gold:0,manpower:0}});
  const result=()=>assessRecoveryCapacity(input,0);
  const daily=localFoodUse(home)-localFoodUse({...home,units:home.units.slice(3)});
  const roads=facts.supply.sourceRequirements.find(r=>r.cityId===home.id)?.grain||0;
  const paid=Math.min(armySupplyCapacity(units),Math.max(0,days*daily-roads));
  const expected=c.dailyFood*(days+result().horizonDays)-paid;
  checks[label+'LoadSeparate']=c.grain===home.grain-home.budget.grainReserve-armySupplyCapacity(units);
  checks[label+'NetRations']=facts.supply.feasible&&result().rows[0].required.grain===expected;
  c.grain=expected;
  checks[label+'Funded']=result().feasible;
  c.grain--;
  checks[label+'NoFreeFood']=!result().feasible;
 }
 checks.forecastReadOnly=serializeCampaign(s)===before;
 return checks;
}

export async function exercise(input){
 const checks={};
 if(input.save){
  const api=await import(pathToFileURL(join(input.source,'strategic-campaign.mjs')));
  const s=api.validateCampaign(JSON.parse(await readFile(input.save,'utf8')));
  const again=api.validateCampaign(JSON.parse(api.serializeCampaign(s)));
  api.advanceCampaignDay(s);api.advanceCampaignDay(again);
  checks.naturalContinuation=api.serializeCampaign(s)===api.serializeCampaign(again);
 }
 for(const run of [muster,columns,baggage,scouts])Object.assign(checks,await run(input));
 return checks;
}
