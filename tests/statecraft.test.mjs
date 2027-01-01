import assert from 'node:assert/strict';
import test from 'node:test';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {advanceDiplomacy,validateDiplomacy,signProposal,setDiplomaticGoal,diplomaticOfficerCandidates,diplomaticCandidates,approveDiplomaticProposal} from '../diplomacy.mjs';
import {diplomaticOpening,clauseError,reviewFinalProposal} from '../diplomatic-proposals.mjs';
import {diplomaticPair,diplomaticProtection,militaryAidRestricted,factionsAllied,factionsHostile} from '../diplomacy-relations.mjs';
import {diplomaticAccessError,diplomaticRelation} from '../diplomatic-access.mjs';
import {cityIntelligence,receivedDispatch,exchangeDispatches,dispatchOffers} from '../strategic-vision.mjs';
import {approachBriefing,departureCoverage} from '../strategic-command.mjs';
import {earnEndorsement,projectNeed,talentEligibility,talentKey} from '../talent-core.mjs';
import {resolveTalentOffers,startTalentProject} from '../talent-lifecycle.mjs';
import {cancelDomestic} from '../domestic.mjs';
import {captureMethod} from '../ai-policy/faction-coordination.mjs';
import {dispatchScout} from '../scouting.mjs';
import {setRelationshipType} from '../relationships.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';
import {readyTalent} from './helpers/talent.mjs';
import {createScenarioDocument,validateScenarioDocument} from '../scenario-document.mjs';
import {registerCustomScenario,nationalScenario} from '../national-scenarios.mjs';
import {fundCities} from './resource-fixtures.mjs';

const own='sunquan',partner='force-2',scenario=()=>newCampaign(417,'red-cliffs-208',own);
function draft(s,goal,other=partner){
 const direction=goal==='intelligence'?'friendship':'negotiation';
 assert.equal(setDiplomaticGoal(s,goal,other),null);
 for(const o of diplomaticOfficerCandidates(s,own,direction)){
  const a={faction:own,officerId:o.unit.id,homeCity:o.location,direction};
  const pick=diplomaticCandidates(s,a).find(x=>x.other===other&&x.goal===goal);
  if(pick){
   const {proposal,error}=diplomaticOpening(s,a,pick);
   if(proposal&&!error)return proposal;
  }
 }
}
// Isolate final approval and actual settlement from unrelated travel decisions.
function conclude(s,p){
 const d=s.campaign.diplomacy;
 d.nextId++;d.proposals.push(p);
 reviewFinalProposal(s,p);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version,{faction:p.factions[1],automatic:true}),null);
 assert.equal(p.status,'pending');
 assert.equal(p.approvals[own],undefined);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
 signProposal(s,p);
 assert.equal(p.status,'signed');
 validateDiplomacy(s);
}
function next(s,day){
 s.campaign.phase='executing';s.campaign.day=day;s.turn=Math.ceil(day/10);
 advanceDiplomacy(s);validateDiplomacy(s);
}

test('复制内置剧本保留交情与和平无约状态，可以在编辑器独立改写',()=>{
 const doc=createScenarioDocument('red-cliffs-208');
 const pair=doc.diplomacy.find(r=>r.a===own&&r.b===partner);
 assert.equal(pair.state,'neutrality');
 pair.relation=42;
 const id=registerCustomScenario(validateScenarioDocument(doc)),spec=nationalScenario(id);
 const a=spec.factionMap[own],b=spec.factionMap[partner],s=newCampaign(417,id,a);
 assert.equal(diplomaticRelation(s,a,b),42);assert.equal(factionsHostile(s,a,b),false);
 assert.ok(!diplomaticProtection(s,a,b));assert.equal(diplomaticRelation(scenario(),own,partner),65);
 const old=JSON.parse(serializeCampaign(s));old.campaign.version=75;
 assert.throws(()=>validateCampaign(old),/版本不兼容/);
});

test('出征预览核算同批离城的替手，不修改人员安排',()=>{
 const s=scenario(),city=s.cities.find(c=>c.id==='town-26');
 const selected=[...city.units,...s.campaign.idle.filter(o=>o.location===city.id).map(o=>o.unit)].map(u=>u.id);
 const before=serializeCampaign(s);
 assert.match(departureCoverage(s,{task:'expedition',city:city.id,selected}),/暂无替手/);
 assert.equal(serializeCampaign(s),before);
});

test('相约限援要有共同危险。守满期限才生交情，双方均受约束',()=>{
 const s=scenario(),other='force-7';
 assert.equal(diplomaticRelation(s,own,other),0);
 const p=draft(s,'contain',other);assert.ok(p);
 assert.equal(p.clauses.filter(x=>x.kind==='restrictAid').length,2);
 conclude(s,p);assert.ok(factionsHostile(s,own,other));
 next(s,2);
 for(const f of p.factions)assert.ok(militaryAidRestricted(s,f,'cao'));
 assert.ok(diplomaticProtection(s,other,own));
 assert.equal(diplomaticRelation(s,own,other),0);
 next(s,61);assert.ok(militaryAidRestricted(s,own,'cao'));
 next(s,62);assert.equal(p.status,'completed');
 assert.equal(militaryAidRestricted(s,own,'cao'),false);
 assert.equal(diplomaticRelation(s,own,other),6);
 next(s,63);assert.equal(diplomaticRelation(s,own,other),6);
 const noEnemy=scenario();
 for(const pair of Object.keys(noEnemy.campaign.diplomacy.wars))noEnemy.campaign.diplomacy.wars[pair].active=false;
 assert.equal(draft(noEnemy,'contain',other),undefined);
});

