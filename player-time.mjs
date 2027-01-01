import {CAMPAIGN_TIME} from './combat-rules.mjs';
export const battleDays=steps=>Math.ceil(Math.max(0,steps)/CAMPAIGN_TIME.stepsPerDay);
export const battleDay=steps=>Math.floor(Math.max(0,steps)/CAMPAIGN_TIME.stepsPerDay)+1;
export const battleTimeText=b=>b.deploymentLocked?`交战第 ${Math.min(battleDay(b.tick),battleDays(b.maxTicks||240))} 天（${b.holdUntil?'坚守目标':'最多'} ${battleDays(b.holdUntil||b.maxTicks||240)} 天）`:`战前布阵（${b.holdUntil?'守住城门 '+battleDays(b.holdUntil)+' 天':'最多 '+battleDays(b.maxTicks||240)+' 天'}）`;
export function battleClock(b){
 const perDay=CAMPAIGN_TIME.stepsPerDay;
 if(!b.deploymentLocked)return '军略按在场智力逐回合蓄势，满条可用';
 const day=Math.min(battleDay(b.tick),battleDays(b.holdUntil||b.maxTicks||240));
 return '第 '+day+' 天 · 今日 '+(b.tick-(day-1)*perDay)+'/'+perDay+' · 总计 '+b.tick+' 回合';
}
export function commandTiming(b,key,design,source){
 const ready=b.commandReady?.[key]||0;
 if(design.maxUses&&b.sides[0].stratagemUses?.[key]>=design.maxUses)return '本场已使用';
 if(ready>b.tick){
  const cast=b.lastCommand?.key===key?b.lastCommand:null;
  const end=cast?.tick+(cast?.source?.resolve||cast?.source?.duration||0);
  const active=end>b.tick&&!design.disciplineDuration?'预计至第 '+end+' 回合 · ':'';
  return active+'第 '+ready+' 回合冷却结束';
 }
 if(!source)return '';
 const duration=source.resolve||source.duration,parts=[];
 if(design.disciplineDuration)parts.push('时长随各队军纪变化');
 else if(duration)parts.push((source.combination?'最长至':'预计至')+'第 '+(b.tick+duration)+' 回合');
 if(design.maxUses===1)parts.push('每场一次');
 else if(design.cooldown)parts.push('第 '+(b.tick+design.cooldown)+' 回合冷却结束');
 return parts.join(' · ');
}
export const battleSteps=days=>Math.round(Math.max(0,days)*CAMPAIGN_TIME.stepsPerDay);
