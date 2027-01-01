import {routeDetailLink} from './ui-detail-table.mjs';
import {turnPlanDirectionMarkup} from './turn-plan-view.mjs';
import {departureGuardTroops,supplyDuration,hungerNotice} from './information-display.mjs';
import {officerItem} from './decision-items.mjs';
import {domesticStaffing,domesticAssignmentError} from './domestic-staffing.mjs';
import {mapTargetField,targetMapMarkup} from './map-target-picker.mjs';
import {canEquip,emptyEquipment,equipmentCost} from './troop-equipment.mjs';
import {cityForce} from './city-units.mjs';
import {localTalentFit,talentContext} from './talent-core.mjs';
import {intelligenceWorld,cityIntelligence,receivedDispatch} from './strategic-vision.mjs';
import {cityMilitary,reportedCityMilitary} from './city-military.mjs';
import {diplomaticClauses,activeDiplomaticClause,clausePreventsWar} from './diplomacy-relations.mjs';
import {FACTIONS,campaignDate} from './national-scenarios.mjs';
import {hasStrategicTrait} from './strategic-traits.mjs';
import {mapNode,mapNodes,isJunction,cityRoads,adjacentCityPath} from './road-network.mjs';
import {trainingCost} from './troop-training.mjs';
import {allocateUnitTroops,troopAllocationLimit} from './troop-allocation.mjs';
import {armyDetailsMarkup} from './army-details.mjs';
import {playerFaction} from './player-faction.mjs';
import {knownBanditCamps} from './bandit-state.mjs';
import {unitManagementMarkup,unitCommanderField,unitFormationMarkup,unitReviewMarkup,commanderSetupMarkup} from './army-setup-view.mjs';
import {icon} from './ui-icons.mjs';
import {commandRoles,combatComparison,expeditionSelectionMarkup} from './combat-comparison.mjs';
import {rankOfficerCandidates} from './officer-recommendation.mjs';
import {missionUnits} from './officer-missions.mjs';
import {personnelRouteDays,isTransport} from './personnel-movement.mjs';
import {campaignOfficers,campaignRosterMarkup,pickerReason,pickerTitle,officerLineup} from './strategic-roster.mjs';
import {siegeDefenseCandidates} from './siege-defense.mjs';
import {DIRECTIONS,canTrain,reservedMen} from './domestic.mjs';
import {TROOPS} from './engine.mjs';
import {prepareExpeditionFormation,preparePlayerReassignment} from './strategic-orders.mjs';
import {orderWarning} from './strategic-order-view.mjs';
import {disbandCityUnits,prepareDepartureUnits,prepareSiegeUnits,findCampaignRoute,dailyConsumption,transferOfficer} from './strategic-campaign.mjs';
import {marchItinerary,remainingMarchDays,roadCost,roadDistance,validMapRoute} from './strategic-movement.mjs';
import {forecastDepartureSupply} from './strategic-route-supply.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {troopAptitude} from './tactic-learning.mjs';
import {routeThrough,editRouteWaypoint} from './map-route-editor.mjs';
import {decisionFacts,decisionDetails} from './decision-summary-view.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const town=mapNode;
const commandDestinationName=(s,p)=>knownBanditCamps(s,playerFaction(s)).find(c=>c.id===p.banditTarget&&c.nodeId===p.destination&&c.clearedDay===null)?.name||town(s,p.destination)?.name;
const preparedCommandUnit=(s,p,id)=>town(s,p.city)?.units.find(u=>u.id===id)||(p.task==='defense'?siegeDefenseCandidates(s,p.city).find(o=>o.army?.defense&&o.unit.id===id)?.unit:null);
const button=(action,label,extra='')=>`<button class="button secondary" data-action="${action}" ${extra}>${label}</button>`;
function disbandedTroops(s,p){
 let active=0,wounded=0;
 for(const id of p.disbandIds||[]){const unit=preparedCommandUnit(s,p,id);if(unit){active+=unit.troops;wounded+=unit.wounded;}}
 return {active,wounded};
}
export const commandSteps=p=>p.task==='expedition'?['formation','unit-review','unit-select','commanders','target','review']:p.task==='march'?['target','review']:p.task==='domestic'?['direction','officers']:p.task==='governor'?['officers']:p.task==='transfer'?['officers','target','review']:['draft','defense'].includes(p.task)?['formation','unit-review','review']:['officers','review'];