test('同盟六十可独立签署，追加派军仍须七十，玩家保留最后决定',()=>{
 const s=scenario(),pair=diplomaticPair(own,partner);
 assert.equal(factionsHostile(s,own,partner),false);
 s.campaign.diplomacy.relations[pair]=60;
 const p=draft(s,'alliance');assert.ok(p);
 assert.equal(p.clauses.some(c=>c.kind==='deploy'||c.kind==='station'),false);
 const military={...p,clauses:[...p.clauses,{kind:'deploy'}]};
 assert.match(diplomaticAccessError(s,military),/援军需交情70/);
 s.campaign.diplomacy.relations[pair]=70;assert.equal(diplomaticAccessError(s,military),null);
 s.campaign.diplomacy.relations[pair]=60;conclude(s,p);
 assert.equal(factionsAllied(s,own,partner),false);
 next(s,2);assert.ok(factionsAllied(s,own,partner));
 assert.doesNotMatch(approachBriefing(s,'atlas-hefei',23),/停战/);
 assert.match(approachBriefing(s,'town-29',23),/注意进攻限制/);
 assert.match(approachBriefing(s,'atlas-hefei',23,['town-29']),/余180天 · 覆盖去程/);
 next(s,161);assert.match(approachBriefing(s,'atlas-hefei',23,['town-29']),/余21天 · 比去程短2天/);
});

test('使臣只拟互换范围，两方有新报才同时交付。转报保持原日期，不能转卖或开实时视野',()=>{
 const s=scenario();
 observeFixtureCity(s,'atlas-hefei',own,1);
 const p=draft(s,'intelligence');assert.ok(p);
 assert.ok(p.clauses.every(c=>c.enemy==='cao'&&!c.information&&!c.troops));
 assert.match(clauseError(s,p,{requester:partner}),/亲察军报/);
 assert.equal(exchangeDispatches(s,p.clauses),null);
 assert.deepEqual(s.campaign.vision.factions[partner].dispatches,{});
 observeFixtureCity(s,'town-11',partner,1);
 const count=dispatchOffers(s,partner,'cao').find(r=>r.cityId==='town-11').troops;
 assert.deepEqual(draft(s,'intelligence').clauses,p.clauses);
 conclude(s,p);
 assert.equal(receivedDispatch(s,'town-11'),null);
 next(s,2);
 const note=receivedDispatch(s,'town-11');
 assert.deepEqual(note,{from:partner,owner:'cao',cityId:'town-11',troops:count,day:1,receivedDay:2});
 assert.equal(p.status,'completed');
 assert.equal(cityIntelligence(s,'town-11').visible,false);
 assert.ok(!dispatchOffers(s,own,'cao').some(r=>r.cityId==='town-11'));
 const before=serializeCampaign(s),briefing=approachBriefing(s,'atlas-hefei',23);
 assert.match(briefing,/寿春方向/);assert.match(briefing,/刘备转报/);
 assert.equal(serializeCampaign(s),before);
 s.cities.find(c=>c.id==='town-11').units[0].troops+=1234;
 assert.equal(approachBriefing(s,'atlas-hefei',23),briefing);
 assert.equal(exchangeDispatches(s,p.clauses),null);
 observeFixtureCity(s,'town-11',own,1);
 assert.equal(receivedDispatch(s,'town-11'),null);
 assert.doesNotMatch(approachBriefing(s,'atlas-hefei',23),/刘备转报/);
});

test('太守实绩可保举一名已有线索的故旧，欠俸暂停，签成后消耗',()=>{
 const s=newCampaign(21);fundCities(s,70000);
 const person=readyTalent(s),c=s.cities.find(c=>c.id==='xuchang'),id=c.governor;
 assert.equal(setRelationshipType(s,person.id,id,'sworn',100),null);
 const check=()=>talentEligibility(s,person.id,'cao',c.id,'hire');
 assert.equal(check().veteran,undefined);
 earnEndorsement(s,c,{supervisors:[{officerId:id,days:5}]});
 assert.equal(check().veteran.id,id);
 const pay=s.campaign.stipends[id];
 pay.arrears=10;assert.equal(check().veteran,undefined);pay.arrears=0;
 const known=s.campaign.talent.knowledge.cao[person.id];
 known.locationConfirmed=false;assert.equal(check().veteran,undefined);known.locationConfirmed=true;
 const a={officerId:'person-255',action:{key:'hire',targetId:person.id,cost:180}};
 startTalentProject(s,a,c);
 const project=s.campaign.talent.projects[talentKey(person.id,'cao')];
 project.progress=projectNeed(person.id);resolveTalentOffers(s,cancelDomestic);
 assert.equal(project.reason,'signed');assert.equal(s.campaign.talent.records[id].endorsement,undefined);
 assert.ok(s.campaign.talent.reports.some(r=>r.endorsedBy===id&&r.code==='signed'));
 validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('庐江周瑜已接侦察时，旧的合肥出征候选不能再占人',()=>{
 const s=scenario(),staging=s.cities.find(c=>c.id==='town-26'),target=s.cities.find(c=>c.id==='atlas-hefei');
 const origin=s.cities.find(c=>c.units.some(u=>u.id==='person-246'));
 const [u]=origin.units.splice(origin.units.findIndex(u=>u.id==='person-246'),1);
 staging.units.push(u);u.homeCity=staging.id;
 const proposal={staging,target,units:[u],origins:[],grain:0,executionDays:30,ready:false};
 assert.ok(captureMethod(s,own,proposal));
 assert.equal(dispatchScout(s,staging.id,u.id,'town-11'),null);
 assert.equal(captureMethod(s,own,proposal),null);
});
