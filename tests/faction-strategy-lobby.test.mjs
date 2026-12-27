import assert from 'node:assert/strict';
import test from 'node:test';
import {nationalStrategies,nationalStrategyMarkup} from '../national-lobby.mjs';
import {newCampaign,serializeCampaign,validateCampaign,advanceCampaignDay} from '../strategic-campaign.mjs';
import {setFactionStrategies,planStrategicAI} from '../strategic-ai.mjs';
import {cityVisible} from '../strategic-vision.mjs';
import {strategicView} from '../strategic-view.mjs';

const start={scenarioId:'guandu-200',faction:'cao',allAI:true};
test('四轮覆盖同一君主的四种打法，换回亲自指挥时排除新选玩家',()=>{
 const draft={...start,strategies:nationalStrategies(start,'mix')};
 const choices=[];
 for(let i=0;i<4;i++){
  choices.push(draft.strategies);
  draft.strategies=nationalStrategies(draft,'rotate');
 }
 assert.deepEqual(choices[0],draft.strategies);
 for(const f of Object.keys(choices[0]))assert.equal(new Set(choices.map(c=>c[f])).size,4);
 draft.faction='yuan';draft.allAI=false;
 const arms=nationalStrategies(draft);
 assert.equal(arms.cao,'balanced');assert.equal(arms.yuan,undefined);
 assert.doesNotMatch(nationalStrategyMarkup(draft,arms),/data-faction-strategy="yuan"/);
 const s=newCampaign(521200,draft.scenarioId,draft.faction);
 setFactionStrategies(s,arms);assert.ok(!s.campaign.ai.factions.yuan);
});

test('同局观战只显示当前视角的打法，保存续行不重选',()=>{
 const s=newCampaign(643,start.scenarioId,'cao',{allAI:true});
 setFactionStrategies(s,{...nationalStrategies(start,'mix'),cao:'link'});
 const screen=strategicView(s,{},{retainMap:true,deferHiddenPanel:true});
 assert.match(screen,/观战 · 连城/);
 assert.doesNotMatch(screen,/观战 · 抢攻/);
 advanceCampaignDay(s);
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
 advanceCampaignDay(s);advanceCampaignDay(copy);
 assert.equal(serializeCampaign(copy)===serializeCampaign(s),true);
});

test('改变迷雾中敌城的兵员和钱粮，四种打法都不会改变本方命令',()=>{
 for(const id of ['balanced','guard','rush','link']){
  const s=newCampaign(203,'guandu-200','cao');
  setFactionStrategies(s,{yuan:id});
  const copy=structuredClone(s);
  const hidden=copy.cities.find(c=>c.owner==='cao'&&c.units.length&&!cityVisible(copy,c.id,'yuan'));
  assert.ok(hidden);
  hidden.grain=0;hidden.gold=0;hidden.manpower=0;
  for(const u of hidden.units)u.troops=1;
  const review=game=>{
   planStrategicAI(game);
   const c=game.campaign,own=rows=>rows.filter(x=>x.faction==='yuan');
   return [c.ai.factions.yuan,own(c.ai.plans),own(c.ai.decisions),own(c.scouting.tasks),own(c.domestic.orders)];
  };
  assert.deepEqual(review(s),review(copy),id);
 }
});
