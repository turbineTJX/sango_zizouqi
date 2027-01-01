import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,activeBattles,chooseEncounter,commissionProject} from './automatic-domestic-campaign.mjs';
import {assignDomestic,ACTIONS,cancelDomestic} from '../domestic.mjs';
import {cityStaffStatus,pendingDomesticAlerts,acknowledgeDomesticAlerts} from '../domestic-feedback.mjs';
import {startTalentProject,resolveTalentOffers} from '../talent-lifecycle.mjs';
import {talentKey,projectNeed} from '../talent-core.mjs';
import {readyTalent} from '../tests/helpers/talent.mjs';
import {peacefulCities} from '../tests/helpers/field-campaign.mjs';
import {addCityGold} from '../city-resources.mjs';

export function rewardReportFixture(){
 const s=peacefulCities(newCampaign(81,'guandu-200')),c=s.cities.find(c=>c.id==='xuchang');addCityGold(s,c,100000-c.gold);
 // Chenliu is outside Xuchang's current contact radius. Keep the signature
 // in Chenliu and charge the same city that supplied the local recruiter.
 const seat=s.cities.find(t=>t.id==='chenliu'),officer=cityStaffStatus(s,seat).idle[0].unit;
 const scientist=cityStaffStatus(s,c).idle[1].unit;
 const outcome=kind=>s.campaign.activity.nodes.find(n=>n.result?.reward?.kind===kind&&n.cityId===c.id&&n.faction==='cao');
 assert.equal(commissionProject(s,c.id,'farm'),null);
 for(const [key,def]of Object.entries(ACTIONS))if(def.direction==='technology'&&key!=='research')c.domestic.cooldowns[key]=10000;
 assignDomestic(s,c.id,'technology',scientist.id);
 for(let i=0;i<65&&['building','technology'].some(kind=>!outcome(kind));i++){
  if(s.campaign.phase==='planning')beginExecution(s);for(const r of activeBattles(s).filter(r=>r.awaiting))chooseEncounter(s,r.id,false);advanceCampaignDay(s);
 }
 const building=outcome('building');assert.ok(building);
 const technology=outcome('technology');assert.ok(technology);
 const p=readyTalent(s,seat.id);addCityGold(s,seat,-180);
 startTalentProject(s,{officerId:officer.id,action:{key:'hire',targetId:p.id,cost:180}},seat);s.campaign.talent.projects[talentKey(p.id,'cao')].progress=projectNeed(p.id);resolveTalentOffers(s,cancelDomestic);
 const talent=s.campaign.activity.nodes.find(n=>n.category==='talent'&&n.phase==='signed'&&n.officerId===p.id);assert.ok(talent);
 while(s.campaign.phase!=='planning'){for(const r of activeBattles(s).filter(r=>r.awaiting))chooseEncounter(s,r.id,false);advanceCampaignDay(s);}
 const pending=pendingDomesticAlerts(s);assert.ok(pending.includes(talent)&&!pending.includes(building)&&!pending.includes(technology));
 acknowledgeDomesticAlerts(s,pending.filter(n=>n!==talent).map(n=>n.id));
 return s;
}
