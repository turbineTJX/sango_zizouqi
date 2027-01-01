import {HAN_FIRST_PATRONS,HISTORICAL_SERVICE,REFUGE_PATRONS} from './data/design/historical-service.mjs';
import {strategyTraits,personalTies,serviceAffinity} from './officer-strategy.mjs';
import {nationalScenario} from './national-scenarios.mjs';
import {factionHasMainCity,isMainCity} from './city-classification.mjs';
import {strategicTraits} from './strategic-traits.mjs';
import {cityRoads,adjacentCityPath} from './road-network.mjs';
import {cityUnitRows} from './city-units.mjs';
import {servingPeople} from './serving-people.mjs';
export {servingPeople,withServingPeopleQueries} from './serving-people.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {battleWounded} from './combat-rules.mjs';
import {relationshipScore} from './relationships.mjs';
import {DOMESTIC_ACTION_DESIGNS} from './data/design/domestic-actions.mjs';
import {loyaltyAction} from './officer-reactions.mjs';
import {compatibilityInfo} from './domestic-cooperation.mjs';
import {diplomaticFeeReserve,diplomaticAssetReserve,diplomaticProtection} from './diplomacy-relations.mjs';
import {cityPayroll,initialGrade,officerGrade} from './officer-salaries.mjs';
import {cityVisible,intelligenceWorld,observedArmies,visionSources} from './strategic-vision.mjs';
import {TALENT_LOYALTY_RULES as LOYALTY,CAREER_RULES,REVOLT_RULES} from './data/design/talent-loyalty.mjs';
import {cachedRead,readQueryCache} from './read-query-scope.mjs';

