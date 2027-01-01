import {isMainCity} from './city-classification.mjs';
import {runCoordinatedAction} from './ai-policy/action-runtime.mjs';
import {hasStrategicTrait} from './strategic-traits.mjs';
import {validMapRoute} from './strategic-movement.mjs';
import {playerFaction} from './player-faction.mjs';
import {admitCityWounded} from './city-wounded.mjs';
import {startPersonnelJourney,isTransport} from './personnel-journey.mjs';
import {residentOfficer} from './city-personnel.mjs';
import {cancelDomestic} from './domestic-appointments.mjs';
import {reservedMen} from './domestic-state.mjs';
import {addCityGold} from './talent-core.mjs';
import {activeBattles,isPlanning,syncResources} from './campaign-state.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {mapNode as city} from './road-network.mjs';
import {isLord} from './faction-lord.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {strategyTraits} from './officer-strategy.mjs';
import {CAREER_RULES} from './data/design/talent-loyalty.mjs';

function shared_transferOfficer(s,id,destination,{scheduled=false,cargo={gold:0,grain:0,manpower:0},relay=null,cycles=0,route:plannedRoute,checkOnly=false,faction=playerFaction(s)}={}){
  const resident=residentOfficer(s,id),c=city(s,destination),from=resident&&city(s,resident.location);
  if(!scheduled&&!isPlanning(s)||s.finished||!resident||resident.army||resident.faction!==faction||c?.owner!==faction)return '只能调任在城武将到友城';
  if(s.cities.some(c=>c.governor===id))return '请先解除太守任命';
  if(destination===from.id)return '请选择其它友城';
  if(activeBattles(s).some(r=>r.kind==='siege'&&[from.id,destination].includes(r.cityId)))return '围城期间不能调任或运输';
  cargo={gold:0,...cargo};
  if(!cargo||!['gold','grain','manpower'].every(k=>Number.isSafeInteger(cargo[k])&&cargo[k]>=0))return '携带物资须为非负整数';
  if(!isMainCity(c)&&cargo.gold)return '府只接收粮草与兵员';
  if(cargo.gold>from.gold||cargo.grain>from.grain||cargo.manpower>from.manpower-reservedMen(from))return '本城可用金、粮草或预备兵不足';
  const transport=isTransport({unit:resident.unit,destination,cargo}),routeFaction=transport?faction:null;
  const route=plannedRoute||findCampaignRoute(s,from.id,destination,routeFaction);if(!route)return '调任道路不通';
  if(plannedRoute&&!validMapRoute(s,from.id,destination,plannedRoute,routeFaction,transport?'trade':'military'))return '调任道路不连续或已失效';
  if(relay&&(!hasStrategicTrait(resident.unit,'relayCargo')||![from.id,destination].every(id=>id!==relay)||city(s,relay)?.owner!==faction||!(cargo.gold+cargo.grain+cargo.manpower)||!findCampaignRoute(s,from.id,relay,faction)||!findCampaignRoute(s,relay,destination,faction)))return '接力据点、转漕资格或道路无效';
  if(cycles&&(!hasStrategicTrait(resident.unit,'cycleCargo')||!Number.isInteger(cycles)||cycles<2||cycles>5||cargo.grain<=0||cargo.gold||cargo.manpower||resident.unit.troops||resident.unit.wounded))return '往返运输仅限无部队武将携带粮草，次数为2至5';
  if(relay&&plannedRoute&&!plannedRoute.includes(relay))return '所选运输道路未经过中转据点';
  if(resident.unit.scouting)return '该武将正在负责侦察，请先停止侦察';
  if(checkOnly)return null;
  admitCityWounded(from,[resident.unit]);
  cancelDomestic(s,id,'调任其他城池');
  let o=s.campaign.idle.find(o=>o.unit.id===id);
  if(!o){from.units=from.units.filter(u=>u.id!==id);o={unit:resident.unit,faction:resident.faction,location:from.id};s.campaign.idle.push(o);}
  o.transferOrigin=from.id;
  addCityGold(s,from,-cargo.gold);from.grain-=cargo.grain;from.manpower-=cargo.manpower;o.cargo={...cargo};o.destination=relay||destination;o.unit.homeCity=destination;if(relay)o.relayDestination=destination;if(cycles)o.convoyCycle={source:from.id,target:destination,batch:cargo.grain,remaining:cycles,leg:'out'};
  if(relay&&plannedRoute){const index=plannedRoute.indexOf(relay);o.relayRoute=plannedRoute.slice(index+1);startPersonnelJourney(s,o,plannedRoute.slice(0,index+1));}else startPersonnelJourney(s,o,plannedRoute);
  if(cycles&&plannedRoute)o.convoyCycle.route=[from.id,...plannedRoute];syncResources(s);return null;
}
export function governorDismissalLoss(s,c){
  const id=c?.governor;
  if(!id||isLord(s,id,c.owner))return 0;
  const {initiative}=strategyTraits(OFFICER_BY_ID[id]);
  return Math.min(s.campaign.domestic.loyalty[id]??85,Math.round(CAREER_RULES.governorLoss+(initiative-50)*.08));
}
function shared_appointGovernor(s,cityId,id,{faction=playerFaction(s),scheduled=false}={}){
  const c=city(s,cityId);if(s.finished||!scheduled&&(s.campaign.allAI||!isPlanning(s))||c?.owner!==faction)return '只能在筹划阶段任命';
  if(c.citySize==='small')return '府不设太守';
  if(c.governor&&c.governor!==id&&s.campaign.districts.some(d=>d.id===c.governor&&d.home===c.id))return '请先在人才名册的薪册收回都督职权';
  const officer=id?residentOfficer(s,id):null;
  if(id&&(!officer||officer.location!==cityId||officer.faction!==faction))return '太守必须仍在本城';
  if(officer?.unit.scouting)return '该武将正在负责侦察，请先停止侦察';
  if(id&&s.campaign.domestic.orders.some(q=>q.officerIds.includes(id)))return '该武将已有待执行命令';
  if(id)s.campaign.diplomacy.assignments=s.campaign.diplomacy.assignments.filter(a=>a.officerId!==id);
  if(c.governor!==(id||null)){
    const loss=governorDismissalLoss(s,c),loyal=s.campaign.domestic.loyalty;
    if(loss)loyal[c.governor]=(loyal[c.governor]??85)-loss;
    c.domestic.approvalGovernor=null;
  }
  c.governor=id||null;return null;
}
export function transferOfficer(...args){return runCoordinatedAction('transferOfficer',args,()=>shared_transferOfficer(...args));}
export function appointGovernor(...args){return runCoordinatedAction('appointGovernor',args,()=>shared_appointGovernor(...args));}
