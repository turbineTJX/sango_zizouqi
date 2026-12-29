// Independent, unmodified campaign. Read the actual ledger, never the AI's
// rankings or a constructed offer. Validate the first day after each handover.
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {evaluateDiplomaticProposal} from '../diplomatic-proposals.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';

const [scenario='wan-197',seed='73202',days='360']=process.argv.slice(2);
assert.ok([seed,days].every(s=>Number.isSafeInteger(Number(s))&&Number(s)>0));
const s=newCampaign(Number(seed),scenario,undefined,{allAI:true});
const seen=new Map();
const reload=()=>validateCampaign(JSON.parse(serializeCampaign(s)));
let copy;
console.log({scenario,seed,days});
for(let elapsed=1;elapsed<=Number(days)&&!s.finished;elapsed++){
 const before=s.campaign.day;
 advanceCampaignDay(s);
 assert.equal(s.campaign.day,before+1);
 if(copy){
  advanceCampaignDay(copy);
  assert.ok(serializeCampaign(copy)===serializeCampaign(s),'读档后下一日分歧');
  copy=null;
 }
 const d=s.campaign.diplomacy;
 for(const p of [...d.proposals,...d.contracts]){
  if(p.goal!=='submission'||seen.get(p.id)===p.status)continue;
  const {lord,patron,territory}=p.clauses[1];
  seen.set(p.id,p.status);
  const outcome=s.campaign.activity.nodes.filter(n=>n.result?.proposalId===p.id&&n.faction===p.factions[0]&&['failed','city'].includes(n.phase)).at(-1);
  console.log(JSON.stringify({day:before,id:p.id,status:p.status,from:OFFICER_BY_ID[patron].name,to:OFFICER_BY_ID[lord].name,
   assessmentAtContact:p.status==='pending'?evaluateDiplomaticProposal(s,p,p.factions[1]):undefined,
   accession:s.campaign.court.accessions[p.factions[1]]?.day,holdings:territory.length,cost:p.clauses[0].amount,outcome:outcome?.text}));
  if(p.status==='completed'){
   assert.ok(p.factions.every(f=>p.approvals[f].controller==='ai'));
   assert.ok(!s.cities.some(c=>c.owner===p.factions[1]));
   copy=reload();
  }
 }
 if(elapsed%60===0)console.log({elapsed,accessions:s.campaign.court.accessions,battles:s.campaign.battles.length+s.campaign.archive.length});
}
reload();
console.log({lastDay:s.campaign.day-1,offers:Object.fromEntries(seen)});
