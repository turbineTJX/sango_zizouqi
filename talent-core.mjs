import {HISTORICAL_SERVICE} from './data/design/historical-service.mjs';
import {factionHasMainCity} from './city-classification.mjs';
import {strategicTraits} from './strategic-traits.mjs';
import {cityRoads,adjacentCityPath} from './road-network.mjs';
import {playerFaction} from './player-faction.mjs';
import {cityUnitRows} from './city-units.mjs';
import {servingPeople} from './serving-people.mjs';
export {servingPeople,withServingPeopleQueries} from './serving-people.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {battleWounded} from './combat-rules.mjs';
import {relationshipScore} from './relationships.mjs';
import {compatibilityInfo} from './domestic-cooperation.mjs';
import {diplomaticFeeReserve,diplomaticAssetReserve} from './diplomacy-relations.mjs';
import {cityPayroll} from './officer-salaries.mjs';
import {cityVisible,intelligenceWorld,observedArmies,visionSources} from './strategic-vision.mjs';
import {TALENT_LOYALTY_RULES as LOYALTY} from './data/design/talent-loyalty.mjs';
import {cachedRead,readQueryCache} from './read-query-scope.mjs';

export const TALENT_RULES=Object.freeze({version:3,standardSoldiers:6000,adultAge:16,seekDays:180,graceDays:90,localApplicantCost:30});
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const talentTurn=s=>Math.floor((s.campaign.day-1)/10);
export const talentKey=(id,faction)=>`${id}:${faction}`;
export const talentQuality=u=>Math.max(...['leadership','force','intellect','politics','charm'].map(k=>u[k]??0));
export const righteousness=id=>{const raw=OFFICER_BY_ID[id]?.righteousness;return raw>=1&&raw<=5?(raw-1)*25:50;};
export const relation=(s,a,b)=>!a||!b?50:a===b?100:relationshipScore(a,b,s.relationshipScores,s.relationshipTypes);
export function affinityFit(a,b){const {distance}=compatibilityInfo(OFFICER_BY_ID[a],OFFICER_BY_ID[b]);return distance===null?50:100-distance*100/75;}
const lordIds=new Map();
export function factionLord(s,faction){
 if(FACTIONS[faction]?.leaderId)return FACTIONS[faction].leaderId;
 if(lordIds.has(faction))return lordIds.get(faction);
 const source=FACTIONS[faction]?.leaderSourceId;
 const id=Object.values(OFFICER_BY_ID).find(u=>u.sourceKind==='common'&&u.sourceId===source)?.id||({cao:'cao',yuan:'shao'}[faction])||null;lordIds.set(faction,id);return id;
}
export const isLord=(s,id,faction)=>factionLord(s,faction)===id;
export {factionGold} from './city-resources.mjs';
export {addCityGold} from './city-resources.mjs';
export const cityReserve=(s,c)=>{const p=cityPayroll(s,c);return c.budget.goldReserve+p.gold+p.arrears+diplomaticFeeReserve(s,c.owner,c.id)+diplomaticAssetReserve(s,c.owner,'gold',c.id)+(s.campaign.domestic?.orders||[]).filter(q=>q.kind==='transfer'&&q.cityId===c.id).reduce((n,q)=>n+(q.cargo?.gold||0),0);};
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
  const cities=s.cities.filter(c=>c.owner===f&&(!c.kind||c.kind==='city')).length,seen=new Set();let soldiers=0;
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
 return s.campaign.idle.filter(o=>o.faction!==faction&&o.faction!=='neutral'&&cityVisible(s,o.location,faction,sources)&&!o.destination&&!o.retreating&&!o.unit.mission&&!o.unit.scouting);
}
// Subversion may also visit prepared city officers. It never targets a field
// army, a traveller, a captive, or a person known only from an old report.
export function disaffectionTargets(s,faction){
 const sources=visionSources(s,faction);
 return [...cityUnitRows(s),...s.campaign.idle].filter(o=>o.faction!==faction&&o.faction!=='neutral'&&s.cities.some(c=>c.id===o.location&&c.owner===o.faction)&&cityVisible(s,o.location,faction,sources)&&!o.destination&&!o.retreating&&!o.unit.mission&&!o.unit.scouting&&!isLord(s,o.unit.id,o.faction));
}
export function disaffectionCandidates(s,c){
 const contactWorld={...s,armies:observedArmies(s,c.owner)};
 return disaffectionTargets(s,c.owner).filter(o=>(s.campaign.domestic.loyalty[o.unit.id]??85)>=70&&nearby(s,c.id,o.location)&&localContact(contactWorld,c.id,o.location)&&!s.campaign.domestic.assignments.some(a=>s.cities.find(c=>c.id===a.cityId)?.owner===c.owner&&(a.action||a.proposal?.pick)?.targetId===o.unit.id&&['hire','persuade','disaffect'].includes((a.action||a.proposal?.pick)?.key)))
  .map(o=>({...o,score:46+clamp((talentQuality(o.unit)-70)/2,0,15)})).sort((a,b)=>b.score-a.score||a.unit.id.localeCompare(b.unit.id));
}
export function disaffectionAvailable(s,c,x,actor){
 const target=servingPeople(s).get(x.targetId),m=actor?.mission;
 return !!target&&target.faction===x.targetFaction&&target.faction!==c.owner&&!target.army&&!target.destination&&!target.retreating&&!target.unit.mission&&!target.unit.scouting&&!isLord(s,target.unit.id,target.faction)&&target.location===(m?.targetCity||c.id)&&(!m||m.phase==='work'&&m.location===target.location)&&s.cities.some(t=>t.id===target.location&&t.owner===target.faction)&&!cityBesieged(s,target.location)&&(s.campaign.domestic.loyalty[x.targetId]??85)>=70;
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
 const target=HISTORICAL_SERVICE[s.campaign.scenarioId]?.[id];
 if(!target)return null;
 const r=s.campaign.talent.records[id];
 return r&&!r.meritFaction&&!r.voluntaryFaction&&!r.defeatHistory.length&&factionHasMainCity(s,target)?target:null;
}
export function willingToTalk(r,w){
 return r.phase==='SEEK'||w.W>=85&&Math.max(w.friend,w.R)>=80;
}
export function willingness(s,id,faction,context=talentContext(s)){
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
 const interest=preferred&&R>=30?25-Math.min(0,O):0;
 return {W:clamp(50+.4*(A-50)+.4*(R-50)+F+O-H+interest+(sponsor?.bonus||0),0,100),A,R,F,O,H,friend,N:f.N,D:f.D,Q:q,...(interest?{interest}:{}),...(sponsor?{sponsor}:{})};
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
 if(factor<=0||firstService(s,id)!==faction||relation(s,id,factionLord(s,faction))<30)return 0;
 const share=factor>1 ? 1 : factor===1 ? .5 : .25;
 return Math.ceil(projectNeed(id)*share)-progressFor(factor);
}
export function reassuranceCap(){return LOYALTY.maximum;}
export const loyaltyWarningThreshold=(s,id,faction)=>righteousness(id)>=LOYALTY.steadfastRighteousness||relation(s,id,factionLord(s,faction))>=LOYALTY.steadfastRelation?LOYALTY.steadfastThreshold:LOYALTY.warningThreshold;
export function loyaltyResignationChance(s,id,faction){
 const loyalty=s.campaign.domestic.loyalty[id]??85,threshold=loyaltyWarningThreshold(s,id,faction);
 return loyalty>=threshold?0:Math.max(LOYALTY.minimumDailyResignationChance,LOYALTY.maximumDailyResignationChance*((threshold-loyalty)/threshold)**LOYALTY.severityExponent);
}
export const TALENT_REASONS=Object.freeze({ready:'愿意洽谈',unknown:'尚无有效位置情报',range:'不在可通行接洽范围',waiting:'暂不求仕',hardWait:'战后／辞官整理期',rejoin:'暂不接受原势力邀请',cooldown:'接洽冷却',unwilling:'暂不愿接受招揽',loyal:'忠诚稳定，不接受劝说',difference:'改仕意愿不足',invalid:'人物身份或归属已改变',lord:'在位君主不可劝说',full:'等待签约',limit:'并行接洽名额已占用'});
// A decision is an invitation based on visible people and the inviting faction's
// own roster and current sight. Old reports never disclose present loyalty.
export function persuasionEligibility(s,id,faction,cityId,context=talentContext(s,faction)){
 if(context.observer!==faction)context=talentContext(s,faction);
 const owned=context.serving.get(id),p=s.campaign.talent.projects[talentKey(id,faction)],w=willingness(s,id,faction,context),fail=reason=>({ok:false,reason,...w});
 if(s.cities.find(c=>c.id===cityId)?.owner!==faction)return fail('invalid');
 if(!owned||owned.faction===faction||!context.visibleTargets.has(id))return fail('unknown');
 if((s.campaign.domestic.loyalty[id]??85)>=70)return fail('loyal');
 if(isLord(s,id,owned.faction))return fail('lord');
 if(s.cities.some(c=>c.id===owned.location&&c.governor===id))return fail('invalid');
 if(p?.state!=='CLOSED'&&p?.targetFaction&&p.targetFaction!==owned.faction)return fail('invalid');
 if(!localContact(context.contactWorld,cityId,owned.location))return fail('range');
 if(s.campaign.day<(p?.nextAttemptDay||0))return fail('cooldown');
 if(w.W<60)return fail('unwilling');
 return {ok:true,reason:'ready',...w,tentative:true};
}
export function talentEligibility(s,id,faction,cityId,mode,context=talentContext(s),{ignoreCooldown=false}={}){
 const t=s.campaign.talent,record=t.records[id],w=willingness(s,id,faction,context),p=t.projects[talentKey(id,faction)],free=s.campaign.domestic.people.find(p=>p.id===id),owned=context.serving.get(id),now=s.campaign.day;
 const fail=reason=>({ok:false,reason,...w});
 if(!record||s.cities.find(c=>c.id===cityId)?.owner!==faction)return fail('invalid');
 if(mode==='hire'){
  if(!free||free.status!=='FREE'||free.travel)return fail('invalid');
  const k=t.knowledge[faction]?.[id];if(!k?.locationConfirmed||k.lastKnownCityId!==free.cityId)return fail('unknown');
  if(!localContact(s,cityId,free.cityId))return fail('range');
  if(now<record.hardWaitUntilDay)return fail('hardWait');if(now<(record.rejoinBlocks[faction]||0))return fail('rejoin');
  if(!willingToTalk(record,w))return fail('waiting');
 }else {
  if(!owned||owned.faction===faction||owned.faction==='neutral'||owned.army||owned.unit.mission||owned.destination||s.cities.some(c=>c.governor===id))return fail('invalid');
  if(p?.state!=='CLOSED'&&p?.targetFaction&&p.targetFaction!==owned.faction)return fail('invalid');
  if(isLord(s,id,owned.faction))return fail('lord');
  if(!localContact(s,cityId,owned.location))return fail('range');
  if((s.campaign.domestic.loyalty[id]??85)>=70)return fail('loyal');
  if(w.W-willingness(s,id,owned.faction,context).W<15+.2*righteousness(id))return fail('difference');
 }
 if(w.W<60)return fail('unwilling');
 if(!ignoreCooldown&&now<(p?.nextAttemptDay||0))return fail('cooldown');
 return {ok:true,reason:'ready',...w};
}