export const commandTitle=p=>p.banditTarget?'编组讨伐':p.task==='expedition'?'编组出征':p.task==='march'?'调动军团':p.task==='domestic'?(DIRECTIONS[p.direction]?'委任'+DIRECTIONS[p.direction]:'内政委任'):pickerTitle(p);
export function newCommand(s,task,city,{direction,armyId}={}){
 return {task,city,direction,armyId,step:task==='expedition'&&town(s,city)?.units.some(u=>!u.mission&&u.troops>0)?'unit-select':['draft','defense','expedition'].includes(task)?'unit-review':task==='march'?(armyId?'target':'armies'):task==='domestic'&&!direction?'direction':'officers',selected:[],leader:null,advisor:null,types:{},equipment:{},troops:{},cargo:{gold:0,grain:0,manpower:0},reinforce:false,destination:null,policy:'auto'};
}
export function resetCommandTarget(p){
 Object.assign(p,{destination:p.contextDestination||null,route:null,waypoints:[],relay:null,mapUI:null});
}
export function selectCommandOfficers(p,ids){
 const selected=[...new Set(ids)];
 if(selected.length===p.selected.length&&selected.every(id=>p.selected.includes(id)))return;
 p.selected=selected;
 for(const role of ['leader','advisor'])if(!selected.includes(p[role]))p[role]=null;
 if(['expedition','transfer'].includes(p.task))resetCommandTarget(p);
 if(p.task==='transfer'){p.cargo={gold:0,grain:0,manpower:0};p.cycles=0;}
}
export function selectCommandArmy(s,p,id){
 const a=s.armies.find(a=>a.id===id&&a.faction===playerFaction(s));
 if(!a)return '请选择己方军团';
 Object.assign(p,{armyId:a.id,city:a.location,step:'target',reverse:false});resetCommandTarget(p);return null;
}
export const commandMarchOrigin=(a,p)=>(p.reverse?a?.travel?.from:a?.travel?.to)||a?.location;
export function commandMarchPreview(s,a,p){
 if(!p.reverse||!a?.travel)return a;
 const t=a.travel;
 return {...a,location:t.to,travel:{...t,from:t.to,to:t.from,progress:Math.max(0,roadDistance(s,t.from,t.to)-t.progress)}};
}
export function setCommandReverse(s,p,reverse){
 const a=s.armies.find(a=>a.id===p.armyId);
 if(p.task!=='march'||!a?.travel)return false;
 p.reverse=reverse===true;resetCommandTarget(p);return true;
}
export function changeCommandUnit(s,p,id,field,value){
 const c=town(s,p.city),unit=campaignOfficers(s).find(r=>r.unit.id===id)?.unit;
 const guard=p.task==='defense'&&siegeDefenseCandidates(s,p.city).some(o=>o.army?.defense&&o.unit.id===id);
 if(!unit||!['type','troops','siege','ship'].includes(field)||p.disbandIds?.includes(id)||!c?.units.some(u=>u.id===id)&&!p.selected.includes(id)&&p.unitOfficer!==id&&!guard)return '部队不存在';
 const current=field==='type'?p.types[id]||unit.type:field==='troops'?p.troops?.[id]??unit.troops:(p.equipment?.[id]||unit.equipment||emptyEquipment())[field]||null;
 if(current===(field==='troops'?Number(value):value||null))return null;
 if(p.task==='expedition')resetCommandTarget(p);
 p.selected=[...new Set([...p.selected,id])];
 p.formationPool=[...new Set([...(p.formationPool||[]),id])];
 if(['siege','ship'].includes(field)){p.equipment??={};p.equipment[id]??=structuredClone(unit.equipment||emptyEquipment());p.equipment[id][field]=value||null;}
 else if(field==='type')p.types[id]=value;
 else (p.troops??={})[id]=Number(value);
 return null;
}
function departureFoodMarkup(s,p,route,army,ration,outwardDays){
 const target=s.cities.find(c=>c.id===p.destination);
 const gap=ration>0&&Number.isFinite(outwardDays)?Math.ceil(outwardDays-army.supply/ration):0;
 const brief=gap>0?`<p class="decision-risk">${icon('grain')}去程携粮还差 ${gap} 天，需沿途补给</p>`:'';
 if(!target||target.owner===army.faction||!route.route.length||!Number.isFinite(outwardDays)||!ration)return brief;
 const returnPath=[...route.route.slice(0,-1).reverse(),route.from];
 const returnDays=marchItinerary(s,target.id,returnPath,army,p.policy).days,roundTrip=outwardDays+returnDays;
 if(!Number.isFinite(roundTrip)||ration*roundTrip<=army.supply)return brief;
 const estimate=forecastDepartureSupply(s,{...army,roadPolicy:p.policy},route.route,outwardDays,roundTrip);
 const quote=(days,covered)=>{
  const food=days*ration,need=food.toLocaleString('zh-CN')+' 粮';
  if(food<=army.supply)return need+' · 携粮足够';
  if(covered===null)return need+' · 需沿途补给';
  return need+(covered?' · 预计可供':' · 预计不足');
 };
 return brief+decisionFacts([['去程粮需',quote(outwardDays,estimate.outward)],[`原路往返 ${roundTrip} 天`,quote(roundTrip,estimate.roundTrip)]])+'<p class="muted">仅计行军。粮源按己方现存粮草与已知粮道估算，后续产粮和缴获另计。</p>';
}
function approachReport(s,id,faction){
 const i=cityIntelligence(s,id,faction),note=receivedDispatch(s,id,faction);
 if(note)return {owner:note.owner,troops:note.troops,source:FACTIONS[note.from].name+'转报 · '+campaignDate(s,{day:note.day})};
 if(!i.data||i.data.observedOwner)return {owner:i.owner,troops:null,source:'兵力未明'};
 const troops=i.visible?cityMilitary(s,i.data).troops:reportedCityMilitary(i.data).troops;
 return {owner:i.owner,troops,source:i.visible?'当前可见':campaignDate(s,{day:i.day})+'旧报'};
}
// Illustrate travel with ordinary forces on the same roads. A dated garrison
// cannot reveal the enemy's composition, orders, or actual departure time.
function reliefJourney(view,from,to){
 const path=adjacentCityPath(view,from,to);
 if(!path)return null;
 const estimate=type=>marchItinerary(view,from,path,{leader:'estimate',morale:80,hunger:0,
  units:[{id:'estimate',leadership:80,troops:1,type,equipment:{ship:'ship'}}]}).days;
 const fast=estimate('cavalry'),slow=estimate('halberd');
 return Number.isFinite(slow)?(fast===slow?String(fast):fast+'–'+slow)+'天':null;
}
export function approachBriefing(s,destination,days,route=[]){
 const f=playerFaction(s),view=intelligenceWorld(s,f),city=view.cities.find(c=>c.id===destination);
 if(!city||!Number.isFinite(days))return '';
 const target=approachReport(s,city.id,f);
 if(target.owner===f||target.owner==='neutral')return '';
 const rows=[],troopText=r=>r.troops===null?r.source:r.troops.toLocaleString('zh-CN')+'人 · '+r.source;
 rows.push([city.name+'驻兵',troopText(target)]);
 const relevant=new Set([target.owner]);
 for(const id of route)if(view.cities.some(c=>c.id===id))relevant.add(approachReport(s,id,f).owner);
 for(const a of view.armies)if(!a.disbanded&&a.travel?.to===destination)relevant.add(a.faction);
 const protection=new Map();
 for(const {p,c} of diplomaticClauses(s)){
  const other=p.factions.find(x=>x!==f);
  if(!relevant.has(other)||!p.factions.includes(f)||!activeDiplomaticClause(s,p,c)||!clausePreventsWar(c,other,f)||c.untilDay===null)continue;
  protection.set(other,Math.max(protection.get(other)||0,c.untilDay-s.campaign.day+1));
 }
 for(const [other,left] of [...protection].sort((a,b)=>a[1]-b[1])){
  const covers=left>=days?'覆盖去程':'比去程短'+(days-left)+'天';
  rows.push([FACTIONS[other].name+'停战','余'+left+'天 · '+covers+(other===target.owner?' · 注意进攻限制':'')]);
 }
 const neighbors=cityRoads(view).filter(([a,b])=>a===destination||b===destination).map(([a,b])=>a===destination?b:a);
 const marching=view.armies.filter(a=>a.faction===target.owner&&!a.disbanded&&a.travel?.to===destination);
 for(const a of marching)rows.push(['可见行军',town(view,a.travel.from).name+'往'+city.name+' · '+a.units.reduce((n,u)=>n+u.troops,0).toLocaleString('zh-CN')+'人']);
 const nearby=neighbors.map(id=>({id,...approachReport(s,id,f)})).filter(r=>r.owner===target.owner);
 const known=nearby.filter(r=>r.troops>0).sort((a,b)=>b.troops-a.troops||a.id.localeCompare(b.id)).slice(0,3);
 for(const r of known){
  const trip=reliefJourney(view,r.id,destination);
  rows.push([town(view,r.id).name+'方向',troopText(r)+(trip?' · 路程约'+trip:'')]);
 }
 const unknown=nearby.filter(r=>r.troops===null).length;
 if(unknown)rows.push(['邻城未探',unknown+'处 · '+nearby.filter(r=>r.troops===null).slice(0,3).map(r=>town(view,r.id).name).join('、')]);
 return '<section class="approach-briefing"><h4>战前军情</h4>'+decisionFacts(rows)+
  '<small>邻城驻兵未必出援。'+(known.length?'路程按常行骑兵和戟兵、有船估算。':'')+'视野外仍可能有援军。</small></section>';
}
export function departureCoverage(s,p){
 if(p.task!=='expedition'||!p.selected?.length||town(s,p.city)?.citySize==='small')return '';
 const faction=playerFaction(s),context=talentContext(s),selected=new Set(p.selected),losses=new Map();
 for(const id of selected){
  const o=context.serving.get(id);
  if(o?.faction!==faction||o.location!==p.city)continue;
  const fit=localTalentFit(s,id,faction,p.city,context,selected);
  if(!fit||losses.get(fit.role)?.skill>=fit.skill)continue;
  losses.set(fit.role,{...fit,name:o.unit.name});
 }
 if(!losses.size)return '';
 return decisionFacts([...losses].map(([role,v])=>[role+'留守',v.name+'出征后，'+(v.local?'本城可接手者最高'+v.local:'本城暂无替手')]));
}
function routeItineraryMarkup(s,p,route,speed,departureRation=null){
 s=intelligenceWorld(s);
 const continuing=p.task==='march'&&speed?.travel;
 const notice=continuing?(p.reverse?`<p class="decision-risk" role="note">原路折返${esc(town(s,continuing.from)?.name)} · 途中可能接敌</p>`:`<p class="decision-risk" role="note">先到${esc(town(s,continuing.to)?.name||'路段终点')}再改线 · 途中可能接敌</p>`):'';
 if(!route)return notice;
 if(continuing)speed=commandMarchPreview(s,speed,p);
 const trip=marchItinerary(s,route.from,route.route,speed,p.policy),days=trip.days+(typeof speed==='number'?0:remainingMarchDays(s,speed));
 const briefing=['expedition','march'].includes(p.task)&&!p.banditTarget?approachBriefing(s,p.destination,days,[route.from,...route.route]):'';
 const food=departureRation===null?'':departureFoodMarkup(s,p,route,speed,departureRation,days);
 const raid=p.banditTarget?'<p>只攻贼寨，胜后携获返城。府的归属不变。</p>':'';
 return `${raid}<p class="route-itinerary">${p.banditTarget&&!route.route.length?'本地出击 · 执行时接战':Number.isFinite(days)?`预计 ${days} 天抵达`:'当前路线无法抵达'}</p>${notice}${food}${briefing}${departureCoverage(s,p)}`;
}
export function commandRoute(s,p){
 if(!p.destination)return null;
 s=intelligenceWorld(s);
 const a=s.armies.find(a=>a.id===p.armyId),from=p.task==='march'?commandMarchOrigin(a,p):p.city;
 if(!from)return null;
 if(p.task==='transfer'&&p.relay){if(p.relay===from||p.relay===p.destination||town(s,p.relay)?.owner!==playerFaction(s))return null;const first=findCampaignRoute(s,from,p.relay,playerFaction(s)),last=findCampaignRoute(s,p.relay,p.destination,playerFaction(s));if(!first||!last)return null;let at=from,cost=0;const route=[...first,...last];for(const id of route){cost+=roadCost(s,at,id);at=id;}return {from,route,cost};}
 const officer=p.task==='transfer'?campaignOfficers(s).find(o=>o.unit.id===p.selected?.[0]):null,transport=officer&&isTransport({unit:officer.unit,destination:p.destination,cargo:p.cargo});
 const route=p.route?(validMapRoute(s,from,p.destination,p.route,transport||p.banditTarget?playerFaction(s):null,transport?'trade':'military')?p.route:null):findCampaignRoute(s,from,p.destination,transport||p.banditTarget?playerFaction(s):null,p.policy);
 if(!route)return null;
 let at=from,cost=0;for(const id of route){cost+=roadCost(s,at,id,p.policy);at=id;}
 return {route,cost,from};
}
export function expeditionFormation(s,p){
 const {types,reinforce,troops,disbandIds,equipment}=p;
 // Only confirmed entries belong to the pool. A cancelled editor can leave
 // default values in the input maps, and inspecting a guard is not an edit.
 const garrisonIds=(p.formationPool||[]).filter(id=>{
  if(p.selected.includes(id)||disbandIds?.includes(id))return false;
  const u=preparedCommandUnit(s,p,id);
  return !u||(types[id]&&types[id]!==u.type)||(troops[id]!==undefined&&troops[id]!==u.troops)||
   (equipment?.[id]&&['siege','ship'].some(slot=>(equipment[id][slot]||null)!==(u.equipment?.[slot]||null)));
 });
 return {types,equipment,reinforce,troops,disbandIds,garrisonIds};
}
// Build the complete proposed formation on a copy. Cancellation never spends resources.
export function prepareCommandFormation(s,p){
 if(p.task==='defense')return prepareSiegeUnits(s,p.battleId,p.selected,p.types,p.reinforce,p.troops,p.disbandIds,p.equipment);
 const next=structuredClone(s),rows=campaignOfficers(next);
 if(!p.selected.length&&!p.disbandIds?.length)return {error:'请选择武将'};
 for(const id of p.selected){const row=rows.find(r=>r.unit.id===id),error=row?pickerReason(next,row,p.task==='draft'&&row.cityUnit?{...p,task:'defense'}:p):'武将已离开';if(error)return {error};}
 const formation=p.task==='expedition'?expeditionFormation(s,p):null;
 if(formation)preparePlayerReassignment(next,p.selected);
 const error=formation?prepareExpeditionFormation(next,p.city,p.selected,formation):
  prepareDepartureUnits(next,p.city,p.selected,p.types,p.reinforce,p.troops,p.disbandIds,p.equipment);
 if(error)return {error};
 const c=town(next,p.city);
 return {state:next,formation,cityId:c.id,gold:town(s,p.city).gold-town(next,p.city).gold,grain:town(s,p.city).grain-town(next,p.city).grain,men:town(s,p.city).manpower-town(next,p.city).manpower};
}
export function commandReadinessError(s,p,roster=null){
 if(p.step==='direction')return DIRECTIONS[p.direction]?'':'请选择委任方向';
 if(['unit-select','officers','commanders','target'].includes(p.step)&&p.task!=='march'){
  if(!p.selected.length)return p.task==='expedition'?'请选择出征部队':'请选择武将';
  if(p.task==='expedition'&&p.selected.length>10)return `超出 ${p.selected.length-10} 队，每军团最多 10 队`;
 }
 if(p.step==='unit-select')return prepareCommandFormation(s,p).error||'';
 if(p.step==='officers'){
  if(p.task==='domestic'){const error=domesticAssignmentError(s,p.city,p.direction,p.selected);if(error)return error;}
  const rows=roster??campaignOfficers(s);
  for(const id of p.selected){const row=rows.find(r=>r.unit.id===id);if(!row)return '所选武将已离开';const error=pickerReason(s,row,p);if(error)return `${row.unit.name}：${error}`;}
 }
 if(p.step==='commanders'||p.step==='target'&&p.task==='expedition'){
  if(!p.selected.includes(p.leader))return '请选择军团长';
  if(!p.selected.includes(p.advisor))return '请选择军师';
 }
 if(p.step==='target'){
  if(!p.destination)return '请在地图选择终点';
  if(!p.banditTarget&&p.task!=='march'&&p.destination===p.city)return '终点不能是派出城市';
  if(p.task==='transfer'&&town(intelligenceWorld(s),p.destination)?.owner!==playerFaction(s))return '调任终点须为己方城市';
  if(!commandRoute(s,p))return p.route?'所选中转路线不通，请重置路线':'没有连接终点的可用道路';
  if(p.task==='transfer'&&!missionUnits(s).some(u=>p.selected.includes(u.id))){
   const error=transferOfficer(intelligenceWorld(s),p.selected[0],p.destination,{cargo:p.cargo,relay:p.relay,cycles:p.cycles,checkOnly:true});
   if(error==='本城可用金、粮草或预备兵不足'){
    const c=town(s,p.city),available={gold:c.gold,grain:c.grain,manpower:c.manpower-reservedMen(c)};
    return Object.entries(available).filter(([key,n])=>p.cargo[key]>n).map(([key,n])=>`${({gold:'金',grain:'粮',manpower:'预备兵'})[key]}还差 ${p.cargo[key]-n}`).join(' · ');
   }
   if(error)return error;
  }
 }
 if(p.step==='formation')return !p.unitOfficer?'请选择部队主将':prepareCommandFormation(s,{...p,selected:[...new Set([...p.selected,p.unitOfficer])]}).error||'';
 if(p.step==='unit-review')return p.task==='expedition'&&!p.selected.length?(town(s,p.city).units.some(u=>!u.mission&&!p.disbandIds?.includes(u.id))?'':'本城暂无部队，请新增编制'):prepareCommandFormation(s,p).error||'';
 return '';
}
export const commandCanAdvance=(s,p)=>!commandReadinessError(s,p);
function commandHighlights(items){
 return '<dl class="command-highlights">'+items.map(([symbol,label,value])=>
  `<div${['出征兵力','出征部队'].includes(label)?' class="command-total" tabindex="0" title="'+label+'"':''}>${icon(symbol)}<dt>${label}</dt><dd>${value}</dd></div>`
 ).join('')+'</dl>';
}
export function commandMarkup(s,ui,mapMarkup){
 const p=ui.officerPick,steps=commandSteps(p),index=steps.indexOf(p.step);
 const expedition=p.task==='expedition'&&['commanders','target','review'].includes(p.step)?prepareCommandFormation(s,p):null;
 const rosterState=expedition?.state||s,rows=campaignOfficers(rosterState),chosen=p.selected.map(id=>rows.find(r=>r.unit.id===id)).filter(Boolean),c=town(s,p.city),a=s.armies.find(a=>a.id===p.armyId);
 // At dispatch the city accepts outstanding wounded before loading the army.
 const departing=expedition&&p.step!=='commanders'?cityForce(town(rosterState,p.city),{units:chosen.map(({unit})=>unit.wounded?{...unit,wounded:0}:unit),leader:p.leader,advisor:p.advisor}):null;
 const preparedIds=p.task==='defense'?siegeDefenseCandidates(s,p.city).filter(o=>o.cityUnit||o.army).map(o=>o.unit.id):(c?.units||[]).filter(u=>!u.mission).map(u=>u.id);
 const missing=commandReadinessError(s,p,rows),canAdvance=!missing,selectionStep=['unit-select','officers'].includes(p.step);
 const warn=(selectionStep||p.step==='review')&&['domestic','governor','transfer','expedition','march'].includes(p.task);
 const risk=warn?orderWarning(s,{kind:p.task==='domestic'?'assign':p.task,cityId:p.city,officerIds:p.task==='march'?undefined:p.selected,
  direction:p.direction,armyId:p.armyId,target:p.destination,route:p.task==='march'?commandRoute(s,p)?.route:null,reverse:p.reverse}):'';
 const footerStatus=`<span class="command-selection-status" id="command-readiness" role="status">${esc(missing||(p.step==='officers'?`已选 ${p.selected.length} 人`:''))}${risk}</span>`;
 let body='';
 if(p.step==='commanders')body=commanderSetupMarkup(s,chosen.map(r=>r.unit),p,{city:p.city});
 if(p.step==='direction'&&p.planOfficer&&chosen.length===1&&chosen[0].unit.id===p.planOfficer){
  body=turnPlanDirectionMarkup(s,p.city,chosen[0].unit);
 }else if(p.step==='direction')body=`<div class="command-choices">${Object.entries(DIRECTIONS).map(([id,name])=>{
  const slots=domesticStaffing(s,p.city,id);
  return button('campaign-command-direction',`<b class="unit-facts"><span>${name}</span><span>${slots.used} / ${slots.limit} 人</span></b>`,`data-direction="${id}" ${p.selected.length&&!slots.remaining?'disabled':''}`);
 }).join('')}</div>`;
 if(p.step==='officers')body=campaignRosterMarkup(s,ui,p,null,rows);
 if(p.step==='target'){
  const route=commandRoute(s,p),observed=intelligenceWorld(s),eligible=(p.task==='transfer'?observed.cities:mapNodes(observed)).filter(x=>p.task!=='transfer'||x.owner===playerFaction(s)),destination=town(observed,p.destination);
  body=`<div class="command-target-layout"><div class="command-map">${targetMapMarkup(mapMarkup,eligible.filter(x=>p.task==='march'||x.id!==p.city).map(x=>x.id),p.destination)}</div><aside><h3>${esc(c?.name)} → ${esc(destination?.name||'选择终点')}</h3><p>${chosen.length} 名武将</p>${p.destination&&!route?'<p role="alert">目的地不可达</p>':''}</aside></div>`;
 }
 if(p.step==='unit-select'){const prepared=prepareCommandFormation(s,{...p,selected:p.formationPool||p.selected}),poolRows=campaignOfficers(prepared.state||s);const ids=[...new Set([...(p.formationPool||[]),...c.units.filter(u=>!u.mission).map(u=>u.id)])].filter(id=>!p.disbandIds?.includes(id));const candidates=rankOfficerCandidates(prepared.state||s,ids.map(id=>poolRows.find(r=>r.unit.id===id)?.unit).filter(Boolean),{task:'expedition',city:c.id}).map(x=>x.unit);body=expeditionSelectionMarkup(s,candidates.filter(u=>p.selected.includes(u.id)),candidates,new Map(poolRows.map(row=>[row.unit.id,pickerReason(prepared.state||s,row,p)])));}
 if(p.step==='formation'&&!p.choosingMain)body=unitCommanderField(rows.find(r=>r.unit.id===p.unitOfficer)?.unit,'campaign-unit-choose')+`${unitFormationMarkup(rows.filter(r=>r.unit.id===p.unitOfficer).map(({unit:u})=>({...u,type:p.types[u.id]||u.type,equipment:p.equipment?.[u.id]||u.equipment})),{troopsValue:u=>p.troops?.[u.id]??u.troops,equipmentCity:c,types:Object.keys(TROOPS).filter(type=>canTrain(c,type)||TROOPS[type].category==='troop'&&c.units.some(u=>u.type===type)),troopsAttribute:'data-command-troops',troopsLabel:'拟编',troopsMax:u=>commandTroopLimit(s,c,p,rows,u.id)})}${p.unitOfficer?formationSummary(s,{...p,selected:[...new Set([...p.selected,p.unitOfficer].filter(Boolean))]}):''}`;
 if(p.step==='formation'&&p.choosingMain)return {title:'选择主将',subtitle:'',body:campaignRosterMarkup(s,ui,{...p,single:true,selected:p.unitOfficer?[p.unitOfficer]:[]}),footer:button('campaign-unit-picker-back','返回')};
 if(p.step==='review'){
  const route=commandRoute(s,p),formation=['draft','defense','expedition'].includes(p.task),preview=expedition||(formation?prepareCommandFormation(s,p):null),prepared=!expedition&&preview?.state?campaignOfficers(preview.state):rows,units=departing?.units||chosen.map(r=>prepared.find(x=>x.unit.id===r.unit.id)?.unit||r.unit);
  const trip=route?`${p.task==='march'&&a?.travel?'当前位置':esc(town(s,route.from)?.name)} → ${esc(commandDestinationName(s,p))}`:esc(c?.name),routeDetail=route&&p.task!=='expedition'?'<p>路线 '+routeDetailLink([route.from,...route.route].map(id=>town(s,id).name))+'</p>':'';
  body=`<div class="command-decree"><h3>${p.task==='march'?esc(a?.name):trip}</h3>`;
  const shortage=formation?hungerNotice(c,{city:true}):p.task==='march'?hungerNotice(a):'';
  if(shortage)body+=`<p role="alert">${shortage}</p>`;
  if(['draft','defense'].includes(p.task))body+=garrisonReview(s,p,preview);
  else if(formation){
   const preparedCity=town(preview.state||s,p.city),ration=departing?dailyConsumption(rosterState,departing):0;
   body+=commandHighlights([
    ['troops','出征兵力',units.reduce((n,u)=>n+u.troops,0).toLocaleString()+' 人'],
    ['formation','出征部队',units.length+' 队'],
    ...(departing?[['time','无补给续航',esc(supplyDuration(departing.supply,ration))]]:[])
   ]);
   if(departing)body+=routeItineraryMarkup(rosterState,p,route,departing,ration);
   body+=decisionFacts([
    ...[['编制金',preview.gold],['编制粮',preview.grain]].filter(([,value])=>value),
    ...(departing?[
     ['拟携粮',departing.supply],['每日耗粮',ration],
     ['可用守军',departureGuardTroops(rosterState,preparedCity,p.selected).toLocaleString()+' 人'],
     ['剩余预备兵',preparedCity.manpower.toLocaleString()+' 人']
    ]:[])
   ])+commandRoles(units,p);
   if(preview.formation?.garrisonIds.length){
    const changes=formationChanges(s,p,preparedCity.units,preview.formation.garrisonIds);
    if(changes.length)body+=decisionDetails('留守调整 '+changes.length+' 队',changes.join(''));
   }
   if(preview.error)body+=`<p role="alert">${esc(preview.error)}</p>`;
   if(units.length)body+=decisionDetails('部队与属性',departing?armyDetailsMarkup(departing)+combatComparison(s,units,departing,{showBonds:false}):unitReviewMarkup(units));
  }else if(p.task==='march'&&a){body+=`<p>${trip}</p>`+decisionFacts([['兵力',a.units.reduce((n,u)=>n+u.troops,0)],['携粮',Math.floor(a.supply)],['每日耗粮',dailyConsumption(s,a)],['无补给续航',supplyDuration(a.supply,dailyConsumption(s,a))]])+routeItineraryMarkup(s,p,route,a)+decisionDetails('军团详情',armyDetailsMarkup(a));}
  else {
   const label=p.task==='transfer'?'调任武将':p.task==='domestic'?DIRECTIONS[p.direction]:p.task==='governor'?'太守':commandTitle(p);
   body+=`<div class="roster-group"><b>${esc(label)}</b>${officerLineup(s,chosen)}</div>`;
  }
  body+=routeDetail+'</div>';
  if(p.task==='expedition'){
   const stops=route?[route.from,...route.route]:[];
   const names=stops.map(id=>town(s,id)?.name).join(' → ');
   body=`<div class="command-target-layout dispatch-review"><div class="command-map" aria-label="行军路线 ${esc(names)}">${targetMapMarkup(mapMarkup,stops,p.destination)}</div><aside>${body}</aside></div>`;
  }
 }
 if(p.step==='unit-review'){const ids=[...new Set([...preparedIds,...p.selected])].filter(id=>!p.disbandIds?.includes(id));body=(p.selected.length||p.disbandIds?.length?formationSummary(s,p):'')+unitManagementMarkup(ids.map(id=>rows.find(r=>r.unit.id===id)?.unit).filter(Boolean).map(u=>({...u,type:p.types[u.id]||u.type,equipment:p.equipment?.[u.id]||u.equipment})),{troopsValue:u=>p.troops?.[u.id]??u.troops,equipmentCity:c,editAction:'campaign-unit-edit',disbandAction:'campaign-unit-disband',newAction:'campaign-unit-new',workbench:p.workbench,types:Object.keys(TROOPS).filter(type=>canTrain(c,type)||TROOPS[type].category==='troop'&&c.units.some(u=>u.type===type)),troopsAttribute:'data-command-troops',troopsLabel:'拟编',troopsMax:u=>commandTroopLimit(s,c,p,rows,u.id)});}
 if(p.step==='formation'&&!p.choosingMain){const ids=[...new Set([...preparedIds,...p.selected])].filter(id=>!p.disbandIds?.includes(id));const units=ids.map(id=>rows.find(r=>r.unit.id===id)?.unit).filter(Boolean).map(u=>({...u,type:p.types[u.id]||u.type,equipment:p.equipment?.[u.id]||u.equipment}));
  const editing=units.find(u=>u.id===p.unitOfficer);
  if(editing){
   const unavailable=[editing.type,...Object.values(editing.equipment||{})].filter(type=>type&&!(type===editing.type?canTrain(c,type):canEquip(c,type)));
   if(unavailable.length)body+=`<p class="command-cost">无法补兵 ${unavailable.map(id=>esc(TROOPS[id].name)).join('、')}，可保留现役。</p>`;
  }
  body=unitManagementMarkup(units,{editAction:'campaign-unit-edit',newAction:'campaign-unit-new',editorId:p.unitOfficer,editorHtml:body,workbench:p.workbench});
 }
 if(['formation','unit-review','review'].includes(p.step)&&['draft','defense','expedition'].includes(p.task)){
  const {active,wounded}=disbandedTroops(s,p);
  const returns=p.disbandIds?.length?` · 解散返还预备兵 ${active} 人`:'';
  const patients=wounded?` · 转入城内伤兵池 ${wounded} 人`:'';
  if(p.step!=='review'&&(p.disbandIds?.length||(p.step==='formation'?!p.unitOfficer:!p.selected.length)))body=`<p class="command-reserves">${icon('reserve')}预备兵：${c.manpower} 人${returns}${patients}</p>`+body;
  if(p.disbandIds?.length&&(p.step!=='review'||p.task==='expedition'))body+='<p>待解散 '+p.disbandIds.map(id=>{
   const u=preparedCommandUnit(s,p,id);
   return u?officerItem(u,[['返还预备兵',u.troops],['转入城内伤兵池',u.wounded||0]]):esc(id);
  }).join('')+'，编制金不返还</p>';
 }
 if(p.task==='transfer'&&['target','review'].includes(p.step)){
  const transport=chosen.some(r=>r.unit.troops>0||r.unit.wounded>0)||p.cargo.gold>0||p.cargo.grain>0||p.cargo.manpower>0,route=commandRoute(s,p);
  const carrier=chosen[0]&&{unit:chosen[0].unit,location:p.city,destination:p.destination,cargo:p.cargo,...(p.cycles?{convoyCycle:{leg:'out'}}:{})};
  let cargo='<section class="transport-cargo">',options='';
  if(chosen.length===1&&hasStrategicTrait(chosen[0].unit,'cycleCargo'))options+=p.step==='target'?`<label class="strategy-field">批次<select data-transfer-cycles>${[0,2,3,4,5].map(n=>`<option value="${n}" ${(p.cycles||0)===n?'selected':''}>${n?n+'批':'单次'}</option>`).join('')}</select></label>`:p.cycles?`<p>运粮 ${p.cycles} 批</p>`:'';
  if(chosen.length===1&&hasStrategicTrait(chosen[0].unit,'relayCargo'))options+=p.step==='target'?`<div class="strategy-field">接力${mapTargetField('relay',p.relay?town(s,p.relay)?.name:'选择接力城')}<button class="text-button" data-action="transfer-relay-clear">直达</button></div>`:p.relay?`<p>接力：${esc(town(s,p.relay)?.name||'无效据点')}</p>`:'';
  cargo+=p.step==='target'?`<div class="transport-fields">${[['gold','金',c.citySize==='small'||town(s,p.destination)?.citySize==='small'?0:c.gold],['grain','粮',Math.floor(c.grain)],['manpower','预备兵',Math.max(0,c.manpower-c.domestic.reserved)]].filter(([key,,max])=>key!=='gold'||max||p.cargo.gold||c.citySize!=='small'&&town(s,p.destination)?.citySize!=='small').map(([key,label,max])=>`<label class="strategy-field">${label}<input type="number" min="0" max="${max}" step="1" inputmode="numeric" data-transfer-cargo="${key}" value="${p.cargo[key]}" aria-describedby="command-readiness" aria-invalid="${!Number.isSafeInteger(p.cargo[key])||p.cargo[key]<0||p.cargo[key]>max}"><small>可用 ${max.toLocaleString()}</small></label>`).join('')}</div>`:decisionFacts([['金',p.cargo.gold],['粮',p.cargo.grain],['预备兵',p.cargo.manpower]]);
  const soldiers=chosen.reduce((n,r)=>n+r.unit.troops,0),wounded=chosen.reduce((n,r)=>n+r.unit.wounded,0);
  if(soldiers||wounded)cargo+=`<p>随行兵力 ${soldiers.toLocaleString()}${wounded?' · 伤兵 '+wounded.toLocaleString():''}</p>`;
  const arrival=route&&carrier?`${p.cycles?'首批预计':'预计'} ${personnelRouteDays(intelligenceWorld(s),carrier,route.route,{relay:p.relay})} 天抵达`:'尚未选择可达终点';
  if(p.step!=='target'&&route)cargo+=`<p class="route-itinerary">${arrival}</p>`;
  if(options)cargo+=p.step==='target'?`<details class="decision-details transport-options" ${p.cycles||p.relay?'open':''}><summary>运输选项</summary>${options}</details>`:options;
  if(transport&&p.step!=='target')cargo+='<small class="decision-risk">遇敌损失随行部队与物资</small>';
  cargo+='</section>';
  if(p.step==='target'){
   body=body.replace(/<\/aside><\/div>$/,cargo+'</aside></div>');
   const manifest=[['gold','金'],['grain','粮'],['manpower','预备兵']].filter(([key])=>p.cargo[key]>0).map(([key,name])=>`${name} ${p.cargo[key].toLocaleString()}`).join(' · ')||'未携物资';
   body=body.replace(/<aside>([\s\S]*?)<\/aside>/,`<aside class="command-sidebar"><div class="command-sidebar-scroll">$1</div><div class="command-sidebar-summary" role="status"><b>${arrival}</b><span>${manifest}</span>${transport?'<small class="decision-risk">遇敌损失随行部队与物资</small>':''}</div></aside>`);
  }else body+=cargo;
 }
 if(p.step==='target'&&['march','expedition'].includes(p.task)){
   const route=commandRoute(s,p),marching=a||departing||{units:[]},speed=marching;
   const roster=`<table class="personnel-table command-march-roster" aria-label="出征部队"><thead><tr><th>武将</th><th>兵种</th><th>兵力</th></tr></thead><tbody>${marching.units.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(TROOPS[u.type]?.name||u.type)}</td><td>${Math.round(u.troops).toLocaleString()}</td></tr>`).join('')}</tbody></table>`;
   const summary=`<h3>${esc(a?.name||'出征军团')}</h3>${decisionFacts([['部队',marching.units.length+' 队'],['兵力',marching.units.reduce((n,u)=>n+u.troops,0).toLocaleString()+' 人']])}<p class="command-destination">${p.task==='march'&&a?.travel?'当前位置':esc(town(s,route?.from||commandMarchOrigin(a,p)||p.city)?.name)} <span aria-hidden="true">→</span> <b>${esc(commandDestinationName(s,p)||'选择终点')}</b></p>${routeItineraryMarkup(s,p,route,speed)}${route?.route.length?''+button('route-reset','重置路线'):''}${p.task==='expedition'?decisionDetails('随军部队',roster):roster}`;
   const origin=route?.from||(p.task==='march'?commandMarchOrigin(a,p):p.city),eligible=p.banditTarget?[p.destination]:mapNodes(intelligenceWorld(s)).filter(n=>n.id!==origin||p.task==='march'&&a?.travel).map(n=>n.id);
   const direction=p.task==='march'&&a?.travel?`<label for="command-reverse">当前路段行进方向</label><select id="command-reverse"><option value="forward" ${p.reverse?'':'selected'}>继续前行至${esc(town(s,a.travel.to)?.name)}</option><option value="reverse" ${p.reverse?'selected':''}>原路折返至${esc(town(s,a.travel.from)?.name)}</option></select>`:'';
   body=`<div class="command-target-layout"><div class="command-map">${targetMapMarkup(mapMarkup,eligible,p.destination)}</div><aside>${direction}${summary}</aside></div>`;
   return {title:c?.citySize==='small'&&p.task==='draft'?'驻军编制':commandTitle(p),subtitle:'',body:'<div class="command-flow">'+body+'</div>',footer:footerStatus+button('campaign-command-cancel','取消')+(p.task==='expedition'?button('campaign-command-back','返回编组'):'')+`<button class="button primary" data-action="campaign-command-next" aria-describedby="command-readiness" ${canAdvance?'':'disabled'}>确认终点</button>`};
 }
 return {title:c?.citySize==='small'&&p.task==='draft'?'驻军编制':commandTitle(p),subtitle:`${esc(c?.name)}${p.banditTarget?' → '+esc(commandDestinationName(s,p)):''}${a?' · '+esc(a.name):''}`,body:`<div class="command-flow">${body}</div>`,footer:`${footerStatus}${p.task==='expedition'&&p.step==='unit-select'?button('campaign-unit-list','编制部队'):''}${button('campaign-command-cancel',['domestic','governor'].includes(p.task)?'返回':'取消')}${p.step==='formation'?button('campaign-unit-list','返回'):index>0&&p.task!=='domestic'&&p.step!=='unit-select'?button('campaign-command-back',p.task==='expedition'&&p.step==='review'?'修改路线':'上一步'):''}${['direction','armies'].includes(p.step)?'':`<button class="button primary" data-action="${p.step==='review'||(['domestic','governor'].includes(p.task)&&p.step==='officers')?'campaign-pick-confirm':'campaign-command-next'}" aria-describedby="command-readiness" ${canAdvance?'':'disabled'}>${['domestic','governor'].includes(p.task)&&p.step==='officers'?'确认':p.step==='review'?(['draft','defense'].includes(p.task)?'确认编制':p.banditTarget?'确认讨伐':p.task==='expedition'?'确认出征':'下令'):p.step==='formation'?'暂存部队':p.step==='unit-review'&&['draft','defense'].includes(p.task)?'核对编制':({'unit-review':'选择出征部队','unit-select':'任命将领',commanders:'选择路线'}[p.step]||'下一步')}</button>`}`};
}
function formationChanges(s,p,units,ids){
 const changes=[];
 for(const id of new Set(ids)){
  const before=preparedCommandUnit(s,p,id),after=units.find(u=>u.id===id);
  if(!before&&!after)continue;
  const details=[];
  if(!before)details.push('新编'+TROOPS[after.type].name);
  else if(!after){
   details.push('解散，返还预备兵 '+before.troops.toLocaleString()+' 人');
   if(before.wounded)details.push('转入城内伤兵池 '+before.wounded.toLocaleString()+' 人');
  }
  else if(before.type!==after.type)details.push(TROOPS[before.type].name+' → '+TROOPS[after.type].name);
  if(after&&(!before||before.troops!==after.troops))details.push((before?.troops||0).toLocaleString()+' → '+(after?.troops||0).toLocaleString()+' 人');
  if(after)for(const slot of ['siege','ship']){
   const old=before?.equipment?.[slot],next=after.equipment?.[slot];
   if(old!==next&&(old||next))details.push((TROOPS[old]?.name||'无')+' → '+(TROOPS[next]?.name||'无'));
  }
  if(details.length){
   const portrait=officerItem(before||after,details.map(text=>['变更',text]));
   changes.push('<div class="roster-group">'+portrait+'<span>'+details.map(esc).join('<br>')+'</span></div>');
  }
 }
 return changes;
}
function garrisonReview(s,p,preview){
 if(preview.error)return `<p role="alert">${esc(preview.error)}</p>`;
 const c=town(preview.state,p.city),units=c.units.filter(u=>!u.mission);
 const battle=p.task==='defense'&&preview.state.campaign.battles.find(r=>r.id===p.battleId);
 if(battle){
  units.push(...preview.state.armies.filter(a=>a.defense&&battle.armyIds.includes(a.id)).flatMap(a=>a.units));
 }
 const changes=formationChanges(s,p,units,[...p.selected,...(p.disbandIds||[])]);
 const guard=battle?battle.battle.sides[1-battle.attackSide].units.filter(u=>u.hp>0&&u.arrivalConfirmed!==false&&(u.arrivalTick||0)<=battle.battle.tick):units;
 const total=guard.reduce((sum,u)=>sum+(battle?u.hp:u.troops),0);
 return '<h4>本次变更 '+(changes.length?changes.length+' 队':'无')+'</h4>'+changes.join('')+
  '<h4>'+(battle?'确认后参战守军':'确认后本城编制')+'</h4><p>'+guard.length+' 队 · '+total.toLocaleString()+' 人</p>'+
  decisionFacts([['剩余预备兵',c.manpower.toLocaleString()+' 人'],['本次用金',preview.gold],['本次用粮',preview.grain]]);
}

function formationSummary(s,p){
 const preview=prepareCommandFormation(s,p);
 if(preview.error)return `<p role="alert">${esc(preview.error)}</p>`;
 const c=town(preview.state,p.city);
 return commandHighlights([
  ['reserve','剩余预备兵',c.manpower.toLocaleString()+' 人'],
  ...(preview.gold?[['coin','编制金',preview.gold.toLocaleString()]]:[]),
  ...(preview.grain?[['grain','编制粮',preview.grain.toLocaleString()]]:[])
 ]);
}

function commandTroopLimit(s,c,p,rows,id){
 const selected=new Set([...p.selected,id]),units=rows.filter(r=>selected.has(r.unit.id)).map(r=>({...r.unit,type:p.types[r.unit.id]||r.unit.type,equipment:p.equipment?.[r.unit.id]||r.unit.equipment}));
 const equipment=units.reduce((n,u)=>{const row=rows.find(r=>r.unit.id===u.id),original=row.unit,prepared=c.units.some(x=>x.id===u.id)||p.task==='defense'&&row.army?.defense;const men=original.troops+original.wounded;return n+(!prepared?trainingCost({...original,type:u.type},men,c):original.type!==u.type?trainingCost(u.type,men,c):0)+equipmentCost(u.equipment,original.equipment,men,c);},0);
 return troopAllocationLimit(s,{...c,gold:Math.max(0,c.gold-equipment),manpower:c.manpower+disbandedTroops(s,p).active},units.find(u=>u.id===id),p.troops,units);
}

export function removeCommandUnit(s,p,id){
 const existing=preparedCommandUnit(s,p,id);
 if(!existing&&!p.selected.includes(id))return '部队不存在';
 if(existing){const preview=structuredClone(s);const error=p.task==='defense'?prepareSiegeUnits(s,p.battleId,[],{},false,{},[id]).error:disbandCityUnits(preview,p.city,[id]);if(error)return error;p.disbandIds=[...new Set([...(p.disbandIds||[]),id])];}
 for(const key of ['selected','formationPool','armySelection'])if(p[key])p[key]=p[key].filter(x=>x!==id);
 for(const role of ['leader','advisor'])if(p[role]===id)p[role]=null;
 if(p.task==='expedition')resetCommandTarget(p);
 delete p.types[id];delete p.troops[id];if(p.equipment)delete p.equipment[id];if(p.unitOfficer===id)p.unitOfficer=null;
 return '';
}

export function selectCommandPoint(s,p,id,{resetRoute=false}={}){
 const a=s.armies.find(a=>a.id===p.armyId),origin=p.task==='march'?commandMarchOrigin(a,p):p.city;
 if(p.banditTarget&&id!==p.contextDestination)return '讨伐目标已定，可拖动路线调整途经地';
 if(p.banditTarget&&id===origin)return null;
 if(!mapNode(s,id)||id===origin&&!(p.task==='march'&&a?.travel))return '请选择其它地点';
 if(id===p.destination&&!resetRoute)return null;
 if(id===origin){p.route=null;p.destination=id;p.waypoints=[];return null;}
 const route=findCampaignRoute(intelligenceWorld(s),origin,id,p.banditTarget?playerFaction(s):null,p.policy);
 if(!route||!validMapRoute(s,origin,id,route))return '此路线不可达或重复经过已选地点，请返回重新选择';
 p.route=route;p.destination=id;p.waypoints=[];return null;
}
export function editCommandWaypoint(s,p,index,id){
 const current=commandRoute(s,p);if(!current)return false;
 const observed=intelligenceWorld(s),next=editRouteWaypoint({...p,route:current.route},current.from,p.destination,index,id,via=>routeThrough(current.from,p.destination,via,(a,b,blocked)=>findCampaignRoute({...observed,roads:observed.roads.filter(edge=>edge.every(n=>!blocked.has(n)))},a,b,null,p.policy),route=>validMapRoute(observed,current.from,p.destination,route,p.banditTarget?playerFaction(s):null)));
 if(!next)return false;Object.assign(p,next);return true;
}
