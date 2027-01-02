import test from 'node:test';import assert from 'node:assert/strict';
import {battleClock,commandTiming,battleDay,battleDays,battleTimeText,battleSteps} from '../player-time.mjs';
import {newCampaign} from './helpers/auto-domestic-campaign.mjs';
import {campaignBattleBar} from '../strategic-view.mjs';
test('军略按天计时，跨日不提前结束，蓄满和冷却分开',()=>{
 const b={deploymentLocked:true,tick:23,commandReady:{},sides:[{}]};
 assert.equal(battleClock(b),'交战第 1 天');
 const timing=()=>commandTiming(b,'fortify',{cooldown:72},{duration:48});
 assert.equal(timing(),'持续2天 · 冷却3天');
 b.commandReady.fortify=95;b.tick=24;
 b.lastCommand={key:'fortify',tick:23,source:{duration:48}};
 assert.equal(timing(),'效果还剩不足2天 · 冷却还剩不足3天');
 assert.equal(battleClock(b),'交战第 2 天');
 b.tick=71;assert.equal(timing(),'冷却还剩1天');
 b.tick=94;assert.equal(timing(),'冷却还剩不足1天');
});
test('player dates distinguish current day and completed duration without exposing steps',()=>{
 assert.equal(battleDay(48),3);assert.equal(battleDays(48),2);assert.equal(battleSteps(15),360);
 assert.equal(battleTimeText({tick:48,maxTicks:720,deploymentLocked:true}),'交战第 3 天（最多 30 天）');
 assert.equal(battleTimeText({tick:720,maxTicks:720,deploymentLocked:true}),'交战第 30 天（最多 30 天）');
 const s=newCampaign();s.campaign.day=10;s.campaign.stepInDay=0;s.campaign.focusId='test';s.campaign.battles.push({id:'test',startedDay:8});const html=campaignBattleBar(s);assert.match(html,/交战第 3 天/);assert.doesNotMatch(html,/日内|0\/24|720|推进本日|campaign-day/);
});
