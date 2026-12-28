import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign} from '../strategic-campaign.mjs';
import {HAN_COURT} from '../data/design/han-commands.mjs';
import {settleRevolts} from '../officer-revolt.mjs';
import {activityReportMarkup,outcomeReportData,outcomeReportMarkup,reportTone} from '../reward-presentation.mjs';

// Isolate the political settlement and read the records it actually emits.
function settle(s,day){
 s.campaign.day=day;s.turn=day/10;
 settleRevolts(s);
 return s.campaign.activity.nodes.filter(n=>n.day===day);
}

test('汉廷预告分镇时可查看本城，交接后双方按当日记录核对驻地和归属',()=>{
 const s=newCampaign(417,'yellow-184',HAN_COURT);
 const warning=settle(s,40).find(n=>n.officerId==='cao'&&n.phase==='revolt-warning');
 assert.equal(warning.result.revolt,'mandate');
 const card=outcomeReportMarkup(s,warning);
 assert.match(card,/曹操将奉诏分镇/);
 assert.match(card,/调离主将/);
 assert.match(card,/data-kind="city" data-id="chenliu"/);
 assert.doesNotMatch(card,/人才事务|有自立之意|report-concern/);
 const records=settle(s,50).filter(n=>n.category==='occupation'&&n.officerId==='cao');
 assert.deepEqual(new Set(records.map(n=>n.phase)),new Set(['captured','lost']));
 for(const n of records){
  const {title,facts}=outcomeReportData(s,n);
  assert.equal(title,'曹操奉诏分镇');
  assert.equal(reportTone(n),'notice');
  assert.equal(facts.find(f=>f.label==='交接地点').value,s.cities.find(c=>c.id===n.cityId).name);
  assert.match(facts.find(f=>f.label==='归属').value,/→ 曹操$/);
 }
 assert.equal(s.campaign.revolts.warnings.cao,undefined);
 assert.match(activityReportMarkup(s,warning),/曹操将奉诏分镇/);
});

test('普通太守异动仍可进入人才事务，钟繇反叛后两方收到不同的战报',()=>{
 const s=newCampaign(417,'guandu-200','cao'),city=s.cities.find(c=>c.id==='town-18');
 const id=city.governor;
 s.campaign.domestic.loyalty[id]=42;s.campaign.revolts.seed=1972;
 const warning=settle(s,10).find(n=>n.officerId===id&&n.phase==='revolt-warning');
 const card=outcomeReportMarkup(s,warning);
 assert.match(card,/钟繇有自立之意/);
 assert.match(card,/data-action="domestic-direction-open"[^>]*data-town="town-18"/);
 const news=settle(s,20).filter(n=>n.category==='occupation'&&n.cityId===city.id);
 assert.equal(outcomeReportData(s,news.find(n=>n.phase==='lost')).title,'长安发生反叛');
 assert.equal(outcomeReportData(s,news.find(n=>n.phase==='captured')).title,'长安举兵自立');
});
