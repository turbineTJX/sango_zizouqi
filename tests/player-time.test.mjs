import test from 'node:test';import assert from 'node:assert/strict';
import {battleClock,commandTiming,battleDay,battleDays,battleTimeText,battleSteps} from '../player-time.mjs';
import {newCampaign} from './helpers/auto-domestic-campaign.mjs';
import {campaignBattleBar} from '../strategic-view.mjs';
test('军略期限以当前累计回合计算，蓄满和冷却分开',()=>{
 const b={deploymentLocked:true,tick:50,commandReady:{},sides:[{}]};
 assert.match(battleClock(b),/第 3 天 · 今日 2\/24 · 总计 50 回合/);
 const timing=()=>commandTiming(b,'fortify',{cooldown:28},{duration:16});
 assert.equal(timing(),'预计至第 66 回合 · 第 78 回合冷却结束');
 b.commandReady.fortify=78;b.tick=55;
 assert.equal(timing(),'第 78 回合冷却结束');
 b.lastCommand={key:'fortify',tick:50,source:{duration:16}};
 assert.match(timing(),/预计至第 66 回合/);
 assert.match(battleClock({...b,tick:24}),/第 2 天 · 今日 0\/24/);
});
test('player dates distinguish current day and completed duration without exposing steps',()=>{
 assert.equal(battleDay(48),3);assert.equal(battleDays(48),2);assert.equal(battleSteps(15),360);
 assert.equal(battleTimeText({tick:48,maxTicks:720,deploymentLocked:true}),'交战第 3 天（最多 30 天）');
 assert.equal(battleTimeText({tick:720,maxTicks:720,deploymentLocked:true}),'交战第 30 天（最多 30 天）');
 const s=newCampaign();s.campaign.day=10;s.campaign.stepInDay=0;s.campaign.focusId='test';s.campaign.battles.push({id:'test',startedDay:8});const html=campaignBattleBar(s);assert.match(html,/交战第 3 天/);assert.doesNotMatch(html,/日内|0\/24|720|推进本日|campaign-day/);
});
