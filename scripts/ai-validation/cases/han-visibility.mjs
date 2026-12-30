import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// A controlled decision, not a campaign continuation. Only the unseen
// ownership of Gongsun Zan's last seat differs in the two input states.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {newCampaign,validateCampaign}=await load('strategic-campaign');
 const {settleRevolts}=await load('officer-revolt');
 const {activateScheduledScenarioPeople}=await load('talent-lifecycle');
 const {firstService,knownTalentWorld}=await load('talent-core');
 const {discoverTalent,talentCandidates}=await load('talent-search');
 const {retentionNeeded,preparePersonnelRetention}=await load('ai-policy/personnel-retention');
 const {cityVisible}=await load('strategic-vision');
 const {observeFixtureCity}=await load('tests/helpers/observed-city');
 const checks={};
 if(save)checks.naturalObserver=validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI===true;
 const s=newCampaign(417,'yellow-184',undefined,{allAI:true}),camp=s.campaign;
 for(let day=40;day<=190;day+=10){camp.day=day;s.turn=day/10;settleRevolts(s);}
 const house=leader=>camp.revolts.foundings.find(h=>h.leader===leader).id;
 const liu=house('person-636'),zan=house('person-181'),id='person-396';
 const home='town-3',seat='atlas-liucheng',town=(world,key)=>world.cities.find(c=>c.id===key);
 const person=camp.domestic.people.find(p=>p.id===id);
 camp.day=person.debutDay;s.turn=Math.ceil(camp.day/10);
 activateScheduledScenarioPeople(s);
 assert.equal(person.status,'FREE');
 person.cityId=home;camp.talent.records[id].phase='SEEK';
 for(const c of s.cities)if(c.owner===zan&&c.id!==seat)c.owner='force-30';
 assert.ok(discoverTalent(s,id,liu));
 function decision(lost,{observed=false,known=true}={}){
  const world=structuredClone(s),city=town(world,home);
  if(lost)town(world,seat).owner='force-30';
  if(observed)observeFixtureCity(world,seat,liu);
  if(!known)delete world.campaign.talent.knowledge[liu][id];
  assert.equal(cityVisible(world,seat,liu),observed);
  assert.equal(firstService(world,id),lost?liu:zan);
  assert.equal(retentionNeeded(world,city),false);
  const view=knownTalentWorld(world,liu);
  const visible=JSON.stringify(view);
  const lead=talentCandidates(view,city,'hire').find(p=>p.id===id);
  preparePersonnelRetention(world,city);
  const assigned=world.campaign.domestic.assignments.filter(a=>a.cityId===home&&a.direction==='talent');
  return {visible,interest:lead?.check.interest??0,actor:assigned[0]?.officerId??null};
 }
 const held=decision(false),lost=decision(true);
 checks.sameInformation=held.visible===lost.visible&&held.interest>0&&held.interest===lost.interest;
 checks.localApplicant=!!lost.actor;
 checks.hiddenPatron=held.actor===lost.actor;
 checks.noLead=decision(true,{known:false}).actor===null;
 checks.observedPatron=decision(false,{observed:true}).actor===null;
 // Public ruler traits are part of the same observed world. The flag of
 // the Yellow Turbans must not mask a player's edit to its leader.
 const {withOfficerLibrary,OFFICER_BY_ID}=await load('officer-catalog');
 const {emptyOfficerLibrary,officerEdit}=await load('officer-library-data');
 const {factionStrategicProfile}=await load('strategic-ai');
 const {strategicContext}=await load('strategic-context');
 const {frontierProfile,hanFront}=await load('ai-policy/han-fronts');
 for(const initiative of [0,100]){
  const pack={...emptyOfficerLibrary(),officers:[{...officerEdit(OFFICER_BY_ID['person-404']),
   strategyTraits:{initiative,temperament:41,attachment:50}}]};
  withOfficerLibrary(pack,()=>{
   const world=newCampaign(417,'yellow-184',undefined,{allAI:true});
   const ctx=strategicContext(world,'force-30');
   const profile=frontierProfile(world,ctx,factionStrategicProfile(world,'force-30'));
   assert.equal(profile.rivals['force-29'].initiative,initiative);
   const score=hanFront(ctx,profile)(null,'atlas-jingxing')?.score??0;
   checks['publicRuler'+initiative]=initiative===0?score<0:score>0;
  });
 }
 return checks;
}
