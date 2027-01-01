import './helpers/library-traits.mjs';
import {ACTIONS,assignDomestic,beginDomesticTurn,assignmentFor} from '../domestic.mjs';
import test from 'node:test';
import {personnelSpeed} from '../personnel-movement.mjs';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from './helpers/auto-domestic-campaign.mjs';
import {rankOfficerCandidates,officerRecommendation} from '../officer-recommendation.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {prepareEnemyDomestic} from '../talent-lifecycle.mjs';
import {cityNeedsAgriculture} from '../economy.mjs';
import {campaignRosterMarkup} from '../strategic-roster.mjs';
import {makeOfficer} from '../engine.mjs';
const scene=()=>newCampaign(42,'heroes-251');

test('related traits add fifty once regardless of count and never change real attributes',()=>{
 const s=scene(),p={task:'domestic',city:'xuchang',direction:'commerce'},single=makeOfficer('person-263',0),multiple=makeOfficer('person-420',0),plain=makeOfficer('person-472',0);
 for(const u of [single,multiple])u.politics=60;plain.politics=95;
 const before=JSON.stringify([single,multiple,plain]),a=officerRecommendation(s,single,p),b=officerRecommendation(s,multiple,p),c=officerRecommendation(s,plain,p);
 assert.equal(a.traits.length,1);assert.ok(b.traits.length>1);assert.equal(c.traits.length,0);
 assert.deepEqual(officerRecommendation(s,plain,{task:'governor',city:p.city}).traits,[]);
 assert.equal(a.score,110);assert.equal(b.score,110);assert.equal(c.score,95);
 for(const [key,def]of Object.entries(ACTIONS))if(def.direction===p.direction)s.cities.find(c=>c.id===p.city).domestic.cooldowns[key]=1000;
 const ranked=rankOfficerCandidates(s,[plain,single,multiple],p);assert.equal(ranked.at(-1).unit.id,plain.id);assert.ok(ranked.every(r=>!r.recommendation.available));assert.equal(JSON.stringify([single,multiple,plain]),before);
 p.direction='technology';single.intellect=60;multiple.intellect=60;
 assert.ok(officerRecommendation(s,single,p).traits.length>1);assert.equal(officerRecommendation(s,single,p).score,110);assert.equal(officerRecommendation(s,multiple,p).score,110);
 p.direction='martial';single.force=60;assert.equal(officerRecommendation(s,single,p).traits.length,0);assert.equal(officerRecommendation(s,single,p).score,60);
});
test('recommendation reads and roster rendering do not mutate saves or draw random numbers',()=>{
 const s=scene(),p={task:'domestic',city:'xuchang',direction:'agriculture',selected:[]},before=serializeCampaign(s),units=cityPersonnel(s,p.city).map(o=>o.unit),ranked=rankOfficerCandidates(s,units,p),html=campaignRosterMarkup(s,{personnel:{city:p.city}},p);
 assert.equal(html.match(/data-personnel-choice="([^"]+)"/)[1],ranked[0].unit.id);assert.equal(serializeCampaign(s),before);assert.deepEqual(rankOfficerCandidates(s,units,p),ranked);
});
test('AI secures needed food staffing with shared task scores, preserves appointments and uses each actor once',()=>{
 const s=scene(),c=s.cities.find(c=>c.citySize==='large'&&!['cao','neutral'].includes(c.owner)&&cityNeedsAgriculture(s,c)),units=cityPersonnel(s,c.id).map(o=>o.unit);
 assert.ok(cityNeedsAgriculture(s,c));const expected=rankOfficerCandidates(s,units,{task:'domestic',city:c.id,direction:'agriculture'}).find(x=>x.recommendation.available);assert.ok(expected);
 prepareEnemyDomestic(s);const assignments=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);assert.equal(assignments[0].officerId,expected.unit.id);assert.equal(assignments[0].direction,'agriculture');assert.equal(new Set(assignments.map(a=>a.officerId)).size,assignments.length);assert.equal(new Set(s.campaign.domestic.assignments.map(a=>a.officerId)).size,s.campaign.domestic.assignments.length);const first=structuredClone(assignments);prepareEnemyDomestic(s);assert.deepEqual(s.campaign.domestic.assignments.filter(a=>first.some(b=>b.id===a.id)),first);
});
test('transport recommendation uses actual transport speed and compilation does not penalize domestic duties',()=>{
 const s=scene(),u=s.cities.flatMap(c=>cityPersonnel(s,c.id)).find(o=>o.unit.id==='person-533').unit,p={task:'transfer',city:'xuchang',cargo:{grain:100,manpower:0}};
 const speed=personnelSpeed({unit:u,destination:'candidate',cargo:p.cargo});
 assert.ok(speed>0);assert.equal(officerRecommendation(s,u,p).score,Math.round(speed*10)/10);
 const before=officerRecommendation(s,u,{task:'draft',city:'xuchang'}).score;s.campaign.domestic.assignments.push({officerId:u.id,cityId:'xuchang',direction:'commerce',action:{remaining:8}});assert.equal(officerRecommendation(s,u,{task:'draft',city:'xuchang'}).score,before);
});
test('AI fills a vacant governorship using the same governor recommendation',()=>{
 const s=scene(),c=s.cities.find(c=>!['cao','neutral'].includes(c.owner));c.governor=null;
 const expected=rankOfficerCandidates(s,cityPersonnel(s,c.id).map(o=>o.unit),{task:'governor',city:c.id})[0].unit.id;
 prepareEnemyDomestic(s);assert.equal(c.governor,expected);
});

test('expedition recommendations place idle officers before busy officers regardless of ability score',()=>{
 const s=scene(),c=s.cities.find(c=>c.id==='xuchang'),units=cityPersonnel(s,c.id).map(o=>o.unit);
 const best=rankOfficerCandidates(s,units,{task:'expedition',city:c.id})[0].unit;
 assignDomestic(s,c.id,'commerce',best.id);beginDomesticTurn(s);assert.ok(assignmentFor(s,best.id).action);
 const ranked=rankOfficerCandidates(s,units,{task:'expedition',city:c.id});let seenBusy=false;
 for(const {unit} of ranked){if(assignmentFor(s,unit.id)?.action)seenBusy=true;else assert.equal(seenBusy,false);}
 assert.notEqual(ranked[0].unit.id,best.id);
});