export const TALENT_RULES=Object.freeze({version:3,standardSoldiers:6000,adultAge:16,seekDays:180,graceDays:90,localApplicantCost:30});
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const talentTurn=s=>Math.floor((s.campaign.day-1)/10);
export const talentKey=(id,faction)=>`${id}:${faction}`;
export const talentQuality=u=>Math.max(...['leadership','force','intellect','politics','charm'].map(k=>u[k]??0));
export const righteousness=id=>strategyTraits(OFFICER_BY_ID[id]).attachment;
export const relation=(s,a,b)=>!a||!b?50:a===b?100:relationshipScore(a,b,s.relationshipScores,s.relationshipTypes);
export function officerAffinity(s,id,patron){
 return serviceAffinity(strategyTraits(OFFICER_BY_ID[id]),strategyTraits(OFFICER_BY_ID[patron]),relation(s,id,patron));
}
export function affinityFit(a,b){const {distance}=compatibilityInfo(OFFICER_BY_ID[a],OFFICER_BY_ID[b]);return distance===null?50:100-distance*100/75;}
import {factionLord,isLord} from './faction-lord.mjs';
export {factionLord,isLord} from './faction-lord.mjs';
export {factionGold} from './city-resources.mjs';
export {addCityGold} from './city-resources.mjs';
export function cityReserve(s,c){
 const reserves=readQueryCache(s,'city-gold-reserve');
 if(reserves?.has(c))return reserves.get(c);
 const p=cityPayroll(s,c);
 const total=c.budget.goldReserve+p.due+p.reserved+p.arrears+diplomaticFeeReserve(s,c.owner,c.id)+diplomaticAssetReserve(s,c.owner,'gold',c.id)+(s.campaign.domestic?.orders||[]).filter(q=>q.kind==='transfer'&&q.cityId===c.id).reduce((n,q)=>n+(q.cargo?.gold||0),0);
 reserves?.set(c,total);
 return total;
}
export const factionReserve=(s,f)=>s.cities.filter(c=>c.owner===f).reduce((n,c)=>n+cityReserve(s,c),0);
export const cityBesieged=(s,id)=>s.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===id);
export const nearby=(s,a,b)=>cachedRead(s,'nearby',JSON.stringify([a,b]),()=>a===b||cityRoads(s).some(([x,y])=>x===a&&y===b||x===b&&y===a));
export function legalRoad(s,a,b){
 return !cityBesieged(s,a)&&!cityBesieged(s,b)&&s.roads.some(([x,y])=>x===a&&y===b||x===b&&y===a)&&!s.armies.some(x=>x.travel&&x.units.some(u=>u.troops>0)&&[x.travel.from,x.travel.to].includes(a)&&[x.travel.from,x.travel.to].includes(b));
}
export const localContact=(s,a,b)=>cachedRead(s,'local-contact',JSON.stringify([a,b]),()=>!cityBesieged(s,a)&&!cityBesieged(s,b)&&(a===b||(()=>{let from=a;const path=adjacentCityPath(s,a,b);return !!path&&path.every(to=>{const ok=legalRoad(s,from,to);from=to;return ok;});})()));
export function refreshTalentDemand(s,force=false){
 const t=s.campaign.talent,month=Math.floor(talentTurn(s)/3);
 const signature=JSON.stringify([s.cities.map(c=>[c.id,c.owner,c.units.map(u=>u.id)]),s.armies.map(a=>[a.id,a.faction,a.units.map(u=>u.id)]),s.campaign.idle.map(o=>[o.unit.id,o.faction])]);
 if(!force&&t.demandSignature===signature&&t.demandMonth===month)return;
 t.demandSignature=signature;t.demandMonth=month;
 const factions=new Set([...s.cities.map(c=>c.owner),...servingPeople(s).values()].map(x=>typeof x==='string'?x:x.faction));
 for(const f of factions){
  if(f==='neutral')continue;
  // Only main cities have civil posts. Troops and wounded at a 府 still
  // require officers, so keep the military count over every holding below.
  const cities=s.cities.filter(c=>c.owner===f&&isMainCity(c)).length,seen=new Set();let soldiers=0;
  for(const a of s.armies.filter(a=>a.faction===f&&!a.disbanded)){
   const battle=s.campaign.battles.find(r=>!r.settled&&r.armyIds.includes(a.id));
   for(const u of a.units){if(seen.has(u.id))continue;seen.add(u.id);const live=battle?.battle.sides.flatMap(x=>x.units).find(x=>x.armyId===a.id&&x.id===u.id);soldiers+=live?live.hp+u.wounded+battleWounded(live):u.troops+u.wounded;}
  }
  for(const c of s.cities.filter(c=>c.owner===f)){soldiers+=c.wounded||0;for(const u of c.units)if(!seen.has(u.id)){seen.add(u.id);soldiers+=u.troops+u.wounded;}}
  for(const o of s.campaign.idle.filter(o=>o.faction===f))if(!seen.has(o.unit.id)){seen.add(o.unit.id);soldiers+=o.unit.troops+o.unit.wounded;}
  const military=Math.ceil(soldiers/TALENT_RULES.standardSoldiers);
  t.demands[f]={cities,soldiers,demand:Math.max(1,4*cities+military+Math.ceil(.25*military))};
 }
}
export function persuasionTargets(s,faction){
 const sources=visionSources(s,faction);
 return s.campaign.idle.filter(o=>o.faction!==faction&&o.faction!=='neutral'&&cityVisible(s,o.location,faction,sources)&&!o.destination&&!o.retreating&&!o.unit.mission&&!o.unit.scouting&&!o.unit.troops&&!o.unit.wounded);
}
// Subversion may also visit prepared city officers. It never targets a field
// army, a traveller, a captive, or a person known only from an old report.
export function disaffectionTargets(s,faction){
 const sources=visionSources(s,faction);
 return [...cityUnitRows(s),...s.campaign.idle].filter(o=>o.faction!==faction&&o.faction!=='neutral'&&s.cities.some(c=>c.id===o.location&&c.owner===o.faction)&&cityVisible(s,o.location,faction,sources)&&!o.destination&&!o.retreating&&!o.unit.mission&&!o.unit.scouting&&!isLord(s,o.unit.id,o.faction));
}
export function disaffectionCandidates(s,c){
 const contactWorld={...s,armies:observedArmies(s,c.owner)};
 return disaffectionTargets(s,c.owner).filter(o=>!diplomaticProtection(s,c.owner,o.faction)&&(s.campaign.domestic.loyalty[o.unit.id]??85)>=70&&nearby(s,c.id,o.location)&&localContact(contactWorld,c.id,o.location)&&!s.campaign.domestic.assignments.some(a=>s.cities.find(c=>c.id===a.cityId)?.owner===c.owner&&(a.action||a.proposal?.pick)?.targetId===o.unit.id&&['hire','persuade','disaffect'].includes((a.action||a.proposal?.pick)?.key)))
  .map(o=>{
   const id=o.unit.id,loyalty=s.campaign.domestic.loyalty[id]??85,limit=transferLoyaltyLimit(s,id,o.faction);
   const approachable=!o.cityUnit&&!o.unit.troops&&!o.unit.wounded&&!s.cities.some(t=>t.governor===id);
   const opening=approachable&&loyalty-loyaltyAction(s,id,o.faction,'disaffect',DOMESTIC_ACTION_DESIGNS.disaffect.value).amount<limit;
   const link=approachable&&relation(s,id,factionLord(s,c.owner))>=70;
   return {...o,score:36+clamp((talentQuality(o.unit)-70)/2,0,15)+(opening?20:0)+(link?12:0)};
  }).sort((a,b)=>b.score-a.score||a.unit.id.localeCompare(b.unit.id));
}
export function disaffectionAvailable(s,c,x,actor){
 const target=servingPeople(s).get(x.targetId),m=actor?.mission;
 return !!target&&!diplomaticProtection(s,c.owner,target.faction)&&target.faction===x.targetFaction&&target.faction!==c.owner&&!target.army&&!target.destination&&!target.retreating&&!target.unit.mission&&!target.unit.scouting&&!isLord(s,target.unit.id,target.faction)&&target.location===(m?.targetCity||c.id)&&(!m||m.phase==='work'&&m.location===target.location)&&s.cities.some(t=>t.id===target.location&&t.owner===target.faction)&&!cityBesieged(s,target.location)&&(s.campaign.domestic.loyalty[x.targetId]??85)>=70;
}
// The roster and the nearby list may use only confirmed locations and
// observable travel obstacles. Never inspect the pool to predict a discovery.
export function knownTalentWorld(s,faction){
 const cache=readQueryCache(s,'known-talent-world');
 if(cache?.has(faction))return cache.get(faction);
 const view=intelligenceWorld(s,faction),{campaign}=view;
 const people=Object.entries(campaign.talent.knowledge[faction]||{}).filter(([,k])=>k.locationConfirmed)
  .map(([id,k])=>({id,status:'FREE',cityId:k.lastKnownCityId}));
 const result={...view,campaign:{...campaign,domestic:{...campaign.domestic,people}}};
 cache?.set(faction,result);
 return result;
}
export function talentContext(s,observer=null){
 const all=servingPeople(s),targets=observer?persuasionTargets(s,observer):null,visible=targets?new Set(targets.map(o=>o.unit.id)):null;
 const serving=observer?new Map([...all].filter(([id,o])=>o.faction===observer||visible.has(id))):all,rosters={};for(const o of serving.values())if(!observer||o.faction===observer)(rosters[o.faction]??=[]).push(o.unit);
 const factions={};for(const f of observer?[observer]:new Set([...Object.keys(rosters),...Object.keys(s.campaign.talent.demands)])){
  const units=rosters[f]||[],q=units.map(talentQuality).sort((a,b)=>a-b),n=q.length;
  factions[f]={N:n,D:s.campaign.talent.demands[f]?.demand??1,median:n?(q[Math.floor((n-1)/2)]+q[Math.floor(n/2)])/2:0,lord:factionLord(s,f),units};
 }return {serving,factions,...(observer?{observer,visibleTargets:new Map(targets.map(o=>[o.unit.id,o])),contactWorld:{...s,armies:observedArmies(s,observer)}}:{})};
}
// Rapport only matters after a real introduction. No bonus to a rival's
// serving officer or to an old, unconfirmed location.
export function recommendationFit(s,id,officerId){
 const score=relation(s,id,officerId);
 if(score<30)return 0;
 return clamp(Math.round(4+affinityFit(id,officerId)*.22+(score-50)*.25),0,30);
}
export function talentSponsor(s,id,faction,serving=servingPeople(s)){
 const k=s.campaign.talent.knowledge[faction]?.[id],sponsor=k?.sponsorId;
 if(!k?.locationConfirmed||!sponsor||serving.has(id)||serving.get(sponsor)?.faction!==faction)return null;
 const expert=strategicTraits(serving.get(sponsor).unit,'seekPeers')[0];
 const bonus=expert&&relation(s,id,sponsor)>=30?expert.strategic.bonus:recommendationFit(s,id,sponsor);
 return {id:sponsor,bonus};
}
export function introductionProgress(s,id,faction,actorId){
 const sponsor=talentSponsor(s,id,faction);
 if(!sponsor?.bonus)return 0;
 const fit=actorId===sponsor.id?sponsor.bonus:recommendationFit(s,id,actorId);
 if(!fit)return 0;
 return Math.round(fit*.5)+(actorId===sponsor.id?4:relation(s,sponsor.id,actorId)>=70?6:0);
}
// Only the first appointment in a built-in historical campaign has a preference.
// A governor losing the city, a resignation or a defeat never rewrites past service.
export function firstService(s,id){
 const scenario=s.campaign.scenarioId,target=HISTORICAL_SERVICE[scenario]?.[id];
 const patrons=scenario==='yellow-184'&&HAN_FIRST_PATRONS[id];
 if(!target&&!patrons)return null;
 const r=s.campaign.talent.records[id];
 if(!r||r.meritFaction||r.voluntaryFaction||r.defeatHistory.length)return null;
 // A planning view has only its own and reported cities, never the private
 // founding log. A listed officer must actually rule a surviving house.
 if(patrons)for(const patron of patrons){
  const seat=s.cities.find(c=>c.owner!=='neutral'&&isMainCity(c)&&factionLord(s,c.owner)===patron);
  if(seat)return seat.owner;
 }
 return target&&factionHasMainCity(s,target)?target:null;
}
export function willingToTalk(r,w){
 return r.phase==='SEEK'||w.W>=85&&Math.max(w.friend,w.R)>=80;
}
// A receiving city can have a real vacancy even in a very large faction.
// Count local substitutes, not the ruler's entire roster. A governor and
// troops in the field cannot simultaneously take over another desk.
const roles={leadership:'军务',force:'武备',politics:'农商',intellect:'研究',charm:'人才'};
export function localTalentFit(s,id,faction,cityId,context=talentContext(s),departing=null){
 const city=s.cities.find(c=>c.id===cityId&&c.owner===faction);
 if(!isMainCity(city))return null;
 const candidate=context.serving.get(id)?.unit||OFFICER_BY_ID[id];
 const staff=[...context.serving.values()].filter(o=>o.faction===faction&&o.location===cityId&&o.unit.id!==id&&
  !departing?.has(o.unit.id)&&o.unit.id!==city.governor&&!o.destination&&!o.army&&!o.unit.mission&&!o.unit.scouting&&!o.retreating);
 let best=null;
 for(const [stat,role] of Object.entries(roles)){
  const skill=candidate[stat]||0;
  if(skill<70)continue;
  const local=Math.max(0,...staff.map(o=>o.unit[stat]||0));
  if(local>=70||skill-local<10)continue;
  const value=skill-Math.max(40,local);
  if(!best||value>best.value)best={role,stat,skill,local,value,cityId};
 }
 return best;
}
export function earnEndorsement(s,c,receipt){
 for(const {officerId} of receipt?.supervisors||[]){
  const r=s.campaign.talent.records[officerId],pay=s.campaign.stipends[officerId];
  if(!r||officerId!==c.governor||pay?.faction!==c.owner||pay.arrears||pay.broken)continue;
  r.endorsement={day:s.campaign.day,cityId:c.id,faction:c.owner};
 }
}
export function veteranEndorsement(s,id,faction,context){
 const t=s.campaign.talent;
 if(context.serving.has(id)||!t.knowledge[faction]?.[id]?.locationConfirmed)return null;
 const defeats=t.records[id]?.defeatHistory||[];
 for(const u of context.factions[faction]?.units||[]){
  const r=t.records[u.id],v=r?.endorsement,pay=s.campaign.stipends[u.id];
  if(!v||v.faction!==faction||s.campaign.day-v.day>90||pay?.faction!==faction||pay.since>v.day||pay.arrears||pay.broken||
     !s.cities.some(c=>c.id===v.cityId&&c.owner===faction&&c.governor===u.id))continue;
  const old=defeats.some(a=>r.defeatHistory.some(b=>a.eventId===b.eventId&&a.oldFactionId===b.oldFactionId));
  if((old&&relation(s,id,u.id)>=40)||relation(s,id,u.id)>=70)return {id:u.id,cityId:v.cityId,bonus:12};
 }
 return null;
}
// A refugee can be introduced by a member of the same displaced household
// who actually joined this court. No enquiry into another employer's roster.
function refugeLink(s,id,faction,context){
 const t=s.campaign.talent,r=t.records[id],loss=r?.defeatHistory.at(-1),now=s.campaign.day;
 if(!loss||context.observer||context.serving.has(id)||r.meritFaction!==loss.oldFactionId||
    now<r.hardWaitUntilDay||now<(r.rejoinBlocks[faction]||0)||
    now>(loss.defeatedTurn+1)*10+REVOLT_RULES.refugeDays)return null;
 const lord=factionLord(s,faction),former=loss.formerLordId;
 if(context.serving.get(lord)?.faction!==faction||!factionHasMainCity(s,faction)||relation(s,id,lord)<30)return null;
 const traits=strategyTraits(OFFICER_BY_ID[id]);
 if(HISTORICAL_SERVICE[s.campaign.scenarioId]&&REFUGE_PATRONS[former]?.[id]===lord)
  return {reason:'旧部来投',bonus:30};
 if(id===former&&relation(s,id,lord)>=60)return {reason:'故主来投',bonus:14};
 let friend=null;
 for(const u of context.factions[faction]?.units||[]){
  const pay=s.campaign.stipends[u.id],record=t.records[u.id];
  if(!pay||pay.faction!==faction||pay.arrears||pay.broken||record?.voluntaryFaction!==faction||
     !record.defeatHistory.some(h=>h.eventId===loss.eventId&&h.oldFactionId===loss.oldFactionId))continue;
  const tie=relation(s,id,u.id);
  if(tie<70)continue;
  const bonus=Math.round((u.id===former?16:8)+traits.attachment*.12);
  if(!friend||bonus>friend.bonus)friend={reason:u.name+'保举故旧',bonus};
 }
 return friend;
}
export function willingness(s,id,faction,context=talentContext(s),cityId=null){
 const f=context.factions[faction]||{N:0,D:1,median:0,lord:factionLord(s,faction),units:[]},q=talentQuality(context.serving.get(id)?.unit||OFFICER_BY_ID[id]);
 const O=f.N<f.D?15:f.N>=Math.ceil(1.25*f.D)?-30:q>=f.median+10?5:-15;
 const A=affinityFit(id,f.lord),R=relation(s,id,f.lord),friends=f.units.filter(u=>u.id!==f.lord&&u.id!==id),friend=friends.length?Math.max(...friends.map(u=>relation(s,id,u.id))):50,F=clamp(.3*(friend-60),0,12);
 let H=0;
 for(const h of context.observer?[]:s.campaign.talent.records[id]?.defeatHistory||[]){if(h.defeatingFactionId!==faction)continue;const joined=s.campaign.talent.records[h.formerLordId]?.voluntaryFaction;
  if(joined===faction&&context.serving.get(h.formerLordId)?.faction===faction)continue;
  H=Math.max(H,Math.round(.2*righteousness(id)+.2*Math.max(relation(s,id,h.formerLordId)-50,0)));
 }
 const sponsor=talentSponsor(s,id,faction,context.serving);
 const preferred=!context.serving.has(id)&&firstService(s,id)===faction;
 const traits=strategyTraits(OFFICER_BY_ID[id]);
 const scenario=s.campaign.scenarioId;
 const displaced=!context.observer&&!context.serving.has(id)&&s.campaign.talent.records[id]?.defeatHistory.length&&
  HISTORICAL_SERVICE[scenario]&&nationalScenario(scenario).year<220;
 // A displaced retainer values a ruler who keeps faith. An expansionist
 // patron is a harder sell for someone still attached to the old house.
 const patron=strategyTraits(OFFICER_BY_ID[f.lord]);
 const affinity=scenario==='yellow-184'||displaced?Math.round((traits.attachment-50)*(patron.attachment-50)/250-
  Math.max(0,traits.attachment-50)*Math.max(0,patron.initiative-50)/500)||0:0;
 const divided=displaced&&affinity<=-5&&R<60;
 const ties=personalTies(traits,R);
 const interest=preferred&&R>=30?25-Math.min(0,O):0;
 const fit=cityId&&localTalentFit(s,id,faction,cityId,context);
 // A real opening can offset the overcrowding penalty, never stack it
 // with the same exemption for a historical first employer.
 const refuge=refugeLink(s,id,faction,context);
 const opportunity=fit&&!interest&&!refuge?Math.max(0,10-O):0;
 const veteran=veteranEndorsement(s,id,faction,context);
 const support=refuge?refuge.bonus-Math.min(0,O):0;
 return {W:clamp(50+.4*(A-50)+.4*(R-50)+F+O-H+affinity+ties+interest+opportunity+support+(sponsor?.bonus||0)+(veteran?.bonus||0),0,divided?59:100),A,R,F,O,H,friend,affinity,ties,...(refuge?{refuge}:{}),...(fit?{fit,opportunity}:{}),...(veteran?{veteran}:{}),N:f.N,D:f.D,Q:q,...(interest?{interest}:{}),...(sponsor?{sponsor}:{})};
}
export const projectNeed=(id,mode='hire')=>Math.round(80+2*Math.max(talentQuality(OFFICER_BY_ID[id])-70,0))+(mode==='persuade'?40:0);
export const progressFor=factor=>factor>1?20:factor===1?12:factor>0?6:0;
export function contactProgress(actor,factor,multiplier=1){
 const audience=strategicTraits(actor,'secondAudience')[0];
 const base=Math.floor(progressFor(factor)*multiplier);
 if(!audience||factor<=0)return {base,extra:0};
 return {base,extra:factor>=1?base*(audience.strategic.count-1):Math.max(0,progressFor(1)-base)};
}
// A willing first-time applicant needs fewer successful meetings. Ordinary
// searches, persuasion and failure cooldowns have their own unchanged rules.
export function serviceProgress(s,id,faction,factor){
 if(factor<=0)return 0;
 if(s.campaign.talent.records[id]?.defeatHistory.length){
  const k=s.campaign.talent.knowledge[faction]?.[id];
  if(!k?.locationConfirmed||!s.cities.some(c=>c.id===k.lastKnownCityId&&c.owner===faction&&isMainCity(c))||
     !refugeLink(s,id,faction,talentContext(s)))return 0;
  const share=factor>1?2/3:factor===1?1/2:1/5;
  return Math.max(0,Math.ceil(projectNeed(id)*share)-progressFor(factor));
 }
 if(firstService(s,id)!==faction||relation(s,id,factionLord(s,faction))<30)return 0;
 const share=factor>1 ? 1 : factor===1 ? .5 : .25;
 return Math.ceil(projectNeed(id)*share)-progressFor(factor);
}
export function reassuranceCap(){return LOYALTY.maximum;}
export const steadfastOfficer=(s,id,faction)=>strategyTraits(OFFICER_BY_ID[id]).attachment>=LOYALTY.steadfastAttachment||
 relation(s,id,factionLord(s,faction))>=LOYALTY.steadfastRelation;
