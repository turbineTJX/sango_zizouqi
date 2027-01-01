import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

export async function exercise({source}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {newCampaign,beginExecution}=await load('strategic-campaign');
 const {planStrategicScouting}=await load('strategic-scouting-ai');
 const {scoutAssignments,scoutRoute,scoutJourney}=await load('scouting');
 const {cityIntelligence}=await load('strategic-vision');
 const {cityPersonnel}=await load('city-personnel');
 const checks={};
 const opening=id=>newCampaign(119,id,'cao',{allAI:true});
 const own=(s,f)=>scoutAssignments(s).filter(t=>t.faction===f);
 const watches=(s,f,id)=>own(s,f).some(t=>t.targetCity===id);
 const city=(s,id)=>s.cities.find(c=>c.id===id);
 const trip=(s,t)=>scoutJourney(s,t.homeCity,scoutRoute(s,t.homeCity,t.targetCity));
 const pair=(s,f)=>own(s,f).length===2&&new Set(own(s,f).map(t=>t.targetCity)).size===2;

 // Exercise the entire first planning boundary. Calling only the second
 // scouting pass misses the case where routine exploration took both slots.
 const split=opening('warlords-194'),heroes=opening('heroes-251');
 const puyang='town-12',xinye='town-29';
 const unseen=!cityIntelligence(split,puyang,'cao').data&&!cityIntelligence(heroes,xinye,'cao').data;
 // 棘阳已是新野北面的首个敌府。晋阳现可沿水路侦察洛阳，许昌仍在袁军侦察范围外。
 const jiyang='junction:town-29:wan',capital='xuchang';
 const approach=scoutRoute(heroes,'wan',xinye);
 const unreachable=heroes.cities.filter(c=>c.owner==='yuan').every(c=>!scoutRoute(heroes,c.id,capital));
 const requested=structuredClone(heroes);
 planStrategicScouting(requested,'cao',{prospectiveTargets:[xinye]});
 for(const s of [split,heroes]){
  const error=beginExecution(s);if(error)throw Error(error);
 }
 checks.scoutsPuyangBeforeRoutineExploration=unseen&&watches(split,'cao',puyang);
 checks.scoutsXinyeApproach=isDeepStrictEqual(approach,[jiyang,xinye])&&watches(heroes,'cao',jiyang);
 checks.scoutsNearbyXinye=watches(requested,'cao',xinye)&&pair(requested,'cao');
 checks.explorationStillFunded=pair(split,'cao')&&pair(heroes,'cao');
 // Xuchang and Panyu score well on the political map. The former is
 // outside Yuan's scout districts. Liu Bei has much nearer Jing fronts.
 checks.unreachableFrontHasAlternatives=unreachable&&pair(heroes,'yuan')&&!watches(heroes,'yuan',capital);
 checks.nearbyRegionalFront=own(heroes,'force-2').some(t=>{
  const p=city(heroes,t.targetCity).province;
  return ['荆北','荆南'].includes(p)&&trip(heroes,t).days<scoutJourney(heroes,'atlas-longbian',scoutRoute(heroes,'atlas-longbian','atlas-panyu')).days;
 });
 checks.routesAndFees=[split,heroes,requested].every(s=>scoutAssignments(s).every(t=>{
  const route=scoutRoute(s,t.homeCity,t.targetCity);
  return !!route?.length&&isDeepStrictEqual(t.route,route)&&t.paidGold===trip(s,t).gold&&t.paidGold>0;
 }));

 // Isolate simultaneous requests to the assignment policy. A commitment
 // must outrank two shorter exploratory trips, even on an unexplored map.
 const s=opening('warlords-194'),f='cao';
 s.campaign.ai.plans.push({faction:f,phase:'prepare',target:'luoyang',officerIds:[],origins:[],reserves:{}});
 const hidden=structuredClone(s),poor=structuredClone(s);
 const target=city(hidden,puyang);
 target.gold=0;target.grain=0;target.manpower=0;
 for(const u of target.units)u.troops=0;
 for(const c of poor.cities)if(c.owner===f)c.gold=0;
 const dispatch=w=>planStrategicScouting(w,f,{prospectiveTargets:[puyang,'town-10']});
 const gold=w=>w.cities.filter(c=>c.owner===f).reduce((sum,c)=>sum+c.gold,0);
 const before=gold(s);
 for(const w of [s,hidden,poor])dispatch(w);
 checks.approvedPlanOutranksProspects=pair(s,f)&&watches(s,f,'luoyang');
 checks.hiddenForcesDoNotAttractScouts=!cityIntelligence(hidden,puyang,f).data&&isDeepStrictEqual(own(s,f),own(hidden,f));
 checks.paidFromAvailableGold=own(poor,f).length===0&&before-gold(s)===own(s,f).reduce((sum,t)=>sum+t.paidGold,0);
 checks.retainLocalWorker=own(s,f).every(t=>cityPersonnel(s,t.homeCity).some(o=>!o.army&&!o.unit.scouting&&!o.unit.mission));
 const assigned=structuredClone(own(s,f)),after=gold(s);
 dispatch(s);
 checks.noDuplicateDispatch=assigned.length>0&&gold(s)===after&&isDeepStrictEqual(assigned,own(s,f));
 return checks;
}
