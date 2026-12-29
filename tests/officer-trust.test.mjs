import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from './helpers/auto-domestic-campaign.mjs';
import {appointGovernor} from '../campaign-personnel.mjs';
import {revoltRisk,settleRevolts} from '../officer-revolt.mjs';
import {governorDismissalLoss} from '../campaign-personnel.mjs';
import {prisonerTerms} from '../captive-affairs.mjs';
import {setRelationshipType} from '../relationships.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {payrollDirectory} from '../payroll-view.mjs';
import {outcomeReportData} from '../reward-presentation.mjs';
import {afterGanNingDefects} from './helpers/guandu-defection.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';
import {talentEligibility,servingPeople} from '../talent-core.mjs';
import {startTalentProject,completeTalentProject,resolveTalentOffers} from '../talent-lifecycle.mjs';
import {cancelDomestic} from '../domestic.mjs';

const town=(s,id)=>s.cities.find(c=>c.id===id);
function settle(s,day){
 s.campaign.day=day;s.turn=day/10;
 settleRevolts(s);
}

test('成都太守诸葛亮没有身份豁免，交情、忠诚、实际兵权分别影响结果',()=>{
 const s=newCampaign(417,'hanzhong-219','force-2'),c=town(s,'town-40'),camp=s.campaign;
 const id='person-290',lord='person-636',loyal=camp.domestic.loyalty;
 assert.equal(c.governor,id);
 const person=camp.idle.find(o=>o.unit.id===id);
 loyal[id]=0;
 assert.equal(revoltRisk(s,c),null);
 camp.idle=camp.idle.filter(o=>o!==person);
 person.unit.troops=c.units[0].troops;c.units[0].troops=0;c.units.push(person.unit);
 assert.equal(person.unit.troops,2000);
 for(const trust of [85,60,20,10,4]){
  loyal[id]=trust;
  assert.equal(revoltRisk(s,c),null);
 }
 const distant=structuredClone(s);
 assert.equal(setRelationshipType(distant,id,lord,'ordinary',50),null);
 assert.ok(revoltRisk(distant,town(distant,c.id)));
 loyal[id]=3;assert.equal(revoltRisk(s,c).chance,.04);
 loyal[id]=0;assert.equal(revoltRisk(s,c).chance,.07);
 settle(s,10);assert.equal(camp.revolts.warnings[id].kind,'governor');
 settle(s,20);assert.equal(camp.revolts.foundings.find(o=>o.leader===id).id,c.owner);
});

test('久任不使曹丕与孙权仅凭兵权起兵，司马懿受重用时仍有较低的风险',()=>{
 for(const [scenario,id] of [['hanzhong-219','person-348'],['heroes-251','person-368'],['heroes-251','person-226']]){
  const s=newCampaign(521200,scenario,undefined,{allAI:true}),c=s.cities.find(t=>t.governor===id);
  assert.equal(revoltRisk(s,c),null);
  Object.assign(s.campaign.stipends[id].career,{seat:c.id,tenure:60,governed:true});
  const risk=revoltRisk(s,c);
  if(id!=='person-226'){assert.equal(risk,null);continue;}
  assert.ok(risk.chance>0&&risk.chance<=.03);
  s.campaign.domestic.loyalty[id]=87;
  assert.ok(revoltRisk(s,c).chance<risk.chance);
  s.campaign.domestic.loyalty[id]=95;
  assert.equal(revoltRisk(s,c),null);
 }
});

test('忠诚相同时，招降考虑双方交情。原主失去最后主城后不再抵扣',()=>{
 const s=newCampaign(417,'hanzhong-219','force-2'),id='person-290';
 const p={id,status:'CAPTIVE',cityId:s.cities.find(c=>c.owner==='cao').id,fate:{originalFaction:'force-2',captor:'cao'}};
 const chance=()=>prisonerTerms(s,p,'cao').chance;
 s.campaign.domestic.loyalty[id]=60;
 assert.equal(chance(),0);
 assert.equal(setRelationshipType(s,id,'cao','liked',78),null);
 const friend=chance();assert.ok(friend>0);
 assert.equal(setRelationshipType(s,id,'person-636','ordinary',50),null);
 assert.ok(chance()>friend);
 const living=chance();
 for(const c of s.cities)if(c.owner==='force-2')c.owner='neutral';
 assert.ok(chance()>living);
});

