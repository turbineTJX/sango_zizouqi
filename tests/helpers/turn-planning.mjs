import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,appointGovernor,activeBattles,chooseEncounter} from './auto-domestic-campaign.mjs';
import {peacefulCities} from './field-campaign.mjs';
import {assignDomestic} from '../../domestic.mjs';
import {cityPersonnel} from '../../city-personnel.mjs';
import {syncResourceTotals} from '../../city-resources.mjs';

// Fully staff both cities before advancing, leaving agriculture uncovered.
// Low opening stores make the second turn a real opportunity to reconsider.
export function staffedCampaign({advance=true}={}){
 const s=peacefulCities(newCampaign(19));
 for(const city of s.cities.filter(c=>c.owner===s.campaign.playerFaction)){
  const people=cityPersonnel(s,city.id);
  if(!city.governor)assert.equal(appointGovernor(s,city.id,people[0].unit.id),null);
  const jobs=['commerce','military','martial','technology','talent'];
  for(const [i,{unit}] of people.entries())assert.equal(assignDomestic(s,city.id,jobs[i%jobs.length],unit.id),null);
  city.grain=3500;
 }
 syncResourceTotals(s);
 if(!advance)return s;
 assert.equal(beginExecution(s),null);
 for(let i=0;i<30&&s.campaign.phase!=='planning';i++){
  for(const r of activeBattles(s).filter(q=>q.awaiting))chooseEncounter(s,r.id,false);
  advanceCampaignDay(s);
 }
 assert.equal(s.campaign.day,11);
 return s;
}
