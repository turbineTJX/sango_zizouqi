import {timeLeft} from './skill-time.mjs';
import {CAMPAIGN_TIME} from './combat-rules.mjs';
export const battleDays=steps=>Math.ceil(Math.max(0,steps)/CAMPAIGN_TIME.stepsPerDay);
export const battleDay=steps=>Math.floor(Math.max(0,steps)/CAMPAIGN_TIME.stepsPerDay)+1;
export const battleTimeText=b=>b.deploymentLocked?`交战第 ${Math.min(battleDay(b.tick),battleDays(b.maxTicks||240))} 天（${b.holdUntil?'坚守目标':'最多'} ${battleDays(b.holdUntil||b.maxTicks||240)} 天）`:`战前布阵（${b.holdUntil?'守住城门 '+battleDays(b.holdUntil)+' 天':'最多 '+battleDays(b.maxTicks||240)+' 天'}）`;
export function battleClock(b){
 if(!b.deploymentLocked)return '军略按在场智力蓄势，满条可用';
 return '交战第 '+Math.min(battleDay(b.tick),battleDays(b.holdUntil||b.maxTicks||240))+' 天';
}
export function commandTiming(b,key,design,source){
 const ready=b.commandReady?.[key]||0;
 if(design.maxUses&&b.sides[0].stratagemUses?.[key]>=design.maxUses)return '本场已使用';
 if(ready>b.tick){
  const cast=b.lastCommand?.key===key?b.lastCommand:null;
  const end=cast?.tick+(cast?.source?.resolve||cast?.source?.duration||0);
  const active=end>b.tick&&!design.disciplineDuration?'效果还剩'+timeLeft(end-b.tick)+' · ':'';
  return active+'冷却还剩'+timeLeft(ready-b.tick);
 }
 if(!source)return '';
 const duration=source.resolve||source.duration,parts=[];
 if(design.disciplineDuration)parts.push('时长随各队军纪变化');
 else if(duration)parts.push((source.combination?'最长':'持续')+timeLeft(duration));
 if(design.maxUses===1)parts.push('每场一次');
 else if(design.cooldown)parts.push('冷却'+timeLeft(design.cooldown));
 return parts.join(' · ');
}
export const battleSteps=days=>Math.round(Math.max(0,days)*CAMPAIGN_TIME.stepsPerDay);
