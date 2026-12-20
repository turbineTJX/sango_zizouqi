import {isCampaignPlanningDay} from './campaign-calendar.mjs';
export {isCampaignPlanningDay,nextCampaignPlanningDay} from './campaign-calendar.mjs';

export const isCampaignPlanning=s=>!!s.campaign&&isCampaignPlanningDay(s.campaign.day,s.campaign.startDay)&&s.campaign.phase==='planning'&&!s.finished;
export const isAITurnStart=isCampaignPlanning;
