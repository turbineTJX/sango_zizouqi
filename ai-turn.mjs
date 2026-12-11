// A scenario can open mid-turn. Later planning dates follow the calendar.
export const isCampaignPlanningDay=(day,startDay=1)=>
 day>=startDay&&(day===startDay||(day-1)%10===0);

export const isCampaignPlanning=s=>!!s.campaign&&isCampaignPlanningDay(s.campaign.day,s.campaign.startDay)&&s.campaign.phase==='planning'&&!s.finished;
export const isAITurnStart=isCampaignPlanning;
export const nextCampaignPlanningDay=day=>(Math.floor((day-1)/10)+1)*10+1;
