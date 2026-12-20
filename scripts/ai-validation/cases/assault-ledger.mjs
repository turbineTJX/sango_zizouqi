import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';

// A fixed pair of real columns from the four-city checkpoint. This tests the
// supply decision without prescribing which roster the selector must prefer.
export async function exercise({source}){
 const load=f=>import(pathToFileURL(join(source,f+'.mjs')));
 const api={...await load('national-scenarios'),...await load('road-network'),...await load('officer-catalog')};
 const {buildLocalCampaignInput}=await load('scripts/ai-validation/local-campaign-cases');
 const input=buildLocalCampaignInput(api,'four-cities');
 if(!api.nationalScenario(input.spec.id))api.registerCampaignAuditScenario(input);
 const {validateCampaign,serializeCampaign}=await load('strategic-campaign');
 const {plannedCombatForce}=await load('ai-policy/faction-assessment');
 const {cityIntelligence,intelligenceWorld,armyVisible}=await load('strategic-vision');
 const {findCampaignRoute}=await load('campaign-routes');
 const {marchItinerary}=await load('strategic-movement');
 const {armySupplyCapacity}=await load('army-supply');
 const {localFoodUse}=await load('city-logistics');
 const {plannedGrain}=await load('strategic-intent');
 const {occupationSupply}=await load('ai-policy/occupation-supply');
 const {fieldFromCity}=await load('tests/helpers/field-campaign');
 const bytes=gunzipSync(await readFile(join(source,'tests/fixtures/assault-four-cities-643-day1801.json.gz')));
 const s=validateCampaign(JSON.parse(bytes));
 assert.equal(s.campaign.day,1801);assert.equal(s.campaign.scenarioId,input.spec.id);
 assert.equal(s.campaign.phase,'planning');assert.equal(s.campaign.allAI,true);
 const faction='cao',near='town-12',far='chenliu',objective='town-10';
 const roster=[
  [near,['person-656','person-301','person-42','person-632']],
  [far,['cao','person-337','person-291','chu','person-347','person-58']]
 ];
 return api.withOfficerLibrary(s.officerLibrary,()=>{
  const snapshot=serializeCampaign(s),city=(w,id)=>w.cities.find(c=>c.id===id);
  function forecast(w){
   const intel=cityIntelligence(w,objective,faction),view=intelligenceWorld(w,faction);
   assert.ok(intel.visible&&intel.owner==='yuan');
   const columns=roster.map(([cityId,officerIds])=>{
    const c=city(w,cityId),units=officerIds.map(id=>c.units.find(u=>u.id===id));
    assert.ok(c.owner===faction&&units.every(u=>u&&u.troops>0&&!u.scouting&&!u.mission));
    const force=plannedCombatForce(w,c,units),route=findCampaignRoute(view,cityId,objective,faction);
    const days=marchItinerary(view,cityId,route,force).days;
    return {cityId,officerIds,force,route,days};
   });
   assert.deepEqual(columns.map(c=>[c.days,armySupplyCapacity(c.force.units)]),[[37,6720],[52,17430]]);
   const force=plannedCombatForce(w,city(w,near),columns.flatMap(c=>c.force.units));
   return occupationSupply(w,{force,path:columns[0].route,target:intel.data,columns,approachDays:52,siegeDays:2,
    intelligence:{known:true,observedDay:intel.day},day:w.campaign.day});
  }
  const checks={},out=forecast(s);
  checks.fundedTwoRoadAssault=out.supply.feasible;
  // Even a successful occupation requires the full approach, siege and
  // execution buffer to have real food before any enemy grain is available.
  const required=out.supply.sourceRequirements;
  const demand=224*(37+12)+581*(52+12)-6720-17430;
  checks.fundedDeliveries=out.supply.delivered>=demand&&required.reduce((n,r)=>n+r.grain,0)===out.supply.delivered&&
   required.every(r=>city(s,r.cityId).owner===faction)&&roster.every(([id,ids],i)=>{
    const c=city(s,id),local=localFoodUse({...c,units:c.units.filter(u=>!ids.includes(u.id))});
    const draw=required.find(r=>r.cityId===id)?.grain||0;
    return draw>0&&draw+20*local+(i?17430:6720+15*224)<=c.grain;
   });
  checks.readOnlyAssault=snapshot===serializeCampaign(s);
  const changed=edit=>{const w=JSON.parse(snapshot);edit(w);return forecast(w).supply.feasible;};
  checks.keepsPromisedCargo=!changed(w=>{
   const c=city(w,far),courier=c.units.find(u=>!roster[1][1].includes(u.id));
   w.campaign.domestic.orders.push({kind:'transfer',faction,cityId:far,target:near,
    officerIds:[courier.id],cargo:{gold:0,grain:26000,manpower:0}});
   assert.equal(plannedGrain(w,far),26000);
  });
  checks.cannotBorrowEnemyGrain=!changed(w=>{
   city(w,far).grain=17430;city(w,near).grain=6720+15*224;
   city(w,objective).grain=80000;
  });
  checks.blockedLongRoadRejected=!changed(w=>{
   const blocker=fieldFromCity(w,objective,{ids:['shao']});
   blocker.location=api.adjacentCityPath(w,far,objective)[0];
   assert.ok(armyVisible(w,blocker,faction));
  });
  return checks;
 });
}
