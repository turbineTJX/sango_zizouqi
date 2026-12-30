import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source,save}){
 const load=f=>import(pathToFileURL(join(source,f+'.mjs')));
 const {newCampaign,advanceCampaignDay,validateCampaign,serializeCampaign}=await load('strategic-campaign');
 const {strategicContext}=await load('strategic-context');
 const {factionStrategicProfile}=await load('strategic-ai');
 const {chooseFactionStrategy,newFactionStrategy}=await load('strategic-policy');
 const {residentOfficer}=await load('city-personnel');
 const s=validateCampaign(JSON.parse(await readFile(save,'utf8')));
 assert.equal(s.campaign.scenarioId,'yellow-184');
 assert.ok(s.campaign.allAI);
 const checks={},before=serializeCampaign(s);
 // Deliberately isolate the last choice between two already-admitted
 // alternatives. Real admission, travel and fighting are observed separately.
 function compare(faction,staging,objective,other){
  const context=strategicContext(s,faction),profile=factionStrategicProfile(s,faction);
  const owner=id=>context.territory.cities.find(c=>c.id===id).owner;
  assert.equal(owner(staging),faction);assert.equal(owner(objective),owner(other));
  const option=(targetCity,score)=>({kind:'capture',targetFaction:owner(targetCity),targetCity,
   staging,score,ready:true,reason:'前线选择'});
  const decide=(score,plan=null)=>chooseFactionStrategy(context,profile,newFactionStrategy(),
   [option(other,50),option(objective,score)],{algorithms:s.campaign.ai.algorithms,activePlan:plan}).goal.targetCity;
  checks[faction+'-front']=decide(48)===objective;
  checks[faction+'-cost']=decide(1)===other&&decide(-1)===other;
  checks[faction+'-continuity']=decide(51,{id:1,target:other,staging,reason:'在途'})===other;
 }
 compare('force-30','chenliu','xuchang','town-12');
 compare('force-29','town-12','chenliu','town-10');
 // Compare one trait at a time. Two admitted fronts are identical except
 // for reach, public initiative or a known friendship respectively.
 const base=strategicContext(s,'force-30');
 function choice(axis,n){
  const a=axis==='rival'?'force-29':'left',b='right';
  const context={...base,faction:'home',ownCities:[{id:'seat',troops:8000,shortages:{grain:0,gold:0}}],
   enemies:[],neighbors:[a,b],hostile:{[a]:axis!=='attachment',[b]:axis!=='attachment'},critical:false,
   territory:{cities:[{id:'seat',owner:'home'},{id:'west',owner:a},{id:'east',owner:b}],edges:[['seat','west'],['seat','east']]}};
  const traits={initiative:axis==='rival'?100:50,temperament:50,attachment:50};
  if(axis!=='rival')traits[axis]=n;
  const profile={...factionStrategicProfile(s,'force-30'),lordId:'unlisted',scenarioId:'yellow-184',traits,rivals:{[a]:{initiative:axis==='rival'?n:50,attachment:50}},ties:{[a]:axis==='attachment'?90:50,[b]:50}};
  const offer=(f,targetCity,score,assaultDays)=>({kind:'capture',targetFaction:f,staging:'seat',targetCity,score,assaultDays,ready:true,reason:'前线选择'});
  return chooseFactionStrategy(context,profile,newFactionStrategy(),[
   offer(a,'west',axis==='attachment'?52:48,axis==='initiative'?30:5),offer(b,'east',50,5)
  ],{algorithms:s.campaign.ai.algorithms}).goal.targetCity;
 }
 for(const axis of ['initiative','rival','attachment']){
  checks[axis]=choice(axis,0)===(axis==='attachment'?'west':'east')&&choice(axis,100)===(axis==='attachment'?'east':'west');
 }
 checks.readOnly=before===serializeCampaign(s);
 // In the natural opening the court had sent both officers to outlying
 // wards by the end of the first turn. Exercise the complete turn again.
 const fresh=newCampaign(s.seed,'yellow-184','force-30',{allAI:true});
 for(let n=0;n<10;n++)advanceCampaignDay(fresh);
 checks.regionalCommanders=residentOfficer(fresh,'shao')?.location==='town-4'&&
  residentOfficer(fresh,'person-366')?.location==='town-32';
 checks.roundTrip=serializeCampaign(validateCampaign(JSON.parse(serializeCampaign(fresh))))===serializeCampaign(fresh);
 return checks;
}
