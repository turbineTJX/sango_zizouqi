import {revoltWarning} from '../revolt-state.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {assignmentFor} from '../domestic-state.mjs';
import {assignDomestic} from '../domestic-appointments.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {TALENT_RULES,loyaltyWarningThreshold,firstService,knownTalentWorld} from '../talent-core.mjs';
import {talentCandidates} from '../talent-search.mjs';
import {domesticWorkBudget} from '../domestic-candidates.mjs';
import {cityNeedsAgriculture,cityNeedsCommerce} from '../economy.mjs';
import {orderedDomesticRules} from './rule-match.mjs';
import {officerCommitments,frontlineMissions,closeFrontlineMission} from './faction-coordination.mjs';
import {appendActivityNode} from '../activity-nodes.mjs';

export function retentionNeeded(s,c){
 return cityPersonnel(s,c.id).some(o=>revoltWarning(s,c,o.unit.id)||(s.campaign.domestic.loyalty[o.unit.id]??85)<Math.min(85,loyaltyWarningThreshold(s,o.unit.id,c.owner)+15));
}
// Only a funded, confirmed local lead can justify a new appointment.
// Existing frontline commitments may be handed off for urgent loyalty work only.
function localApplicant(s,c){
 if(c.domestic.focus||!Object.entries(s.campaign.talent.knowledge[c.owner]||{}).some(([id,k])=>
   k.locationConfirmed&&k.lastKnownCityId===c.id&&(firstService(s,id)===c.owner||s.campaign.talent.records[id]?.defeatHistory.length)))return false;
 if(domesticWorkBudget(s,c).gold<TALENT_RULES.localApplicantCost)return false;
 const view=knownTalentWorld(s,c.owner);
 return talentCandidates(view,c,'hire').some(p=>(p.check.interest||s.campaign.talent.records[p.id]?.defeatHistory.length)&&view.campaign.talent.knowledge[c.owner][p.id].lastKnownCityId===c.id);
}
export function preparePersonnelRetention(s,c){
 const urgent=retentionNeeded(s,c);
 if(!urgent&&!localApplicant(s,c))return;
 const orders=[...s.campaign.domestic.orders,...(s.campaign.diplomacy?.orders||[])];
 const reserved=new Set(orders.flatMap(q=>q.officerIds));
 const people=cityPersonnel(s,c.id).filter(({unit,army,destination})=>{
  if(army||destination||unit.mission||unit.scouting||reserved.has(unit.id)||diplomaticAssignment(s,unit.id))return false;
  const promise=s.campaign.ai.staffing.find(p=>p.officerId===unit.id);
  return !promise||promise.phase==='work'&&promise.faction===c.owner&&promise.cityId===c.id&&promise.direction==='talent';
 });
 const existing=people.find(o=>assignmentFor(s,o.unit.id)?.direction==='talent'&&!officerCommitments(s,o.unit.id).length);
 const retain=id=>{if(!s.campaign.ai.staffing.some(p=>p.officerId===id))s.campaign.ai.staffing.push({officerId:id,faction:c.owner,cityId:c.id,direction:'talent',phase:'work',createdDay:s.campaign.day,arrivedDay:s.campaign.day});};
 if(existing){retain(existing.unit.id);return;}
 const eligible=people.filter(o=>{
  const a=assignmentFor(s,o.unit.id);
  if(a?.action||a?.proposal||a?.direction==='agriculture'&&cityNeedsAgriculture(s,c)||a?.direction==='commerce'&&cityNeedsCommerce(s,c))return false;
  return officerCommitments(s,o.unit.id).every(r=>urgent&&r.kind==='frontline'&&r.cityId===c.id);
 });
 for(const {unit} of orderedDomesticRules(eligible.map(o=>o.unit),'talent')){
  const held=frontlineMissions(s,c.owner).filter(m=>m.officerIds.includes(unit.id)),saved=held.map(m=>[m,[...m.officerIds]]);
  for(const m of held)m.officerIds=m.officerIds.filter(id=>id!==unit.id);
  const error=assignDomestic(s,c.id,'talent',unit.id,{scheduled:true,faction:c.owner});
  if(error){for(const [m,ids]of saved)m.officerIds=ids;continue;}
  for(const m of held)if(!m.officerIds.length){m.officerIds=[unit.id];closeFrontlineMission(s,m,'complete','前线人员交接给本城真实人才维护工作');}
  retain(unit.id);
  const text=urgent?`${c.name}出现忠诚维护需求，${unit.name}交接至人才事务，按共同费用与时间安抚本城人员。`:`${c.name}有在野人才来投，${unit.name}受命办理人才事务。`;
  appendActivityNode(s,{sourceId:`retention:${c.id}:${s.campaign.day}`,category:'personnel',phase:'staffing',faction:c.owner,cityId:c.id,officerId:unit.id,text});
  return;
 }
}
