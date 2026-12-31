import {knownRaid} from './bandit-state.mjs';
import {runCoordinatedAction} from './ai-policy/action-runtime.mjs';
import {pendingArmyAppointments} from './postbattle-appointments.mjs';
import {deliverBanditLoot} from './bandit-loot.mjs';
import {initializeTacticLearning} from './tactic-learning.mjs';
import {rationStrength,baggagePortion} from './army-supply.mjs';
import {armyStrategicTrait,marchModes} from './strategic-traits.mjs';
import {armyFrontlineCapacity} from './army-trait-rules.mjs';
import {validMapRoute} from './strategic-movement.mjs';
import {trainingCost} from './troop-training.mjs';
import {playerFaction} from './player-faction.mjs';
import {admitCityWounded,receiveResidentWounded} from './city-wounded.mjs';
import {cityForce,canFormArmyAt} from './city-units.mjs';
import {armyWaitingOrder,CAMPAIGN,campaignArmy,roundCampaignValue,isPlanning,armyBattle,canEditArmy,roadLength,syncResources} from './campaign-state.mjs';
import {armyTroops,formedUnitCount} from './troop-capacity.mjs';
import {settleMeritCapacity} from './campaign-merit.mjs';
import {grainCapacity,syncResourceTotals,unloadArmyGrain,openingGrainLimit} from './city-resources.mjs';
import {reconcileDomestic} from './domestic-appointments.mjs';
import {canTrain,canRefill} from './domestic-state.mjs';
import {addCityGold} from './talent-core.mjs';
import {declareDiplomaticWar} from './diplomatic-operations.mjs';
import {factionsHostile,diplomaticProtection,diplomaticPassage} from './diplomacy-relations.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {recruitLocalUnits} from './campaign-muster.mjs';
import {mapNode as city} from './road-network.mjs';

