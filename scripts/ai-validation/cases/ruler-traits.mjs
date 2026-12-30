import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Use the natural observer as the control. Each variant is a new game with
// a user-edited ruler, never a change to the running campaign's units.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {newCampaign,validateCampaign,serializeCampaign}=await load('strategic-campaign');
 const {factionStrategicProfile}=await load('strategic-ai');
 const {withOfficerLibrary,OFFICER_BY_ID}=await load('officer-catalog');
 const {emptyOfficerLibrary,officerEdit}=await load('officer-library-data');
 const {strategyTraits}=await load('officer-strategy');
 const {strategicContext}=await load('strategic-context');
 const {chooseFactionStrategy,newFactionStrategy}=await load('strategic-policy');
 const control=validateCampaign(JSON.parse(await readFile(save,'utf8')));
 assert.equal(control.campaign.scenarioId,'coalition-190');
 const checks={};
 const original=strategyTraits(OFFICER_BY_ID.cao);
 const keepsDefault=()=>JSON.stringify(factionStrategicProfile(control,'cao').traits)===JSON.stringify(original);
 checks.original=keepsDefault();
 for(const initiative of [0,100]){
  const traits={initiative,temperament:50,attachment:0};
  const pack={...emptyOfficerLibrary(),officers:[{...officerEdit(OFFICER_BY_ID.cao),strategyTraits:traits}]};
  const bytes=withOfficerLibrary(pack,()=>serializeCampaign(newCampaign(control.seed,'coalition-190','cao',{allAI:true})));
  const restored=validateCampaign(JSON.parse(bytes));
  withOfficerLibrary(restored.officerLibrary,()=>{
   assert.deepEqual(strategyTraits(OFFICER_BY_ID.cao),traits);
   const profile=factionStrategicProfile(restored,'cao');
   checks['edited'+initiative]=Object.entries(traits).every(([k,v])=>profile.traits[k]===v);
   // Keep both admitted alternatives fixed and vary initiative alone.
   const ctx=strategicContext(restored,'cao');
   const offer=(targetCity,assaultDays)=>({kind:'capture',staging:'chenliu',targetCity,
    targetFaction:ctx.territory.cities.find(c=>c.id===targetCity).owner,
    score:50,assaultDays,ready:true,reason:'评估行程'});
   const decide=()=>chooseFactionStrategy(ctx,profile,newFactionStrategy(),
    [offer('town-12',5),offer('xuchang',30)],{algorithms:restored.campaign.ai.algorithms}).goal.targetCity;
   checks['range'+initiative]=decide()===(initiative?'xuchang':'town-12');
   checks['readOnly'+initiative]=serializeCampaign(restored)===bytes;
  });
 }
 checks.isolated=keepsDefault();
 // An administrative assignment opened a new trip the day after the
 // Changsha notice. Isolate that decision, including the local alternative.
 const {personnelDepartureError}=await load('ai-policy/frontline-garrison');
 const court=newCampaign(417,'yellow-184',undefined,{allAI:true}),camp=court.campaign;
 const base=court.cities.find(c=>c.id==='town-32');
 camp.day=171;court.turn=18;
 const consider=target=>{
  const person=camp.domestic.people.find(p=>p.status==='FREE'&&p.cityId===target);
  assert.ok(person);
  camp.talent.knowledge[base.owner][person.id]={locationConfirmed:true,lastKnownCityId:target};
  const actor={officerId:'person-117'};
  return personnelDepartureError('startDomesticAction',[court,actor,base,{key:'hire',cost:180,targetId:person.id}]);
 };
 assert.equal(consider('town-24'),null);
 camp.revolts.warnings['person-366']={kind:'mandate',parent:base.owner,city:base.id,day:170};
 checks.handover=!!consider('town-24');
 checks.local=consider(base.id)===null;
 camp.allAI=false;camp.playerFaction=base.owner;
 checks.player=consider('town-24')===null;
 return checks;
}
