import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {NATIONAL_SCENARIOS,registerCustomScenario,nationalWorld,nationalPersonnel} from '../national-scenarios.mjs';
import {createScenarioDocument} from '../scenario-document.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {HISTORICAL_SERVICE} from '../data/design/historical-service.mjs';
import {firstService,projectNeed,talentEligibility,talentKey,servingPeople,willingness} from '../talent-core.mjs';
import {discoverTalent,finishTalentDay,completeTalentProject,resolveTalentOffers} from '../talent-lifecycle.mjs';
import {actionCandidates,assignDomestic,assignmentFor,beginDomesticTurn,cancelDomestic,domesticOutlook} from '../domestic.mjs';
import {preparePersonnelRetention} from '../ai-policy/personnel-retention.mjs';
import {talentPanel} from '../talent-view.mjs';
import {setRelationshipType} from '../relationships.mjs';

const id='person-127'; // 戏志才
const world=()=>newCampaign(417,'coalition-190','cao');
function applicant(s,city='chenliu'){
 const p=s.campaign.domestic.people.find(p=>p.id===id);
 assert.equal(p.status,'FREE');
 p.cityId=city;
 Object.assign(s.campaign.talent.records[id],{phase:'SEEK',phaseUntilDay:181});
 assert(discoverTalent(s,id,'cao'));
 return p;
}

test('志向名单使用正式编号和实际势力，未给缺席主家或自建、架空剧本指定去向',()=>{
 for(const spec of NATIONAL_SCENARIOS){
  const expected=HISTORICAL_SERVICE[spec.id];
  if(spec.kind!=='historical'){assert.equal(expected,undefined);continue;}
  for(const [person,f] of Object.entries(expected)){
   assert(OFFICER_BY_ID[person],person);
   assert(!f||spec.factions.includes(f),spec.id+' '+person);
  }
  const rows=nationalPersonnel(spec.id,nationalWorld(spec.id).cities);
  for(const p of rows)if(expected[p.id]&&p.state==='serving')assert.equal(p.faction,expected[p.id],spec.id+' '+p.id);
 }
 const early=HISTORICAL_SERVICE['red-cliffs-208'],late=HISTORICAL_SERVICE['changban-208'];
 assert.deepEqual(HISTORICAL_SERVICE['liucheng-207'],early);
 assert.equal(early['person-294'],'force-2');
 assert.equal(early['person-547'],'force-7');
 assert.deepEqual([294,547,186,524,604,279].map(n=>late['person-'+n]),['cao','cao','force-32','force-32','liuzhang','force-2']);
 const guandu=newCampaign(417,'guandu-200');
 assert.equal(firstService(guandu,'person-99'),null);
 assert.equal(servingPeople(guandu).get('person-99').faction,'force-2');
 assert.equal(firstService(guandu,'person-396'),'force-2');
 assert.equal(firstService(newCampaign(417,'heroes-251'),id),null);
 const doc=createScenarioDocument('coalition-190');
 doc.name='自建讨董';
 assert.equal(firstService(newCampaign(417,registerCustomScenario(doc)),id),null);
 assert.equal(HISTORICAL_SERVICE['hanzhong-219']['person-514'],'sunquan');
 assert.equal(HISTORICAL_SERVICE['hanzhong-219']['person-515'],'force-2');
});

test('求仕须本人走到，封路不通报，途中无位置，报名不入职，旧线索失效',()=>{
 const s=world(),p=s.campaign.domestic.people.find(p=>p.id===id);
 p.cityId='luoyang';
 assert(discoverTalent(s,id,'force-6'));
 const t=s.campaign.talent,roads=s.roads;
 const step=n=>{s.campaign.day=n;finishTalentDay(s,cancelDomestic);};
 s.roads=[];step(80);
 assert.equal(p.travel,null);
 assert(!t.knowledge.cao[id]);
 s.roads=roads;step(90);
 assert.equal(p.travel.path.at(-1),'chenliu');
 assert.equal(p.cityId,'luoyang');
 assert(!t.knowledge.cao[id]);
 assert.equal(t.knowledge['force-6'][id].locationConfirmed,false);
 for(let n=91;n<=140&&!t.knowledge.cao[id];n++)step(n);
 assert.equal(p.cityId,'chenliu');
 assert.equal(t.knowledge.cao[id].locationConfirmed,true);
 assert.equal(t.reports.filter(r=>r.code==='discovered'&&r.faction==='cao'&&r.personId===id).length,1);
 assert(!servingPeople(s).has(id));
 assert.equal(t.records[id].voluntaryFaction,null);
 assert.match(talentPanel(s),/有意来投/);
});

