import test from 'node:test';
import assert from 'node:assert/strict';
import {campaignLesson,campaignLessons,nextCampaignLesson,lessonInstruction,completedLessons,rememberLessonVictory} from '../campaign-lessons.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {historicalBattleDraft,HISTORICAL_BATTLES} from '../historical-battle-library.mjs';
import {deployUnit,lockDeployment,validateSave} from '../engine.mjs';
import {appendBattleLog,BATTLE_LOG_LIMIT,validBattleMoments} from '../battle-log.mjs';
import {recordRoutIntent} from '../battle-journal.mjs';
import {battleReviewMarkup} from '../battle-review.mjs';
import {offersScoutLesson,scoutLessonStage,scoutLessonReport,validScoutLesson} from '../opening-scout-lesson.mjs';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from './helpers/auto-domestic-campaign.mjs';
import {dispatchScout,scoutCandidates,recallScout} from '../scouting.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';

test('the six lessons use the historical rosters, only victories are recorded, and the final chapter ends the course',()=>{
 const ids=campaignLessons.map(l=>l.id);
 assert.deepEqual(ids,['hefei','xiapi','guandu','chibi','yiling','wuzhang']);
 assert.deepEqual(new Set(ids),new Set(HISTORICAL_BATTLES.map(h=>h.id)));
 const records=new Map(),storage={getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v)};
 for(const [i,id] of ids.entries()){
  assert.equal(historicalBattleDraft(id).mapId,id);
  assert.equal(nextCampaignLesson(id)?.id,ids[i+1]);
 }
 for(const winner of [1,null])rememberLessonVictory(storage,'hefei',{winner});
 rememberLessonVictory(storage,'custom-battle',{winner:0});assert.deepEqual(completedLessons(storage),[]);
 rememberLessonVictory(storage,'hefei',{winner:0});rememberLessonVictory(storage,'hefei',{winner:0});
 assert.deepEqual(completedLessons(storage),['hefei']);
});

test('Hefei guides actual deployment, preserves it across a reload, and follows battle phase',()=>{
 const s=generateBattle(historicalBattleDraft('hefei')),lesson=campaignLesson('hefei');
 s.testScenario.lessonId=lesson.id;
 assert.match(lessonInstruction(lesson,s.battle),/拖到李典旁边/);
 assert.equal(deployUnit(s.battle,'person-70',2,3),null);
 const copy=validateSave(structuredClone(s));assert.match(lessonInstruction(lesson,copy.battle),/已相邻/);
 assert.equal(lockDeployment(copy.battle),null);assert.equal(lessonInstruction(lesson,copy.battle),lesson.fight);
 s.testScenario.lessonId='xiapi';assert.throws(()=>validateSave(s),/教学战役/);
});

test('the review keeps the real morale changes after the journal rolls and reads old reports without inferring events',()=>{
 const {battle:b}=generateBattle(historicalBattleDraft('hefei')),allies=b.sides[0].units;
 const first=allies[0],second=allies[1];second.intent=32;
 recordRoutIntent(b,first,[{unit:second,amount:12}]);
 recordRoutIntent(b,second,[{unit:first,amount:7}]);
 for(let i=0;i<=BATTLE_LOG_LIMIT;i++)appendBattleLog(b,'普通攻击','attack');
 assert.equal(b.logs.length,BATTLE_LOG_LIMIT);assert.ok(!b.logs.some(row=>row.text.includes('溃败')));
 assert.equal(b.moments.length,2);assert.ok(validBattleMoments(b.moments,b.tick));
 assert.equal(validBattleMoments([...b.moments,b.moments[0]],b.tick),false);
 const report={stats:[{killed:20,wounded:12},{killed:30,wounded:5}],growth:[],moments:b.moments};
 assert.ok(battleReviewMarkup(report).includes(second.name+' −12（44→32）'));
 assert.ok(battleReviewMarkup(report,b.moments,1,['守军','攻军']).includes('守军'+first.name));
 delete report.moments;assert.doesNotMatch(battleReviewMarkup(report),/关键战况/);
});

test('the optional scout goal uses a paid real journey, survives saves, and stays private to Cao Cao',()=>{
 assert.ok(offersScoutLesson('guandu-200','cao',false));
 assert.equal(offersScoutLesson('guandu-200','cao',true),false);
 assert.equal(offersScoutLesson('guandu-200','yuan',false),false);
 const state=newCampaign(203,'guandu-200'),home=state.cities.find(c=>c.id==='xuchang');
 const id=scoutCandidates(state,home.id)[0].unit.id;assert.equal(scoutLessonStage(state),null);
 state.campaign.openingScoutLesson=true;assert.equal(scoutLessonStage(state),'dispatch');
 assert.equal(dispatchScout(state,home.id,id,'chenliu'),null);assert.equal(scoutLessonStage(state),'outbound');
 assert.equal(recallScout(state,id),null);assert.equal(scoutLessonStage(state),'dispatch');
 const gold=home.gold;assert.equal(dispatchScout(state,home.id,id,'chenliu'),null);
 assert.equal(home.gold,gold-40);
 const copy=validateCampaign(JSON.parse(serializeCampaign(state)));
 assert.equal(beginExecution(copy),null);
 for(let i=0;i<16&&copy.campaign.openingScoutLesson===true;i++){
  if(copy.campaign.phase==='planning')assert.equal(beginExecution(copy),null);
  advanceCampaignDay(copy);
 }
 const lesson=copy.campaign.openingScoutLesson;
 assert.equal(scoutLessonStage(copy),'report');assert.ok(lesson.contacts.length>0);
 assert.ok(validScoutLesson(copy.campaign));
 const restored=validateCampaign(JSON.parse(serializeCampaign(copy)));
 assert.deepEqual(restored.campaign.openingScoutLesson,lesson);
 assert.equal(intelligenceWorld(restored,'yuan').campaign.openingScoutLesson,undefined);
 assert.match(scoutLessonReport(lesson,d=>'第'+d+'日'),/守兵/);
 delete restored.campaign.openingScoutLesson;assert.equal(scoutLessonStage(restored),null);
});
