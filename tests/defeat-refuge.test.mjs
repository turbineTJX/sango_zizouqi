import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign} from '../strategic-campaign.mjs';
import {reconcileDomestic,cancelDomestic} from '../domestic.mjs';
import {setRelationshipType} from '../relationships.mjs';
import {firstService,knownTalentWorld,projectNeed,serviceProgress,servingPeople,talentEligibility,talentKey,willingness} from '../talent-core.mjs';
import {completeTalentProject,discoverTalent,finishTalentDay,noteTalentCityCapture,processTalentDefeats,startTalentProject} from '../talent-lifecycle.mjs';

function fallen(old='force-15',id='ju'){
 const s=newCampaign(417,'coalition-190','yuan'),camp=s.campaign;
 for(const c of s.cities.filter(c=>c.owner===old&&c.citySize==='large')){
  for(const unit of c.units)camp.idle.push({unit,faction:c.owner,location:c.id,destination:null,remainingDays:0});
  c.units=[];c.owner='cao';c.governor=null;
 }
 noteTalentCityCapture(s,old,'cao','fall');
 processTalentDefeats(s,cancelDomestic);reconcileDomestic(s);
 return {s,camp,t:camp.talent,p:camp.domestic.people.find(p=>p.id===id)};
}

test('韩馥覆灭后有整理期，旧部沿路投奔而不直接入仕',()=>{
 const {s,camp,t,p}=fallen(),from=p.cityId;
 assert.equal(firstService(s,p.id),null);
 assert.equal(willingness(s,p.id,'yuan').refuge,undefined);
 camp.day=90;finishTalentDay(s);
 assert.equal(willingness(s,p.id,'yuan').refuge?.reason,'旧部来投');
 assert.equal(p.cityId,from);
 assert.equal(p.travel?.path.at(-1),'town-4');
 assert(!t.knowledge.yuan[p.id]?.locationConfirmed);
 assert(!servingPeople(s).has(p.id));
});

test('投奔仍须确认位置并按普通登用计费，实付接洽和预览一致，过期或交恶失效',()=>{
 const {s,camp,t,p}=fallen(),id=p.id;
 const c=s.cities.find(c=>c.id==='town-4');
 camp.day=90;p.cityId=c.id;t.records[id].phase='SEEK';
 assert.equal(serviceProgress(s,id,'yuan',1),0);
 assert(discoverTalent(s,id,'yuan'));
 const progress=Math.ceil(projectNeed(id)/2);
 assert.equal(serviceProgress(knownTalentWorld(s,'yuan'),id,'yuan',1),progress-12);
 assert.equal(serviceProgress(s,id,'yuan',0),0);
 assert.equal(serviceProgress(s,id,'yuan',.5),Math.ceil(projectNeed(id)/5)-6);
 assert.equal(serviceProgress(s,id,'yuan',1.2),Math.ceil(projectNeed(id)*2/3)-20);
 const a={officerId:'yan',action:{key:'hire',targetId:id,cost:180}};
 startTalentProject(s,a,c);
 const result=completeTalentProject(s,a,c,1);
 assert.equal(result.actual,progress);
 assert.match(result.details,/旧部来投/);
 assert.equal(t.projects[talentKey(id,'yuan')].spent,180);
 assert(!servingPeople(s).has(id));
 camp.day=191;
 assert.equal(serviceProgress(s,id,'yuan',1),0);
 camp.day=90;setRelationshipType(s,id,'shao','disliked',0);
 assert.equal(willingness(s,id,'yuan').refuge,undefined);
});

test('架空局没有历史去向，只有同次流离且在职领俸的故交能保举',()=>{
 const {s,camp,t,p}=fallen();
 camp.day=90;camp.scenarioId='heroes-251';
 const r=t.records.yan;
 r.voluntaryFaction='yuan';setRelationshipType(s,p.id,'yan','sworn',100);
 assert.equal(willingness(s,p.id,'yuan').refuge,undefined);
 r.defeatHistory.push({...t.records[p.id].defeatHistory.at(-1)});
 assert.equal(willingness(s,p.id,'yuan').refuge?.reason,'颜良保举故旧');
 camp.stipends.yan.arrears=1;
 assert.equal(willingness(s,p.id,'yuan').refuge,undefined);
});

test('讨董开局流离后仍看情义与新主的志向，缺员和强力举荐不能替代与新主的交情',()=>{
 const id='person-636',court='force-6',adviser='person-605',dong='person-494';
 const {s,camp,t,p}=fallen('force-2',id);
 camp.day=400;p.cityId='luoyang';t.records[id].phase='SEEK';
 setRelationshipType(s,id,adviser,'sworn',100);
 assert(discoverTalent(s,id,court,adviser));
 const judge=world=>talentEligibility(world,id,court,'luoyang','hire');
 const check=judge(s);
 assert(check.affinity<=-5&&check.sponsor?.bonus>0);
 assert.equal(check.reason,'unwilling');
 assert.equal(judge(knownTalentWorld(s,court)).W,check.W);
 assert.equal(willingness(s,'person-255',court).affinity,0);
 assert(willingness(s,id,'force-7').affinity>0);
 camp.scenarioId='heroes-251';
 assert.equal(judge(s).affinity,0);
 assert(judge(s).ok);
 camp.scenarioId='coalition-190';
 setRelationshipType(s,id,dong,'friendly',65);
 assert(judge(s).ok);
});
