import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// A sovereign buys grain from a seller whose entire staff has taken domestic
// posts. The approval must lead to a real escort, not an instant transfer.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {newCampaign,serializeCampaign,validateCampaign}=await load('tests/helpers/auto-domestic-campaign.mjs');
 const {fundCities}=await load('tests/resource-fixtures.mjs');
 const {diplomaticDay}=await load('tests/helpers/diplomacy-campaign.mjs');
 const {assignDiplomat,diplomaticOfficerCandidates,approveDiplomaticProposal,setDiplomaticGoal,lordCity}=await load('diplomacy.mjs');
 const {servingPeople}=await load('talent-core.mjs');
 const {assignmentFor}=await load('domestic.mjs');
 const recorded=validateCampaign(JSON.parse(await readFile(save,'utf8')));
 assert.equal(recorded.campaign.scenarioId,'guandu-200');
 const s=newCampaign(281,'guandu-200'),d=s.campaign.diplomacy;
 fundCities(s,9000);
 for(const pair of Object.keys(d.wars))if(pair.split(':').includes('cao'))d.relations[pair]=90;
 lordCity(s,'cao').grain=2000;
 s.grain=Math.floor(s.cities.filter(c=>c.owner==='cao').reduce((n,c)=>n+c.grain,0));
 assert.equal(setDiplomaticGoal(s,'buyGrain'),null);
 const rows=diplomaticOfficerCandidates(s,'cao','commerce'),o=rows.find(o=>!o.work)||rows[0];
 assert.ok(assignDiplomat(s,o.unit.id,'commerce',{choice:'now'}).applied);
 for(let i=0;i<10;i++)diplomaticDay(s);
 const p=d.proposals.find(q=>q.officerId===o.unit.id);
 assert.equal(p.status,'pending');
 assert.equal(p.approvals.cao,undefined);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
 const clause=p.clauses.find(c=>c.kind==='grain'),f=clause.from;
 const idle=new Set([...servingPeople(s).values()].filter(o=>o.faction===f&&!assignmentFor(s,o.unit.id)?.action).map(o=>o.unit.id));
 diplomaticDay(s);
 const officer=servingPeople(s).get(clause.carrierId);
 const escorted=officer?.faction===f&&officer.unit.mission?.projectId===p.id;
 return {
  signed:p.status==='signed',noTeleport:clause.delivered===0,
  realEscort:!!escorted,
  protectedWork:!officer||idle.has(officer.unit.id)&&!assignmentFor(s,officer.unit.id),
  roundTrip:serializeCampaign(validateCampaign(JSON.parse(serializeCampaign(s))))===serializeCampaign(s)
 };
}
