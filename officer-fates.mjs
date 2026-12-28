import {treasureFate} from './treasures.mjs';
import {mapNode} from './road-network.mjs';
import {appendActivityNode} from './activity-nodes.mjs';
import {officerActivities} from './officer-activity.mjs';
import {playerFaction} from './player-faction.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {log} from './game-log.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {isPlanning} from './campaign-state.mjs';
import {roadCost,roadDistance} from './strategic-movement.mjs';
import {startPersonnelJourney} from './personnel-journey.mjs';
import {cancelDomestic} from './domestic-appointments.mjs';
import {factionFundingCity} from './city-resources.mjs';
import {addCityGold,factionLord,servingPeople} from './talent-core.mjs';
import {OFFICER_FATE_RULES} from './data/design/officer-fate-rules.mjs';
import {factionHasMainCity} from './city-classification.mjs';

const town=mapNode;
export function personnelEvent(s,id,type,unit,text,context=null){
 if(s.campaign.personnelEvents.some(e=>e.id===id))return;
 s.campaign.personnelEvents.unshift({id,day:s.campaign.day,type,officerId:unit.id,text});s.campaign.personnelEvents.length=Math.min(100,s.campaign.personnelEvents.length);log(s,text,'war');
 const at=context||officerActivities(s).get(unit.id);
 appendActivityNode(s,{sourceId:'personnel:'+id,category:'personnel',phase:type,faction:at?.faction,officerId:unit.id,cityId:at?.siteId||at?.location||null,text,result:context?.edge?{edge:context.edge}:{}});
}
export function fateRoll(s,key){let h=s.seed>>>0;for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;h^=h>>>16;h=Math.imul(h,0x45d9f3b)>>>0;return h/4294967296;}
export function removeOfficer(s,id){
 cancelDomestic(s,id,'人员离队');
 for(const c of s.cities){c.units=c.units.filter(u=>u.id!==id);if(c.governor===id){c.governor=null;c.domestic.approvalGovernor=null;}}
 for(const a of s.armies){a.units=a.units.filter(u=>u.id!==id);for(const role of ['leader','advisor'])if(a[role]===id)a[role]=s.campaign.battles.some(r=>!r.settled&&r.armyIds.includes(a.id))?null:a.units.find(u=>u.troops>0)?.id||a.units[0]?.id||null;}
 s.campaign.idle=s.campaign.idle.filter(o=>o.unit.id!==id);
 s.campaign.domestic.people=s.campaign.domestic.people.filter(p=>p.id!==id);
}
export function officerReturnCity(s,unit,faction){
 if(!factionHasMainCity(s,faction))return null;
 const cities=s.cities.filter(c=>c.owner===faction),owned=id=>cities.find(c=>c.id===id);
 const home=owned(unit.homeCity);if(home)return home;
 const lord=servingPeople(s).get(factionLord(s,faction));
 // When the ruler is away, use their actual base or recorded seat, never a
 // nearest-city search. A surviving faction always keeps a temporary seat.
 return owned(lord&&!lord.destination&&!lord.unit.mission&&!lord.army?.travel?lord.location:null)||owned(lord?.unit.homeCity)||owned(s.campaign.diplomacy?.contacts?.[faction])||cities[0]||null;
}
export function sendOfficerHome(s,unit,faction,location,{edge=null,reason='返城',transferOrigin}={}){
 delete unit.mission;
 const destination=officerReturnCity(s,unit,faction);
 if(!destination){
  const history=s.campaign.talent.records[unit.id].defeatHistory,defeat=s.campaign.talent.defeats[faction];
  if(defeat&&!history.some(h=>h.eventId===defeat.eventId))history.push({...defeat});
  unit.troops=0;unit.wounded=0;s.campaign.domestic.people.push({id:unit.id,unit,cityId:location,status:'FREE',debutDay:s.campaign.day,travel:null});const r=s.campaign.talent.records[unit.id];r.phase='WAIT';r.phaseUntilDay=s.campaign.day+OFFICER_FATE_RULES.noHomeWaitDays;r.hardWaitUntilDay=r.phaseUntilDay;return null;}
 const options=[];
 for(const end of edge?[edge.from,edge.to]:[location]){
  const route=findCampaignRoute(s,end,destination.id);if(!route)continue;
  let from=end,cost=0;for(const to of route){cost+=roadCost(s,from,to);from=to;}
  if(edge)cost+=roadCost(s,edge.from,edge.to)*(end===edge.from?edge.fraction:1-edge.fraction);
  options.push({end,route,cost});
 }
 options.sort((a,b)=>a.cost-b.cost||a.end.localeCompare(b.end));
 const best=options[0],o={unit,faction,location,destination:destination.id,remainingDays:1,movementReason:reason,returningHome:true};
 if(transferOrigin)o.transferOrigin=transferOrigin;
 startPersonnelJourney(s,o,best?.route||[]);
 if(!best)o.journey.blocked='返城道路不通';
 if(best&&edge){const forward=best.end===edge.to,from=forward?edge.from:edge.to,to=best.end,progress=roadCost(s,from,to)*(forward?edge.fraction:1-edge.fraction);o.location=from;o.journey={route:[to,...best.route],progress,blocked:''};if(progress>=roadCost(s,from,to)){o.location=to;o.journey.route.shift();o.journey.progress=0;}o.remainingDays=Math.max(1,Math.ceil(best.cost/70));}
 s.campaign.idle.push(o);return o;
}
export function cityCaptureContext(s,faction){return factionHasMainCity(s,faction)?'siege':'elimination';}
export function officerLossResult(roll,enemy,context='field'){
 const chance=OFFICER_FATE_RULES.captureChance[context];
 if(chance===undefined)throw Error('未知战后俘虏情境');
 return roll<OFFICER_FATE_RULES.deathChance?'DEAD':enemy&&roll<OFFICER_FATE_RULES.deathChance+chance?'CAPTIVE':'ESCAPED';
}
function prisonJourney(s,captor,location,edge){
 const cityId=edge?(edge.fraction>=1?edge.to:edge.from):location;
 const onRoad=edge&&edge.fraction>0&&edge.fraction<1;
 const start=onRoad?edge.to:cityId,origin=town(s,cityId);
 const distance=c=>Math.hypot(c.x-origin.x,c.y-origin.y);
 const prisons=s.cities.filter(c=>c.owner===captor).sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id));
 for(const prison of prisons){
  const path=findCampaignRoute(s,start,prison.id);
  if(!path)continue;
  const route=onRoad?[edge.to,...path]:[...path];
  if(!route.length)return {cityId};
  return {cityId,custody:{destination:prison.id,route,progress:onRoad?roadCost(s,cityId,edge.to)*edge.fraction:0}};
 }
 return null;
}
export function resolveOfficerLoss(s,{unit,faction,location,enemy,eventId,edge=null,reason='部队全歼',survivingArmy=null,context='field',transferOrigin}){
 if(s.campaign.personnelEvents.some(e=>e.id===eventId))return null;
 const roll=fateRoll(s,eventId);let result=officerLossResult(roll,enemy,context);
 const journey=result==='CAPTIVE'?prisonJourney(s,enemy,location,edge):null;
 if(result==='CAPTIVE'&&!journey)result='ESCAPED';
 treasureFate(s,unit.id,result,location);
 removeOfficer(s,unit.id);delete unit.mission;unit.troops=0;
 if(context==='transport'||result!=='ESCAPED')unit.wounded=0;
 let escapedHome=null;
 if(result==='ESCAPED')escapedHome=sendOfficerHome(s,unit,faction,location,{edge,reason:'败军脱身返城',transferOrigin});
 else {
  const prisoner={id:unit.id,unit,cityId:location,status:result,debutDay:s.campaign.day,travel:null,fate:{originalFaction:faction,captor:result==='CAPTIVE'?enemy:null,eventId,day:s.campaign.day,reason}};
  if(result==='CAPTIVE'&&transferOrigin)prisoner.fate.transferOrigin=transferOrigin;
  if(journey)Object.assign(prisoner,journey);
  s.campaign.domestic.people.push(prisoner);
  if(factionLord(s,faction)===unit.id&&factionHasMainCity(s,faction)){
   s.campaign.court.losses[faction]={id:unit.id,eventId};
  }
 }
 personnelEvent(s,eventId,result,unit,`${unit.name}${reason}：${result==='DEAD'?'战死':result==='CAPTIVE'?`被${FACTIONS[enemy].name}俘获`:escapedHome?`脱身，正沿道路返回${town(s,escapedHome.destination).name}`:'脱身，但已无可归城池，转为在野'}。`,{faction,siteId:location});return result;
}
function encounterPlace(s,location,edge){
 if(!edge||edge.fraction<=0)return town(s,location).name;
 if(edge.fraction>=1)return town(s,edge.to).name;
 return `${town(s,edge.from).name}至${town(s,edge.to).name}途中（${Math.round(edge.fraction*100)}%）`;
}
export function interceptCaptive(s,p,captor,edge,eventId){
 delete p.diplomaticLock;
 delete p.diplomaticEscort;
 delete p.custody;
 const location=edge.fraction>=1?edge.to:edge.from;
 const rescued=captor===p.fate.originalFaction;
 const journey=rescued?null:prisonJourney(s,captor,location,edge);
 if(!journey){
  returnReleasedCaptive(s,p,location,edge,{cause:rescued?`被${FACTIONS[captor].name}军救出`:'在押送中脱身'});
  return;
 }
 Object.assign(p,journey);
 Object.assign(p.fate,{captor,eventId,day:s.campaign.day,reason:'外交押送途中被截获'});
 const place=encounterPlace(s,location,edge);
 personnelEvent(s,eventId,'CAPTIVE',p.unit,`${p.unit.name}在${place}被${FACTIONS[captor].name}军截获，${p.custody?'押往'+town(s,p.custody.destination).name:'就地关押'}。`,{faction:p.fate.originalFaction,siteId:location,edge});
}
export const royalCaptive=(s,p)=>s.campaign.court?.losses[p.fate.originalFaction]?.id===p.id;
export function executeCaptive(s,p){
 if(p.status!=='CAPTIVE'||p.diplomaticLock||p.diplomaticEscort)throw Error('拘押状态已变');
 const {originalFaction,captor,eventId}=p.fate;
 treasureFate(s,p.id,'DEAD',p.cityId);
 p.status='DEAD';delete p.custody;
 p.fate={originalFaction,captor:null,eventId,day:s.campaign.day,reason:'被'+FACTIONS[captor].name+'处决'};
 personnelEvent(s,eventId+':execution','DEAD',p.unit,p.unit.name+p.fate.reason+'。',{faction:originalFaction,siteId:p.cityId});
}
export function settleRoyalCaptive(s,p,choice,{funded,cost,payers,prison}){
 if(p?.status!=='CAPTIVE'||!royalCaptive(s,p)||p.diplomaticLock)return '君主已不在押';
 if(choice==='execute'){executeCaptive(s,p);return null;}
 if(!funded)return '可用赎金不足';
 let left=cost;
 for(const c of payers){
  const paid=Math.min(c.gold,left);addCityGold(s,c,-paid);left-=paid;
  if(!left)break;
 }
 addCityGold(s,prison,cost);
 const t=p.custody;
 const edge=t?.route.length?{from:p.cityId,to:t.route[0],fraction:t.progress/roadCost(s,p.cityId,t.route[0])}:null;
 returnReleasedCaptive(s,p,p.cityId,edge,{ransom:true,cause:'以 '+cost+' 金获赎'});
 return null;
}
export const ransomCost=p=>OFFICER_FATE_RULES.ransom.base+OFFICER_FATE_RULES.ransom.perHighestStat*Math.max(p.unit.leadership,p.unit.force,p.unit.intellect);
export function releaseCaptive(s,id,{ransom=false,automatic=false,diplomatic=false,faction=playerFaction(s),scheduled=false}={}){
 const p=s.campaign.domestic.people.find(p=>p.id===id&&p.status==='CAPTIVE'&&p.fate);
 if(!p)return '该武将不在被俘状态';
 if(royalCaptive(s,p))return '请先处理君主赎回';
 if(p.diplomaticLock&&!diplomatic)return '该武将正在外交交接，须按已批准方案办理';
 if(p.custody&&!automatic)return '正在押送，抵达后可办理赎回或释放';
 const f=p.fate.originalFaction;
 if(!automatic&&(!scheduled&&(s.campaign.allAI||!isPlanning(s))||s.finished||!(ransom?f===faction:p.fate.captor===faction)))return '只能在筹划阶段处置相关俘虏';
 if(ransom){const cost=ransomCost(p);const home=factionFundingCity(s,f),captor=town(s,p.cityId);if(!home)return '已无可返回的己方城池';if(home.gold<cost)return '付款城市赎金不足';if(captor?.owner!==p.fate.captor)return '关押城市已失守';addCityGold(s,home,-cost);addCityGold(s,captor,cost);}
 const edge=p.custody?.route.length?{from:p.cityId,to:p.custody.route[0],fraction:p.custody.progress/roadCost(s,p.cityId,p.custody.route[0])}:null;
 returnReleasedCaptive(s,p,p.cityId,edge,{ransom});
 return null;
}
function returnReleasedCaptive(s,p,location,edge,{ransom=false,cause=ransom?'已付赎金获释':'获释'}){
 s.campaign.domestic.people=s.campaign.domestic.people.filter(x=>x!==p);
 const faction=p.fate.originalFaction;
 const returning=sendOfficerHome(s,p.unit,faction,location,{edge,reason:ransom?'赎回返城':'获释返城',transferOrigin:p.fate.transferOrigin});
 treasureFate(s,p.unit.id,'RELEASE',location);
 const place=encounterPlace(s,location,edge);
 personnelEvent(s,`${p.fate.eventId}:release`,ransom?'RANSOM':'RELEASE',p.unit,`${p.unit.name}${cause}，${returning?'从'+place+'出发返城':'在'+place+'转为在野'}。`,{faction,siteId:location,edge});
}
export function updateCaptives(s){
 for(const p of [...s.campaign.domestic.people].filter(p=>p.status==='CAPTIVE'&&p.fate)){
  if(p.diplomaticEscort||royalCaptive(s,p))continue;
  if(p.custody){const t=p.custody;if(town(s,t.destination).owner!==p.fate.captor){delete p.diplomaticLock;releaseCaptive(s,p.id,{automatic:true});continue;}let budget=50;while(t.route.length&&budget>0){const to=t.route[0],cost=roadCost(s,p.cityId,to),used=Math.min(budget,cost-t.progress);t.progress+=used;budget-=used;if(t.progress>=cost){p.cityId=to;t.route.shift();t.progress=0;}}if(!t.route.length)delete p.custody;continue;}
  if(town(s,p.cityId).owner!==p.fate.captor){delete p.diplomaticLock;releaseCaptive(s,p.id,{automatic:true});}
  else if(!s.campaign.diplomacy&&p.fate.originalFaction!==playerFaction(s)&&s.campaign.day-p.fate.day>=3)releaseCaptive(s,p.id,{ransom:true,automatic:true});
 }
}
export function roadEdgeForArmy(s,a){return a.travel?{from:a.travel.from,to:a.travel.to,fraction:a.travel.progress/roadDistance(s,a.travel.from,a.travel.to)}:null;}
export function displaceCityOfficers(s,cityId,oldFaction,eventId){
 const c=town(s,cityId);if(c.owner===oldFaction)return;
 const people=[...s.campaign.idle.filter(o=>o.faction===oldFaction&&o.location===cityId&&!o.destination&&!o.retreating&&!o.unit.mission).map(o=>o.unit),...c.units.filter(u=>!u.mission)];
 for(const unit of people)resolveOfficerLoss(s,{unit,faction:oldFaction,location:cityId,enemy:c.owner,eventId:eventId+':resident:'+unit.id,reason:'城池失守',context:cityCaptureContext(s,oldFaction)});
}
