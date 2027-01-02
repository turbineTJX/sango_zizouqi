import {CAMPAIGN_TIME} from './campaign-calendar.mjs';

// Durations start at cast, even when the next calendar day is one step away.
// Design weights distinguish short effects, sustained effects and long orders.
export const DAY=CAMPAIGN_TIME.stepsPerDay;
export const skillDays=weight=>weight>0?(weight>=20?3:weight>=10?2:1):0;
export const skillDuration=weight=>DAY*skillDays(weight);
export const cooldownSteps=(steps,minDays=1)=>steps?DAY*Math.max(minDays,Math.round(steps/DAY)):0;
// A shared pause and each slot's own cooldown run concurrently from cast start.
export const tacticCooldown=s=>{
 if(s.passive)return 0;
 const major=s.special||s.threshold>=32||['stun','confuse','seal'].includes(s.control||s.statusKey||s.effect);
 return cooldownSteps(s.cooldown,major?3:2);
};
export const refreshDays=strength=>strength>=.6?2:1;
export const dayCount=steps=>Math.ceil(Math.max(0,steps)/DAY);
export const timeLeft=steps=>steps<=0?'即将结束':steps<DAY?'不足1天':
  steps%DAY?'不足'+dayCount(steps)+'天':dayCount(steps)+'天';
// Passive triggers can recur within a day. Show their rate without exposing simulation steps.
export const daySpan=steps=>steps===180?'七天半':steps>=DAY?Number((steps/DAY).toFixed(2))+'天':
  ({1:'短暂',2:'十二分之一天',3:'八分之一天',4:'六分之一天',5:'约五分之一天',10:'约五分之二天',6:'四分之一天',8:'三分之一天',12:'半天'})[steps]||'约'+Number((steps/DAY).toFixed(2))+'天';
export const treasureDays=weight=>weight>6?2:1;
export const orderDuration=(weight,power=1)=>skillDuration(Math.round(weight*power));
// Preserve the pre-conversion total, including bonuses to the number of pulses.
export const dailyRate=(amount,weight)=>Math.max(amount>0?1:0,Math.round(amount*weight/skillDuration(weight)));
