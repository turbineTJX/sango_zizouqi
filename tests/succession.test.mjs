import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {servingPeople,factionLord,isLord} from '../talent-core.mjs';
import {resolveOfficerLoss,fateRoll,officerLossResult,releaseCaptive,ransomCost} from '../officer-fates.mjs';
import {pendingCourt,decideCourt,settleCourt,successionCandidates} from '../succession.mjs';
import {officerKinship,buildKinship} from '../officer-kinship.mjs';
import {regionalOfficerId} from '../data/design/han-regional.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {isVoiceRuler} from '../officer-voice-events.mjs';
import {playerHome} from '../player-faction.mjs';
import {prisonerTerms,decidePrisoner,planPrisoners} from '../captive-affairs.mjs';
import {totalMerit} from '../progression.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {campaignInfoDetail} from '../campaign-info.mjs';
import {syncResourceTotals} from '../city-resources.mjs';

const reload=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const person=(s,id)=>s.campaign.domestic.people.find(p=>p.id===id);
const gold=(s,f)=>s.cities.filter(c=>c.owner===f).reduce((n,c)=>n+c.gold,0);
function loss(s,id,kind='DEAD',at=null,accept=()=>true){
 const {unit,faction,location}=servingPeople(s).get(id),enemy=faction==='cao'?(s.campaign.scenarioId==='red-cliffs-208'?'sunquan':'yuan'):'cao';
 let key;
 for(let i=0;i<10000;i++){
  const k='loss:'+id+':'+i;
  if(officerLossResult(fateRoll(s,k),enemy)===kind&&accept(k)){key=k;break;}
 }
 assert.ok(key);
 assert.equal(resolveOfficerLoss(s,{unit,faction,location:at||location,enemy,eventId:key}),kind);
 return key;
}
test('every catalogue entry has a reciprocal blood record, without marriage, sworn or adoptive ties',()=>{
 const rows=buildKinship(OFFICER_CATALOG);
 assert.equal(rows.size,OFFICER_CATALOG.length);
 for(const [id,r] of rows){
  assert.ok(!r.relatives.some(p=>p.id===id));
  for(const x of r.relatives)assert.ok(rows.get(x.id).relatives.some(o=>o.id===id&&o.distance===x.distance),id);
 }
 assert.deepEqual(rows.get('person-636').sons,['person-630']);
 assert.equal(rows.get('person-641').adoptiveFatherId,'person-636');
 assert.ok(!rows.get('person-636').relatives.some(r=>['person-99','person-433','person-641'].includes(r.id)));
 assert.ok(!rows.get('cao').relatives.some(r=>r.id==='person-549'));
 assert.ok(!rows.get('person-494').relatives.some(r=>r.id==='person-134'),'a son-in-law cannot inherit as a son');
 assert.ok(!rows.get('person-26').relatives.some(r=>r.id==='person-425'));
 assert.deepEqual(rows.get('person-267').relatives.find(x=>x.id==='person-388'),{id:'person-388',distance:2,label:'姐妹'});
 assert.equal(rows.get('person-348').relatives.find(x=>x.id==='person-351').label,'孙辈');
 assert.equal(rows.get('person-290').relatives.find(x=>x.id==='person-283').label,'兄弟');
 assert.equal(rows.get('person-290').relatives.find(x=>x.id==='person-289').label,'旁系血亲');
 const s=newCampaign(23,'guandu-200','cao');
 assert.ok(officerKinship(regionalOfficerId(125)).sons.includes(regionalOfficerId(127)));
 assert.ok(officerKinship(regionalOfficerId(107)).sons.includes('person-365'));
 assert.ok(officerKinship(regionalOfficerId(117)).daughters.includes('person-387'));
 assert.ok(campaignInfoDetail(s,'officer','cao').sections.find(x=>x.id==='family').html.includes('曹丕'));
 const imported=buildKinship([{id:'s11-184',name:'曹操',s11Edition:2},{id:'s11-341',name:'重号',s11Edition:2},
  {id:'s11-339',name:'曹植',s11Edition:2},{id:'s11-347',name:'曹丕',s11Edition:1}]);
 assert.deepEqual(imported.get('s11-184').relatives.map(p=>p.id),['s11-339']);
});
test('maternal sons, daughters, siblings, grandchildren and unrelated co-parents stay distinct',()=>{
 const rows=buildKinship([{id:'a',sex:1},{id:'b',sex:0},{id:'c',sex:0,relations:{fatherId:'b',motherId:'a'}},
  {id:'d',sex:1,relations:{motherId:'a'}},{id:'e',sex:0,relations:{fatherId:'c'}}]);
 assert.deepEqual(rows.get('a').sons,['c']);assert.deepEqual(rows.get('a').daughters,['d']);
 assert.equal(rows.get('a').relatives.find(o=>o.id==='e').label,'孙辈');
 assert.equal(rows.get('d').relatives.find(o=>o.id==='c').label,'兄弟');
 assert.ok(!rows.get('a').relatives.some(o=>o.id==='b'));
});
test('刘表在柳城与赤壁两局可由刘琦或刘琮继承，选择刘琮后读档仍领原势力',()=>{
 for(const id of ['liucheng-207','red-cliffs-208']){
  const s=newCampaign(23,id,'force-7');
  const before=successionCandidates(s,'force-7','person-637');
  assert.deepEqual(before.map(o=>o.id).sort(),['person-618','person-631']);
  assert.ok(before.every(o=>o.son));
  // Force one casualty only to exercise the existing player succession decision.
  const key=loss(s,'person-637');settleCourt(s);
  const t=reload(s),q=pendingCourt(t);
  assert.equal(q.kind,'succession');
  assert.deepEqual(q.candidates.map(o=>o.id).sort(),['person-618','person-631']);
  assert.equal(decideCourt(t,key,'succession','person-631'),null);
  const restored=reload(t);
  assert.equal(factionLord(restored,'force-7'),'person-631');
  assert.equal(servingPeople(restored).get('person-618').faction,'force-7');
 }
});

