import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {newCampaign,serializeCampaign,validateCampaign,advanceCampaignDay}=await load('strategic-campaign');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);
 const {diplomaticCandidates,diplomaticOpening,evaluateDiplomaticProposal}=await load('diplomatic-proposals');
 const {diplomaticAccessError}=await load('diplomatic-access');
 const {diplomaticAIPlan}=await load('ai-policy/diplomatic-appointments');
 const {diplomaticPriorities}=await load('ai-policy/diplomatic-purpose');
 const {cityIntelligence}=await load('strategic-vision');
 const s=newCampaign(281,'changban-208',undefined,{allAI:true}),f='sunquan',g='force-2';
 const before=serializeCampaign(s);
 const envoy='person-114',homeCity=s.cities.find(c=>c.units.some(u=>u.id===envoy)).id;
 const a={faction:f,direction:'negotiation',homeCity,officerId:envoy};
 const attempts=()=>diplomaticCandidates(s,a).filter(x=>x.goal==='alliance'&&x.other===g);
 const force=x=>x.clauses.find(c=>c.kind==='deploy');
 const rows=attempts(),offer=rows.find(force),c=force(offer);
 const {proposal:p,error}=diplomaticOpening(s,a,offer);
 const aim=diplomaticPriorities(s,f)(offer),[first]=diplomaticAIPlan(s,f);
 const origin=s.cities.find(t=>t.id===c.cityId);
 const checks={
  ownedTroops:c.from===f&&c.to===g&&c.enemy==='cao'&&c.task==='defend'&&c.officerIds.every(id=>origin.units.some(u=>u.id===id&&u.troops>0)),
  retainGuard:origin.units.some(u=>u.troops>0&&!c.officerIds.includes(u.id)),
  realRoute:c.days>0&&c.route.at(-1)===c.targetId&&s.cities.find(t=>t.id===c.targetId).owner===g,
  noForeignSight:!cityIntelligence(s,c.targetId,f).visible,
  ordinaryOption:rows.some(x=>!force(x)),
  affordable:!error&&[f,g].every(id=>evaluateDiplomaticProposal(s,p,id).approve),
  requestedAidStillLocked:!!diplomaticAccessError(s,{...p,clauses:p.clauses.map(x=>x===force(p)?{...x,from:g,to:f}:x)}),
  ordinaryEnvoyStillLocked:!!diplomaticAccessError(s,{...p,officerId:'person-246'}),
  judgeForwardDefense:!!aim&&aim.priority>72,
  preferRelief:first?.goal==='alliance'&&first.target===g&&first.score>0&&first.reason===aim?.reason,
  purePreview:serializeCampaign(s)===before
 };
 for(const city of s.cities.filter(t=>t.owner===g))for(const u of city.units)u.troops=1;
 checks.hiddenGarrisonIgnored=JSON.stringify(attempts().find(force))===JSON.stringify(offer);
 for(const city of s.cities.filter(t=>t.owner===f))city.grain=0;
 checks.noFoodNoOffer=!attempts().some(force);
 // The roster can change between a preview and the actual appointments.
 // Require a real agreed column, regardless of which eligible envoy went.
 const live=newCampaign(281,'changban-208',undefined,{allAI:true});
 for(let i=0;i<14;i++)advanceCampaignDay(live);
 const contract=live.campaign.diplomacy.contracts.find(q=>q.status==='signed'&&q.goal==='alliance'&&q.factions[0]===f&&q.factions[1]===g&&force(q));
 const task=contract&&force(contract),army=task&&live.armies.find(x=>x.id===task.armyId&&x.faction===f);
 checks.actualDeparture=!!army&&army.diplomaticTask?.contractId===contract.id&&army.diplomaticTask.recipient===g&&
  army.diplomaticTask.enemy===c.enemy&&army.target===task.targetId&&task.route.at(-1)===army.target&&army.supply>0&&army.units.some(u=>u.troops>0);
 validateCampaign(JSON.parse(serializeCampaign(live)));
 return checks;
}