export const loyaltyWarningThreshold=(s,id,faction)=>steadfastOfficer(s,id,faction)?LOYALTY.steadfastThreshold:LOYALTY.warningThreshold;
export function loyaltyResignationChance(s,id,faction){
 const loyalty=s.campaign.domestic.loyalty[id]??85,threshold=loyaltyWarningThreshold(s,id,faction);
 return loyalty>=threshold?0:Math.max(LOYALTY.minimumDailyResignationChance,LOYALTY.maximumDailyResignationChance*((threshold-loyalty)/threshold)**LOYALTY.severityExponent);
}
export const TALENT_REASONS=Object.freeze({ready:'愿意洽谈',unknown:'尚无有效位置情报',range:'不在可通行接洽范围',waiting:'暂不求仕',hardWait:'战后／辞官整理期',rejoin:'暂不接受原势力邀请',cooldown:'接洽冷却',unwilling:'暂不愿接受招揽',loyal:'忠诚稳定，不接受劝说',difference:'改仕意愿不足',invalid:'人物身份或归属已改变',lord:'在位君主不可劝说',full:'等待签约',limit:'并行接洽名额已占用',protected:'新近入仕，暂不改仕',rank:'官阶未达要求',budget:'本城暂无余力承担俸禄',exhausted:'劝说未成，九十天后再议'});
// A higher offer cannot buy willingness. Friends of the prospective lord and
// people already considering resignation will accept a lateral appointment.
export function expectedGrade(s,id,faction,mode='hire'){
 const base=initialGrade(OFFICER_BY_ID[id]);
 if(mode!=='persuade')return base;
 const lateral=relation(s,id,factionLord(s,faction))>=70||(s.campaign.domestic.loyalty[id]??85)<50;
 const current=s.campaign.visibleTerms?.[id]?.grade??officerGrade(s,id);
 return Math.min(5,Math.max(base,current+(lateral?0:1)));
}
export function transferLoyaltyLimit(s,id,oldFaction){
 return strategyTraits(OFFICER_BY_ID[id]).attachment>=75||relation(s,id,factionLord(s,oldFaction))>=80?50:70;
}
export const persuasionStep=id=>Math.ceil(projectNeed(id,'persuade')/2);
function protectedHire(s,id,faction){
 const row=s.campaign.stipends?.[id];
 const since=s.campaign.visibleTerms?.[id]?.since??(row?.faction===faction?row.since:0);
 return since>0&&s.campaign.day-since<90;
}
function closeFriends(s,id,units){
 return units.filter(u=>u.id!==id&&relation(s,id,u.id)>=70);
}
// Introductions need a real friend at the sending post. The visitor may carry
// their own introduction while physically away on this particular mission.
function introduction(s,id,cityId,friends,context,project){
 for(const u of friends){
  const o=context.serving.get(u.id);
  if(!o||(u.mission?.homeCity??o.location)!==cityId||o.destination||o.retreating||u.scouting||o.army)continue;
  if(u.mission&&(project?.executorId!==u.id||u.mission.actionId!==project.visitId||u.mission.cancelled))continue;
  return u.id;
 }
 return null;
}
// Only the paid audience and actual signature may compare hidden loyalties,
// rosters and opportunities. Planning tests the inviting side alone.
function transferPath(s,id,faction,cityId,context,owned,w,p){
 const loyalty=s.campaign.domestic.loyalty[id]??85;
 if(loyalty>=transferLoyaltyLimit(s,id,owned.faction))return {reason:'loyal'};
 if(protectedHire(s,id,owned.faction))return {reason:'protected'};
 const next=closeFriends(s,id,context.factions[faction].units).filter(u=>!protectedHire(s,u.id,faction));
 const patron=w.R>=70&&w.W>=60;
 const sponsor=w.W>=50&&introduction(s,id,cityId,next,context,p);
 const vacancy=loyalty<60&&(w.N<w.D&&w.W>=80||w.fit&&w.W>=70);
 if(context.observer){
  if(patron||sponsor||vacancy)return {ok:true,...(sponsor?{introducerId:sponsor}:{})};
  return {reason:'unwilling'};
 }
 const former=closeFriends(s,id,context.factions[owned.faction].units);
 const request=s.campaign.stipends[id]?.career.request;
 const betterPost=request&&s.campaign.day-request.opened>=CAREER_RULES.tolerance&&
  (request.kind==='rank'?(p?.grade??expectedGrade(s,id,faction,'persuade'))>=request.target:
   request.kind==='governor'?s.cities.some(x=>x.id===cityId&&x.owner===faction&&!x.governor&&isMainCity(x)):
   request.kind==='command'?s.cities.some(x=>x.id===cityId&&x.owner===faction&&x.manpower>=CAREER_RULES.commandTroops):
   request.kind==='district'?false:!!w.fit);
 const oldW=willingness(s,id,owned.faction,context,owned.location).W-(betterPost?CAREER_RULES.unmetOpportunity:0);
 const better=w.W-oldW>=15+.2*strategyTraits(OFFICER_BY_ID[id]).attachment;
 if(patron&&better)return {ok:true,transferPath:'patron'};
 if(sponsor&&Math.min(2,next.length)>Math.min(2,former.length)&&w.W>=oldW)
  return {ok:true,transferPath:'friend',introducerId:sponsor};
 if(vacancy&&!former.length&&better)return {ok:true,transferPath:'vacancy'};
 return {reason:'difference'};
}
// An interrupted paid visit counts too. Projects are keyed by faction and
// person so switching the sending city or officer cannot reset this lock.
export function failPersuasion(s,p,reason){
 p.settledVisit=true;
 const exhausted=p.attempts>=3||p.attempts>=2&&!p.progress;
 p.state=exhausted?'CLOSED':'PAUSED';
 p.reason=exhausted?'exhausted':reason;
 p.nextAttemptDay=s.campaign.day+(exhausted?90:30)+1;
}
// A decision is an invitation based on visible people and the inviting faction's
// own roster and current sight. Old reports never disclose present loyalty.
export function persuasionEligibility(s,id,faction,cityId,context=talentContext(s,faction)){
 if(context.observer!==faction)context=talentContext(s,faction);
 const owned=context.serving.get(id),p=s.campaign.talent.projects[talentKey(id,faction)],w=willingness(s,id,faction,context,cityId),fail=reason=>({ok:false,reason,...w});
 if(s.cities.find(c=>c.id===cityId)?.owner!==faction)return fail('invalid');
 if(!owned||owned.faction===faction||!context.visibleTargets.has(id))return fail('unknown');
 if(isLord(s,id,owned.faction))return fail('lord');
 if(s.cities.some(c=>c.id===owned.location&&c.governor===id))return fail('invalid');
 if(p?.state!=='CLOSED'&&p?.targetFaction&&p.targetFaction!==owned.faction)return fail('invalid');
 if(!localContact(context.contactWorld,cityId,owned.location))return fail('range');
 if(s.campaign.day<(p?.nextAttemptDay||0))return fail('cooldown');
 if(p?.state!=='CLOSED'&&p?.mode==='persuade'&&p.attempts>=3)return fail('limit');
 const path=transferPath(s,id,faction,cityId,context,owned,w,p);
 if(!path.ok)return fail(path.reason);
 return {...path,reason:'ready',...w,tentative:true};
}
export function talentEligibility(s,id,faction,cityId,mode,context=talentContext(s),{ignoreCooldown=false}={}){
 const t=s.campaign.talent,record=t.records[id],w=willingness(s,id,faction,context,cityId),p=t.projects[talentKey(id,faction)],free=s.campaign.domestic.people.find(p=>p.id===id),owned=context.serving.get(id),now=s.campaign.day;
 const fail=reason=>({ok:false,reason,...w});
 if(!record||s.cities.find(c=>c.id===cityId)?.owner!==faction)return fail('invalid');
 const lowOffer=()=>p&&p.state!=='CLOSED'&&p.mode===mode&&p.grade<expectedGrade(s,id,faction,mode);
 if(mode==='hire'){
  if(!free||free.status!=='FREE'||free.travel)return fail('invalid');
  const k=t.knowledge[faction]?.[id];if(!k?.locationConfirmed||k.lastKnownCityId!==free.cityId)return fail('unknown');
  if(!localContact(s,cityId,free.cityId))return fail('range');
  if(now<record.hardWaitUntilDay)return fail('hardWait');if(now<(record.rejoinBlocks[faction]||0))return fail('rejoin');
  if(!willingToTalk(record,w))return fail('waiting');
  if(lowOffer())return fail('rank');
 }else {
  if(!owned||owned.faction===faction||owned.faction==='neutral'||owned.army||owned.cityUnit||owned.unit.mission||owned.unit.scouting||owned.unit.troops||owned.unit.wounded||owned.destination||owned.retreating||s.cities.some(c=>c.governor===id)||!s.cities.some(c=>c.id===owned.location&&c.owner===owned.faction))return fail('invalid');
  if(p?.state!=='CLOSED'&&p?.targetFaction&&p.targetFaction!==owned.faction)return fail('invalid');
  if(isLord(s,id,owned.faction))return fail('lord');
  if(!localContact(s,cityId,owned.location))return fail('range');
  if(p?.state!=='CLOSED'&&p?.targetCity&&owned.location!==p.targetCity)return fail('invalid');
  if(!ignoreCooldown&&now<(p?.nextAttemptDay||0))return fail('cooldown');
  const path=transferPath(s,id,faction,cityId,context,owned,w,p);
  if(!path.ok)return fail(path.reason);
  if(lowOffer())return fail('rank');
  return {...path,reason:'ready',...w};
 }
 if(w.W<60)return fail('unwilling');
 if(!ignoreCooldown&&now<(p?.nextAttemptDay||0))return fail('cooldown');
 return {ok:true,reason:'ready',...w};
}