// Shared field army operations. AI decision making stays outside these handlers.
function mergeLocal(s,a,b){b.units.forEach(u=>u.first=false);a.units.push(...b.units);a.supply=roundCampaignValue(a.supply+b.supply);a.supplyCapacity+=b.supplyCapacity;a.hunger=Math.max(a.hunger,b.hunger);a.stationary=!!a.stationary&&!!b.stationary;s.armies=s.armies.filter(x=>x!==b);normalizeArmy(a);}
export function stationArmy(c,a,grain=a.supply){
 c.units.push(...a.units);
 unloadArmyGrain(c,grain);
}
export function consolidateCityArmies(s,{opening=false}={}){
 receiveResidentWounded(s);
 for(const c of s.cities)unloadArmyGrain(c);
 for(const a of [...s.armies]){const c=city(s,a.location);if(pendingArmyAppointments(s).some(p=>p.armyId===a.id)||a.diplomaticTask||a.travel||a.route.length||a.banditTarget||armyBattle(s,a.id)||a.disbanded||armyWaitingOrder(s,a.id)||c?.owner!==a.faction)continue;
  // A larger warehouse does not grant more starting provisions. Real returns
  // after the opening always keep their whole load, including pending baggage.
  const grain=opening?Math.min(a.supply,Math.max(0,openingGrainLimit(c)-c.grain)):a.supply;
  stationArmy(c,a,grain);
  s.armies=s.armies.filter(x=>x!==a);
 }
 if(s.campaign.activity)settleMeritCapacity(s);
 if(s.campaign.bandits)deliverBanditLoot(s);
 syncResourceTotals(s);
}
export function raidAccessError(s,target,faction){
 const owner=city(s,target)?.owner;
 return owner&&owner!=='neutral'&&owner!==faction&&!factionsHostile(s,faction,owner)&&!diplomaticPassage(s,faction,target)?'讨伐需先取得军事通行许可':null;
}
export function expeditionError(s,q,{scheduled=false,faction=playerFaction(s)}={}){
 const c=city(s,q.cityId),ids=q.officerIds,units=ids?.map(id=>c?.units.find(u=>u.id===id));
 if((!scheduled&&!isPlanning(s))||s.finished||!canFormArmyAt(s,c?.id,faction))return '当前不能从此城出征';
 if(!units?.length||units.length>10||new Set(ids).size!==ids.length||units.some(u=>!u||u.troops<=0||u.mission||u.scouting))return '请选择本城一至十支有兵力的部队';
 if(Object.hasOwn(q,'deputy')||!ids.includes(q.leader)||!ids.includes(q.advisor))return '请从出征部队中任命军团长和军师';
 if(s.armies.length>=CAMPAIGN.maxArmies)return '军团数量已达上限';
 if(q.banditTarget){
  if(!knownRaid(s,q.banditTarget,q.target,faction))return '请选择已探明的贼寨';
  if(!['auto','main'].includes(q.policy))return '道路选择无效';
  if(c.id===q.target)return q.route?.length?'本地讨伐无需绕行':null;
  const access=raidAccessError(s,q.target,faction);
  if(access)return access;
  const path=q.route??findCampaignRoute(s,c.id,q.target,faction,q.policy);
  return validMapRoute(s,c.id,q.target,path,faction)?null:'讨伐路线不能穿越无通行权的据点';
 }
 if(diplomaticProtection(s,faction,city(s,q.target)?.owner)&&!diplomaticPassage(s,faction,q.target))return '存在外交保护条约，须先批准解约或借道';
 const guest={id:`a${s.nextId}`,units},owner=city(s,q.target)?.owner;if(owner&&owner!==faction&&owner!=='neutral'&&!factionsHostile(s,faction,owner)&&diplomaticPassage(s,faction,q.target,'military',null,guest)&&!diplomaticPassage(s,faction,q.target,'station',null,guest))return '仅有军事通行许可，停驻对方城市须批准驻军协议';
 if(q.route!==undefined&&!validMapRoute(s,c.id,q.target,q.route,faction===playerFaction(s)?null:faction))return '所选道路不连续或已失效';
 if(!city(s,q.target)||q.target===c.id||!['auto','main'].includes(q.policy)||!findCampaignRoute(s,c.id,q.target,faction===playerFaction(s)?null:faction,q.policy))return '请选择其它可达据点';
 return null;
}
function shared_launchExpedition(s,q,{scheduled=false,faction=playerFaction(s)}={}){
 const error=expeditionError(s,q,{scheduled,faction});if(error)return error;
 const targetOwner=city(s,q.target).owner;if(!q.banditTarget&&targetOwner!==faction&&!factionsHostile(s,faction,targetOwner)&&!diplomaticPassage(s,faction,q.target)){const error=declareDiplomaticWar(s,faction,targetOwner,{approved:true});if(error)return error;}
 const c=city(s,q.cityId),units=q.officerIds.map(id=>c.units.find(u=>u.id===id));admitCityWounded(c,units);
 const a={...cityForce(c,{units,leader:q.leader,advisor:q.advisor}),id:`a${s.nextId++}`,name:units.find(u=>u.id===q.leader).name+'军',route:q.route?[...q.route]:findCampaignRoute(s,c.id,q.target,q.banditTarget?faction:faction===playerFaction(s)?null:faction,q.policy),target:q.target,roadPolicy:q.policy,stationary:false,task:'出征'};delete a.cityForce;
 if(q.banditTarget){a.banditTarget=q.banditTarget;a.task='讨伐';}
 units.forEach((u,i)=>u.first=i<armyFrontlineCapacity(a));c.units=c.units.filter(u=>!q.officerIds.includes(u.id));c.grain=roundCampaignValue(c.grain-a.supply);s.armies.push(a);reconcileDomestic(s);syncResources(s);return null;
}
function shared_holdCampaignArmy(s,id,{scheduled=false,faction=playerFaction(s)}={}){
  const a=campaignArmy(s,id);
  if(!scheduled&&!isPlanning(s)||s.finished||!a||a.disbanded||a.faction!==faction)return '只能在战略筹划阶段下达军令';
  if(a.diplomaticTask||a.diplomaticWithdrawal)return '军团正在履行外交任务';
  if(armyBattle(s,id))return '军团正在交战';
  if(!armyTroops(a))return '请先征募兵员';
  // Keep the physical road position, including the original port on a waterway.
  // Empty routes already stop movement and retain normal supply and encounters.
  delete a.banditTarget;a.route=[];a.target=null;a.task='驻守';a.stationary=true;
  reconcileDomestic(s);return null;
}
function shared_orderCampaignArmy(s,id,target,policy='auto',{scheduled=false,faction=playerFaction(s),reverse=false,path}={}){
  const a=campaignArmy(s,id);if(!scheduled&&!isPlanning(s)||s.finished||!a||a.disbanded||a.faction!==faction||!city(s,target))return '只能在战略筹划阶段下达军令';
  if(a.diplomaticTask&&!scheduled)return '军团正在履行已批准的外交任务，须先批准调整或结束合作';
  if(armyBattle(s,id))return '军团正在交战，请在战场下达撤退或派遣其他军团支援';
  if(diplomaticProtection(s,faction,city(s,target)?.owner)&&!diplomaticPassage(s,faction,target))return '存在外交保护条约，须先批准解约或借道';
  const owner=city(s,target)?.owner;if(owner&&owner!==faction&&owner!=='neutral'&&!factionsHostile(s,faction,owner)&&diplomaticPassage(s,faction,target,'military',null,a)&&!diplomaticPassage(s,faction,target,'station',null,a))return '仅有军事通行许可，停驻对方城市须批准驻军协议';
  if(target!==a.location&&a.units.filter(u=>u.troops>0).length>CAMPAIGN.maxUnits)return '出征军团最多10队，请减少出征部队';
  if(!armyTroops(a))return '请先征募兵员';
  if(!['auto','main'].includes(policy))return '道路选择无效';
  const from=(reverse?a.travel?.from:a.travel?.to)||a.location,route=path!==undefined?(validMapRoute(s,from,target,path,faction===playerFaction(s)?null:faction)?[...path]:null):findCampaignRoute(s,from,target,faction===playerFaction(s)?null:faction,policy);
  if(!route)return '道路不通';
  if(city(s,target).owner!==faction&&!factionsHostile(s,faction,city(s,target).owner)&&!diplomaticPassage(s,faction,target)){const error=declareDiplomaticWar(s,faction,city(s,target).owner,{approved:true});if(error)return error;}
  delete a.banditTarget;delete a.diplomaticWithdrawal;
  if(reverse&&a.travel){const t=a.travel;a.location=t.to;a.travel={...t,from:t.to,to:t.from,progress:Math.max(0,roadLength(s,t.from,t.to)-t.progress)};}
  a.roadPolicy=policy;
  a.route=a.travel?[a.travel.to,...route]:route;a.target=a.route.length?target:null;a.task=a.route.length?'行军':'驻守';if(a.route.length){a.detached=false;a.stationary=false;}reconcileDomestic(s);return null;
}
export function splitCampaignArmy(s,id,ids,{faction=playerFaction(s),scheduled=false}={}){
 if((campaignArmy(s,id)?.marchMode||'normal')!=='normal')return '请先恢复常行再拆分军团';
  const a=campaignArmy(s,id);if(!canEditArmy(s,a,{scheduled})||a.faction!==faction)return '须在筹划阶段于安全节点拆分驻守军团';
  if(s.armies.length>=CAMPAIGN.maxArmies)return '军团数量已达上限';
  const chosen=a.units.filter(u=>ids.includes(u.id));
  if(chosen.filter(u=>u.troops>0).length>CAMPAIGN.maxUnits)return '出征军团最多10队，请减少所选部队';
  if(!chosen.length||chosen.length===a.units.length||!chosen.some(u=>u.troops)||!a.units.some(u=>!ids.includes(u.id)&&u.troops))return '两支军团都需保留有兵力的部队';
  const {supplyCapacity:capacity,supply}=baggagePortion(a,rationStrength(chosen),rationStrength(a.units));
  const b={...structuredClone(a),id:`a${s.nextId++}`,name:`${chosen[0].name}军`,units:chosen,leader:chosen[0].id,advisor:[...chosen].sort((x,y)=>y.intellect-x.intellect)[0].id,supplyCapacity:capacity,supply,route:[],target:null,detached:true,stationary:false};
  a.units=a.units.filter(u=>!ids.includes(u.id));a.supplyCapacity-=capacity;a.supply=roundCampaignValue(a.supply-supply);normalizeArmy(a);normalizeArmy(b);s.armies.push(b);return null;
}
export function normalizeArmy(a){for(const key of ['leader','advisor'])if(!a.units.some(u=>u.id===a[key]))a[key]=a.units[0].id;let n=0;for(const u of a.units)if(u.first)u.first=++n<=armyFrontlineCapacity(a);if(!a.units.some(u=>u.first))a.units.slice(0,armyFrontlineCapacity(a)).forEach(u=>u.first=true);}
export function mergeCampaignArmies(s,into,from,{faction=playerFaction(s),scheduled=false}={}){
 if([campaignArmy(s,into),campaignArmy(s,from)].some(a=>(a?.marchMode||'normal')!=='normal'))return '请先恢复常行再合并军团';
  const a=campaignArmy(s,into),b=campaignArmy(s,from);if(!canEditArmy(s,a,{scheduled})||!canEditArmy(s,b,{scheduled})||a===b||a.location!==b.location||a.faction!==faction||b.faction!==faction)return '须选择同一安全节点驻守的己方军团';
  if(b.units.some(u=>a.units.some(x=>x.id===u.id)))return '不能合并重复武将';
  if(formedUnitCount(a.units)+formedUnitCount(b.units)>CAMPAIGN.maxUnits)return '合并后最多十队';
  mergeLocal(s,a,b);a.detached=false;return null;
}
export function recruitCampaign(s,id,ids=null,{faction=playerFaction(s),scheduled=false,...budget}={}){
  const a=campaignArmy(s,id);if(!canEditArmy(s,a,{scheduled})||a.faction!==faction||!canFormArmyAt(s,a.location,a.faction))return '只能在筹划阶段于友城整补';
  const c=city(s,a.location);return recruitLocalUnits(s,c,a.units.filter(u=>(!ids||ids.includes(u.id))&&canRefill(c,u)).map(u=>u.id),{...budget,faction});
}
export function changeCampaignTroop(s,armyId,unitId,type,{faction=playerFaction(s),scheduled=false}={}){const a=campaignArmy(s,armyId),u=a?.units.find(u=>u.id===unitId);if(!u||!canEditArmy(s,a,{scheduled})||a.faction!==faction)return '只能在己方城池筹划时改编';if(u.type===type)return null;if(!canFormArmyAt(s,a.location,a.faction))return '改换兵种须返回己方城池';if(!canTrain(city(s,a.location),type))return '本城未掌握该兵种技术或不具备水域条件';const cost=trainingCost(type,u.troops+u.wounded,city(s,a.location));if(city(s,a.location).gold<cost)return '改编费用不足';addCityGold(s,city(s,a.location),-cost);u.type=type;initializeTacticLearning(u,s.seed);return null;}
function shared_setArmyMarchMode(s,id,mode,{faction=playerFaction(s),scheduled=false}={}){
 const a=campaignArmy(s,id);if(!scheduled&&(s.campaign.allAI||!isPlanning(s))||s.finished||!a||a.faction!==faction||armyBattle(s,id)||a.disbanded)return '须在筹划阶段选择未交战的己方军团';
 if(!marchModes(a).some(m=>m.id===mode))return '军团长不具备这种行军能力';
 const old=a.marchMode||'normal';if(old===mode)return null;
 const c=city(s,a.location),home=!a.travel&&c&&c.kind!=='junction'&&c.owner===faction;
 if((mode==='light'||old==='light')&&!home)return '轻装切换须在己方据点办理辎重交接';
 const rule=armyStrategicTrait(a,'forcedMarch')?.strategic;
 const light=armyStrategicTrait(a,'lightMarch')?.strategic.capacity||.5;
 if(mode==='forced'&&(a.hunger>0||a.morale<(rule?.minimum||40)||(a.marchRestUntil||0)>s.campaign.day))return '急行须无缺粮、士气至少40且已完成休整';
 if(mode==='light'&&a.supply>Math.floor(a.supplyCapacity*light)&&c.grain+(a.supply-Math.floor(a.supplyCapacity*light))>grainCapacity(c))return '本城粮仓不足以接收卸下的辎重';
 if(old==='light'){a.supplyCapacity=a.fullSupplyCapacity;delete a.fullSupplyCapacity;}
 if(mode==='light'){a.fullSupplyCapacity=a.supplyCapacity;a.supplyCapacity=Math.floor(a.supplyCapacity*light);const returned=Math.max(0,a.supply-a.supplyCapacity);a.supply-=returned;c.grain+=returned;}
 a.marchMode=mode;a.marchRestUntil=old==='forced'?s.campaign.day+(rule?.recovery||2):(a.marchRestUntil||0);syncResources(s);return null;
}
export function launchExpedition(...args){return runCoordinatedAction('launchExpedition',args,()=>shared_launchExpedition(...args));}
export function holdCampaignArmy(...args){return runCoordinatedAction('holdCampaignArmy',args,()=>shared_holdCampaignArmy(...args));}
export function orderCampaignArmy(...args){return runCoordinatedAction('orderCampaignArmy',args,()=>shared_orderCampaignArmy(...args));}
export function setArmyMarchMode(...args){return runCoordinatedAction('setArmyMarchMode',args,()=>shared_setArmyMarchMode(...args));}