test('only serving sons qualify first, dead and captive sons disappear and a selection survives reload',()=>{
 const s=newCampaign(23,'red-cliffs-208','cao'),key=loss(s,'cao');
 assert.deepEqual(successionCandidates(s,'cao','cao').map(o=>o.name).sort(),['曹彰','曹植','曹丕'].sort());
 loss(s,'person-339');loss(s,'person-340','CAPTIVE');settleCourt(s);
 assert.deepEqual(pendingCourt(s).candidates.map(o=>o.name),['曹丕']);
 const t=reload(s);
 assert.ok(beginExecution(t));assert.equal(advanceCampaignDay(t).court,true);
 assert.ok(decideCourt(t,key,'succession','person-342'));
 assert.equal(decideCourt(t,key,'succession','person-348'),null);
 assert.ok(decideCourt(t,key,'succession','person-348'));
 const copy=reload(t);
 assert.equal(factionLord(copy,'cao'),'person-348');assert.ok(isVoiceRuler(copy,'person-348'));
 assert.ok(!isLord(copy,'cao','cao'));assert.ok(!pendingCourt(copy));
 assert.equal(playerHome(copy),servingPeople(copy).get('person-348').location);
 assert.equal(factionLord(newCampaign(23,'red-cliffs-208','cao'),'cao'),'cao','independent world');
});
test('relatives precede high merit, absence of blood opens exactly the cumulative merit top five',()=>{
 const s=newCampaign(23,'guandu-200','cao');loss(s,'cao');settleCourt(s);
 assert.ok(pendingCourt(s).candidates.some(o=>o.name==='曹仁'));
 assert.ok(pendingCourt(s).candidates.every(o=>o.blood&&!o.son));
 const t=newCampaign(23),others=[...servingPeople(t).values()].filter(o=>o.faction==='cao'&&o.unit.id!=='cao');
 assert.ok(others.length>5);
 const high=others.at(-1).unit;
 Object.assign(high,{level:10,merit:0});
 const key=loss(t,'cao');settleCourt(t);
 const rows=pendingCourt(t).candidates;
 assert.equal(rows.length,5);assert.equal(rows[0].id,high.id);
 assert.ok(rows.every((o,i)=>!o.blood&&(!i||o.merit<=rows[i-1].merit)));
 const excluded=others.find(o=>!rows.some(r=>r.id===o.unit.id));
 assert.ok(decideCourt(t,key,'succession',excluded.unit.id));
 assert.equal(decideCourt(t,key,'succession',rows[4].id),null);
});
for(const own of [true,false])test('immediate royal ransom on the road, exact payment once, '+(own?'our lord':'their lord'),()=>{
 const s=newCampaign(23,'guandu-200','cao'),from=own?'cao':'yuan',to=own?'yuan':'cao',id=factionLord(s,from);
 const key=loss(s,id,'CAPTIVE');settleCourt(s);
 const t=reload(s),p=person(t,id),cost=ransomCost(p),a=gold(t,from),b=gold(t,to);
 assert.equal(pendingCourt(t).kind,'ransom');assert.ok(p.custody);
 assert.ok(releaseCaptive(t,id,{ransom:own}));assert.ok(decidePrisoner(t,id,'execute'));
 assert.equal(decideCourt(t,key,'ransom','ransom'),null);
 assert.ok(decideCourt(t,key,'ransom','ransom'));assert.equal(gold(t,from),a-cost);assert.equal(gold(t,to),b+cost);
 assert.ok(servingPeople(t).get(id).destination);assert.equal(factionLord(reload(t),from),id);
});
test('refusal causes death then player succession and AI follows the same son rule on execution',()=>{
 for(const own of [true,false]){
  const s=newCampaign(23,'guandu-200','cao'),f=own?'cao':'yuan',id=factionLord(s,f);
  if(own){for(const c of s.cities)if(c.owner===f)c.gold=0;syncResourceTotals(s);}
  const key=loss(s,id,'CAPTIVE');settleCourt(s);
  if(own)assert.ok(decideCourt(s,key,'ransom','ransom'));
  assert.equal(decideCourt(s,key,'ransom','execute'),null);
  const t=reload(s);assert.equal(person(t,id).status,'DEAD');assert.ok(!person(t,id).custody);
  if(own)assert.equal(pendingCourt(t).kind,'succession');
  else{assert.ok(!pendingCourt(t));assert.ok(officerKinship(id).sons.includes(factionLord(t,f)));}
 }
});
test('all-AI play handles funded ransom and unfunded execution without a prompt',()=>{
 for(const paid of [true,false]){
  const s=newCampaign(23,'guandu-200','yuan',{allAI:true});
  if(!paid){for(const c of s.cities)if(c.owner==='yuan')c.gold=0;syncResourceTotals(s);}
  loss(s,'shao','CAPTIVE');settleCourt(s);
  assert.equal(pendingCourt(s),null);assert.equal(factionLord(reload(s),'yuan')==='shao',paid);
  assert.equal(person(s,'shao')?.status,paid?undefined:'DEAD');
 }
});
test('ordinary recruitment respects real custody, locks, money, refusal cooldown, retained merit and payroll',()=>{
 for(const success of [true,false]){
  const s=newCampaign(23);fundCities(s,100000);
  const id='yan';s.campaign.domestic.loyalty[id]=20;
  loss(s,id,'CAPTIVE','xuchang',k=>success?fateRoll(s,k+':recruit:0')<.25:fateRoll(s,k+':recruit:0')>.92);
  const p=person(s,id),merit=totalMerit(p.unit),q=prisonerTerms(s,p),before=q.city.gold;
  assert.ok(q.chance>=25&&q.chance<=92);assert.ok(!q.reason);
  p.diplomaticLock=1;assert.ok(decidePrisoner(s,id,'execute'));assert.ok(decidePrisoner(s,id,'recruit'));delete p.diplomaticLock;
  assert.equal(decidePrisoner(s,id,'recruit'),null);assert.ok(decidePrisoner(s,id,'recruit'));assert.equal(q.city.gold,before-q.fee);
  const t=reload(s);if(success){
   const o=servingPeople(t).get(id);assert.equal(o.location,'xuchang');assert.equal(o.faction,'cao');
   assert.equal(totalMerit(o.unit),Math.floor(merit*.2));assert.equal(t.campaign.stipends[id].faction,'cao');assert.ok(!person(t,id));
  }else{assert.equal(person(t,id).status,'CAPTIVE');assert.ok(prisonerTerms(t,person(t,id)).reason);assert.equal(decidePrisoner(t,id,'execute'),null);assert.equal(person(reload(t),id).status,'DEAD');}
 }
});
test('AI may make the same ordinary offer but never steals a prisoner in transit or in diplomacy',()=>{
 const s=newCampaign(23);fundCities(s,100000);s.campaign.domestic.loyalty.dun=10;
 loss(s,'dun','CAPTIVE','guandu');const p=person(s,'dun');
 p.diplomaticLock=12;planPrisoners(s);assert.equal(p.fate.approachTurn,undefined);delete p.diplomaticLock;
 planPrisoners(s);assert.equal(p.fate.approachTurn,0);reload(s);
});
test('an empty court retries as soon as a prisoner returns to service, including across a save',()=>{
 const s=newCampaign(23);fundCities(s,100000);
 for(const {unit,faction} of [...servingPeople(s).values()]){
  if(faction==='cao')loss(s,unit.id,unit.id==='dun'?'CAPTIVE':'DEAD','guandu');
 }
 settleCourt(s);
 assert.equal(pendingCourt(s),null);assert.equal(factionLord(s,'cao'),null);
 assert.equal(decidePrisoner(s,'dun','ransom'),null);
 const t=reload(s),q=pendingCourt(t);
 assert.deepEqual(q.candidates.map(o=>o.id),['dun']);
 assert.equal(decideCourt(t,q.key,'succession','dun'),null);
 assert.equal(factionLord(reload(t),'cao'),'dun');
});
test('an invalid saved ruler or missing decision cannot bypass succession',()=>{
 const s=newCampaign(23);loss(s,'cao');settleCourt(s);
 const bad=structuredClone(s);bad.campaign.court.rulers.cao='shao';
 assert.throws(()=>reload(bad));delete s.campaign.court.losses.cao;
 assert.throws(()=>reload(s));
});
