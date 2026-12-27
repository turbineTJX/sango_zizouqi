import assert from 'node:assert/strict';
import {newCampaign,appointGovernor,serializeCampaign,validateCampaign} from '../../strategic-campaign.mjs';
import {servingPeople} from '../../serving-people.mjs';
import {reviewCareer,presentPetitions,trackOfficeDay} from '../../officer-career.mjs';
import {changeMerit} from '../../progression.mjs';
import {report} from '../../talent-search.mjs';

export const districtId='person-255',governorId='person-449',commanderId='liao';
// Use the opening roster and genuine eligibility checks. Only the service
// history and merit gains are arranged to show all three petitions at once.
export function officeScenario(){
 const s=newCampaign(81),home=s.cities.find(c=>c.id==='xuchang');
 assert.equal(appointGovernor(s,home.id,districtId),null);
 const people=servingPeople(s),seats=new Map([[districtId,home]]);
 const requests=new Map([[180,[commanderId,'command']],[190,[governorId,'governor']],[200,[districtId,'district']]]);
 for(let day=141;day<=200;day++){
  s.campaign.day=day;s.turn=Math.ceil(day/10);
  trackOfficeDay(s,people.get(districtId),seats);
  if(!requests.has(day))continue;
  const [id,kind]=requests.get(day),o=people.get(id),r=s.campaign.talent.records[id],queue=new Map();
  r.workedDays=day-140;s.campaign.domestic.loyalty[id]=81;
  changeMerit(o.unit,800);
  reviewCareer(s,o,r,false,report,queue);presentPetitions(s,queue,report);
  assert.equal(s.campaign.stipends[id].career.request?.kind,kind);
 }
 s.campaign.day=201;s.turn=21;s.campaign.domestic.lastFinishedDay=s.campaign.talent.lastDay=200;
 return validateCampaign(JSON.parse(serializeCampaign(s)));
}