test('忠诚正常也会误报，双方只看到传闻，存读档不重抽，更不能替代真实的预警期',()=>{
 const s=newCampaign(188,'guandu-200','cao'),c=town(s,'town-18'),id=c.governor,camp=s.campaign;
 for(const t of s.cities)if(t!==c&&t.owner==='cao')t.governor=null;
 const loyalty=camp.domestic.loyalty[id];assert.equal(revoltRisk(s,c),null);
 camp.revolts.seed=1972;
 assert.equal(beginExecution(s),null);
 for(let day=1;day<=10;day++)advanceCampaignDay(s);
 const note=camp.activity.nodes.find(n=>n.phase==='revolt-warning'&&n.officerId===id);
 assert.equal(camp.revolts.warnings[id].kind,'rumor');
 assert.equal(camp.domestic.loyalty[id],loyalty);
 assert.equal(intelligenceWorld(s,'cao').campaign.revolts.warnings[id].kind,'governor');
 assert.equal(intelligenceWorld(s,'yuan').campaign.revolts.warnings[id],undefined);
 assert.match(payrollDirectory(s),/传闻/);
 const before=serializeCampaign(s),calm=validateCampaign(JSON.parse(before));
 settleRevolts(s);assert.equal(serializeCampaign(s),before);
 settle(calm,20);assert.equal(calm.campaign.revolts.warnings[id],undefined);
 assert.equal(town(calm,c.id).owner,'cao');
 camp.domestic.loyalty[id]=42;
 settle(s,20);
 const actual=camp.activity.nodes.find(n=>n.phase==='revolt-warning'&&n.day===20&&n.officerId===id);
 assert.equal(outcomeReportData(s,note).title,outcomeReportData(s,actual).title);
 assert.equal(note.text,actual.text);
 assert.equal(c.owner,'cao');assert.equal(camp.revolts.warnings[id].kind,'governor');
 settle(s,30);assert.notEqual(c.owner,'cao');
});

test('江夏误撤苏飞后由甘宁引荐。敌方仍需接洽，只带走本人',()=>{
 const s=afterGanNingDefects('force-7'),c=town(s,'town-28'),to=town(s,'town-27'),id='person-355';
 const loyal=s.campaign.domestic.loyalty,eligible=state=>talentEligibility(state,id,'sunce',to.id,'persuade');
 assert.equal(appointGovernor(s,c.id,id),null);loyal[id]=75;
 observeFixtureCity(s,c.id,'sunce',100);
 assert.equal(revoltRisk(s,c),null);assert.notEqual(eligible(s).reason,'ready');
 assert.equal(governorDismissalLoss(s,c),8);
 assert.equal(appointGovernor(s,c.id,id),null);assert.equal(loyal[id],75);
 assert.ok(appointGovernor(s,c.id,'cao'));assert.equal(loyal[id],75);
 const replacement=structuredClone(s);
 assert.equal(appointGovernor(replacement,c.id,c.units[0].id),null);
 assert.equal(replacement.campaign.domestic.loyalty[id],67);
 assert.equal(appointGovernor(s,c.id,null),null);assert.equal(loyal[id],67);
 assert.equal(appointGovernor(s,c.id,null),null);assert.equal(loyal[id],67);
 assert.equal(eligible(s).transferPath,'friend');
 loyal[id]=70;assert.equal(eligible(s).reason,'loyal');loyal[id]=67;
 for(const day of [1,21]){
  s.campaign.day=day;
  const actor={officerId:'person-267',action:{id:day,key:'persuade',targetId:id,cost:240}};
  startTalentProject(s,actor,to);completeTalentProject(s,actor,to,1);
 }
 s.campaign.day=30;resolveTalentOffers(s,cancelDomestic);
 const departed=servingPeople(s).get(id);
 assert.equal(departed.faction,'sunce');assert.equal(departed.unit.troops,0);assert.equal(c.owner,'force-7');
});
