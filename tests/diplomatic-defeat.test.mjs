import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {approveAndSign,proposeDiplomatic,stationDiplomaticRuler} from './helpers/diplomacy-campaign.mjs';
import {cancelDomestic,reconcileDomestic} from '../domestic.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {lordCity} from '../diplomacy.mjs';
import {noteTalentCityCapture,processTalentDefeats,welcomeBanditTalent} from '../talent-lifecycle.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {servingPeople} from '../serving-people.mjs';

function dispatch(){
 const s=newCampaign(417,'coalition-190','cao'),other='force-2';
 stationDiplomaticRuler(s,other);
 lordCity(s,other).gold=50000;
 const {p,o}=proposeDiplomatic(s,{goal:'funding',direction:'commerce',other,clauses:[
  {kind:'gold',from:other,to:'cao',amount:500},
  {kind:'gold',from:'cao',to:other,amount:605,deferred:true,dueOffset:60}
 ]});
 return {s,p,id:o.unit.id};
}
function displace(s,id){
 const a=diplomaticAssignment(s,id);
 assert.ok(a.projectId);
 const origin=s.cities.find(c=>c.id===a.homeCity);
 for(const unit of origin.units)s.campaign.idle.push({unit,faction:'cao',location:origin.id,destination:null,remainingDays:0});
 origin.units=[];origin.governor=null;origin.owner='yuan';
 noteTalentCityCapture(s,'cao','yuan','fall');
 processTalentDefeats(s,cancelDomestic);
 reconcileDomestic(s);syncResourceTotals(s);
 assert.equal(diplomaticAssignment(s,id),undefined);
 assert.equal(servingPeople(s).has(id),false);
 const [free]=s.campaign.domestic.people.filter(p=>p.id===id);
 assert.equal(free.status,'FREE');
 assert.equal(free.unit.mission,undefined);
 return a;
}

test('出使途中失去最后一座主城，转在野同时撤销未签公文及旧委任',()=>{
 const {s,p,id}=dispatch();
 assert.equal(p.status,'outbound');
 displace(s,id);
 assert.equal(p.status,'cancelled');
 validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('灭亡前已签借款保留，旧档中流离的使者改仕时不再占用两份差事',()=>{
 const {s,p,id}=dispatch();
 approveAndSign(s,p);
 assert.equal(servingPeople(s).get(id).unit.mission.phase,'return');
 const signed=structuredClone(p),post=displace(s,id);
 assert.deepEqual(p,signed);
 // Before this fix an old appointment could still be saved for a free officer.
 s.campaign.diplomacy.assignments.push(post);
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 restored.campaign.day=restored.campaign.talent.records[id].hardWaitUntilDay;
 lordCity(restored,'yuan').gold=50000;
 assert.ok(welcomeBanditTalent(restored,id,'yuan','town-4','北境'));
 assert.equal(diplomaticAssignment(restored,id),undefined);
 assert.equal(restored.campaign.domestic.people.some(f=>f.id===id),false);
 const o=servingPeople(restored).get(id);
 assert.equal(o.faction,'yuan');assert.equal(o.destination,'town-4');
 assert.deepEqual(restored.campaign.diplomacy.contracts.find(t=>t.id===p.id),signed);
});
