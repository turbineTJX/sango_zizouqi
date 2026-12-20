// Simulation time is independent of playback speed. A custom scenario can
// open mid-turn, but its next planning day still falls on the normal calendar.
export const CAMPAIGN_TIME = Object.freeze({daysPerTurn:10,stepsPerDay:24,maxBattleDays:30});
const {daysPerTurn}=CAMPAIGN_TIME;
export const campaignTurn=day=>Math.floor((day-1)/daysPerTurn)+1;
export const dayInTurn=day=>(day-1)%daysPerTurn+1;
export const isCampaignTurnEnd=day=>dayInTurn(day)===daysPerTurn;
export const isCampaignPlanningDay=(day,startDay=1)=>
 day>=startDay&&(day===startDay||dayInTurn(day)===1);
export const nextCampaignPlanningDay=day=>campaignTurn(day)*daysPerTurn+1;

export function calendar(s){
 const {day}=s.campaign;
 return {day,turn:campaignTurn(day),dayInTurn:dayInTurn(day)};
}
