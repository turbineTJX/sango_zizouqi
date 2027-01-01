import test from 'node:test';
import assert from 'node:assert/strict';
import {advancePersonnel} from '../personnel-movement.mjs';
import {newCampaign,serializeCampaign,validateCampaign,transferOfficer} from '../strategic-campaign.mjs';
import {factionLord,servingPeople} from '../talent-core.mjs';
import {settleCourt,decideCourt,pendingCourt} from '../succession.mjs';
import {officerLossResult,fateRoll,resolveOfficerLoss} from '../officer-fates.mjs';
import {advanceDiplomacy,setDiplomaticGoal,assignDiplomat,diplomaticCandidates,prepareDiplomaticProposal,lordCity} from '../diplomacy.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {cancelUnsignedProposal} from '../diplomatic-operations.mjs';
import {beginReturn} from '../diplomatic-travel.mjs';
import {finishDomesticDay} from '../domestic.mjs';

const heir='person-332'; // 曹休，官渡开局在仕血亲中按功绩排序的第一人。
const reload=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const unit=s=>servingPeople(s).get(heir).unit;
function appoint(allAI){
 const s=newCampaign(23,'guandu-200','cao',{allAI}),options={faction:'cao',scheduled:allAI};
 // 曹休开局驻谯县府，先调回有金库的主城再任使臣。
 assert.equal(transferOfficer(s,heir,'xuchang',{faction:'cao',scheduled:true}),null);
 const officer=s.campaign.idle.find(o=>o.unit.id===heir);
 for(let day=0;day<60&&officer.destination;day++)advancePersonnel(s,officer);
 assert.equal(officer.location,'xuchang');
 assert.equal(setDiplomaticGoal(s,'peace','sunce',options),null);
 assert.ok(assignDiplomat(s,heir,'negotiation',{...options,choice:'now'}).applied);
 return s;
}
function succeed(s){
 const {unit,faction,location}=servingPeople(s).get('cao'),enemy='yuan';
 let eventId;
 for(let i=0;i<10000;i++){
  const key='loss:cao:'+i;
  if(officerLossResult(fateRoll(s,key),enemy)==='DEAD'){eventId=key;break;}
 }
 assert.ok(eventId);
 assert.equal(resolveOfficerLoss(s,{unit,faction,location,enemy,eventId}),'DEAD');
 settleCourt(s);
 if(!s.campaign.allAI){
  const q=pendingCourt(s);
  assert.equal(decideCourt(s,q.key,q.kind,heir),null);
 }
 assert.equal(factionLord(s,'cao'),heir);
 return reload(s);
}
function advanceEnvoyDay(s){
 finishDomesticDay(s);s.campaign.phase='executing';s.campaign.day++;
 advanceDiplomacy(s);
}

for(const allAI of [false,true])test((allAI?'纯 AI':'玩家')+'继位时解除新君的待命外交委任，读档后不再出使',()=>{
 const s=appoint(allAI),post=diplomaticAssignment(s,heir);
 assert.equal(post.projectId,null);
 const t=succeed(s);
 assert.ok(!diplomaticAssignment(t,heir));
 advanceDiplomacy(t);
 assert.ok(!unit(t).mission);
 assert.equal(lordCity(t,'cao').id,post.homeCity);
 assert.ok(!t.campaign.diplomacy.proposals.some(p=>p.officerId===heir));
});

test('使臣途中继位保留提案及行程，读档后按原路返城才解除旧委任',()=>{
 const s=appoint(false),post=diplomaticAssignment(s,heir);
 const terms=diplomaticCandidates(s,post).find(c=>c.goal==='peace'&&c.other==='sunce');
 assert.ok(terms);
 const p=prepareDiplomaticProposal(s,post,terms);
 advanceEnvoyDay(s);
 const mission=structuredClone(unit(s).mission);
 assert.equal(mission.phase,'outbound');
 assert.ok(mission.progress>0||mission.location!==mission.homeCity);
 const t=succeed(s);
 assert.deepEqual(unit(t).mission,mission);
 assert.equal(t.campaign.diplomacy.proposals.find(x=>x.id===p.id).status,'outbound');
 assert.equal(diplomaticAssignment(t,heir)?.projectId,p.id);
 // 正常撤回未签提案，不用“解除委任”命令替被测逻辑清理职位。
 cancelUnsignedProposal(t,p.id);beginReturn(t,unit(t));
 assert.equal(unit(t).mission.phase,'return');
 for(let n=0;n<3&&unit(t).mission;n++)advanceEnvoyDay(t);
 assert.ok(!diplomaticAssignment(t,heir));
 assert.ok(!unit(t).mission);
 assert.equal(lordCity(reload(t),'cao').id,mission.homeCity);
});