test('本城接待按预览收费，普通接洽两次，失败冷却，满进度仍复核线索且不能重复签约',()=>{
 const s=world(),p=applicant(s),c=s.cities.find(c=>c.id===p.cityId);
 const u=s.campaign.idle.find(o=>o.location===c.id&&o.faction==='cao'&&o.unit.id==='person-447').unit;
 const snapshot=serializeCampaign(s),plan=domesticOutlook(s,c,u,'talent');
 assert.equal(plan.work.targetId,id);
 assert.equal(plan.cost,30);
 assert.equal(serializeCampaign(s),snapshot);
 assert.equal(assignDomestic(s,c.id,'talent',u.id),null);
 const gold=c.gold;
 beginDomesticTurn(s);
 const key=talentKey(id,'cao'),a=assignmentFor(s,u.id);
 assert.equal(gold-c.gold,30);
 assert.equal(a.action.targetId,id);
 const saved=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(saved))),saved);
 for(const factor of [0,.45,1,1.2]){
  const copy=structuredClone(s),t=copy.campaign.talent;
  const result=completeTalentProject(copy,assignmentFor(copy,u.id),copy.cities.find(x=>x.id===c.id),factor);
  assert.equal(result.actual,t.projects[key].progress);
  if(factor<1)assert.equal(t.projects[key].nextAttemptDay,22);
  if(!factor)assert.equal(result.actual,0);
  if(factor===1){assert.equal(result.actual,plan.progress);assert.equal(result.actual,projectNeed(id)/2);}
  if(factor>1)assert.equal(result.actual,projectNeed(id));
  assert(!servingPeople(copy).has(id));
 }
 const t=s.campaign.talent;
 completeTalentProject(s,a,c,1.2);
 t.knowledge.cao[id].locationConfirmed=false;
 resolveTalentOffers(s,cancelDomestic);
 assert.equal(t.projects[key].reason,'unknown');
 assert(!servingPeople(s).has(id));
 assert(discoverTalent(s,id,'cao'));
 resolveTalentOffers(s,cancelDomestic);resolveTalentOffers(s,cancelDomestic);
 assert.equal(servingPeople(s).get(id).faction,'cao');
 assert.equal(t.reports.filter(r=>r.code==='signed'&&r.personId===id).length,1);
 assert.equal(firstService(s,id),null);
});

test('在野者仍能接受别家，失去主城、曾经任职或主君交恶均不享受初仕便利',()=>{
 // Chang'an borders Chenliu on the current graph. Luoyang now has
 // intervening field posts, so it cannot supply a local contact.
 const s=world(),p=applicant(s,'town-18'),r=s.campaign.talent.records[id];
 assert(discoverTalent(s,id,'force-6'));
 assert(willingness(s,id,'cao').interest>0);
 assert.equal(willingness(s,id,'force-6').interest,undefined);
 const actor=s.campaign.idle.find(o=>o.location==='chenliu'&&o.faction==='cao').unit;
 assert.equal(assignDomestic(s,'chenliu','talent',actor.id),null);
 assert.equal(actionCandidates(s,assignmentFor(s,actor.id)).find(x=>x.targetId===id).cost,180);
 const other=structuredClone(s);
 for(const city of other.cities)if(city.owner==='cao')city.owner='neutral';
 assert.equal(firstService(other,id),null);
 const former=structuredClone(s);
 former.campaign.talent.records[id].meritFaction='yuan';
 assert.equal(firstService(former,id),null);
 assert.equal(setRelationshipType(s,id,'cao','disliked',0),null);
 assert.equal(willingness(s,id,'cao').interest,undefined);
 r.hardWaitUntilDay=90;
 assert.equal(talentEligibility(s,id,'force-6',p.cityId,'hire').reason,'hardWait');
 r.hardWaitUntilDay=0;
 const lord=servingPeople(s);
 const dong=[...lord.values()].find(o=>o.unit.name==='董卓').unit;
 assert.equal(setRelationshipType(s,id,dong.id,'sworn',100),null);
 s.campaign.talent.demands['force-6'].demand=100;
 assert(talentEligibility(s,id,'force-6',p.cityId,'hire').ok);
});

test('AI 仅在本城线索确认、有预算且可办理时委派接待，不提前得知在野位置',()=>{
 const s=newCampaign(417,'coalition-190','cao',{allAI:true}),c=s.cities.find(c=>c.id==='chenliu');
 const posts=()=>s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.direction==='talent');
 preparePersonnelRetention(s,c);assert.equal(posts().length,0);
 applicant(s);
 const gold=c.gold;c.gold=0;
 preparePersonnelRetention(s,c);assert.equal(posts().length,0);
 c.gold=gold;
 preparePersonnelRetention(s,c);assert.equal(posts().length,1);
 assert.equal(c.gold,gold);
 assert(!servingPeople(s).has(id));
});
