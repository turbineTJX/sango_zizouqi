import {remainingDaysText} from './number-rules.mjs';
import {banditIntelligence} from './bandit-state.mjs';
import {administrationKnown,cityInformation} from './information-display.mjs';
import {playerFaction} from './player-faction.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {scoutAssignment,scoutStatus} from './scouting-state.mjs';
import {mapNode} from './road-network.mjs';
import {MOVEMENT_RULES} from './data/design/movement-rules.mjs';
import {missionStatus} from './officer-missions.mjs';
import {roadCost,marchItinerary,remainingMarchDays} from './strategic-movement.mjs';
import {isTransport,currentPersonnelSpeed,remainingPersonnelDays} from './personnel-movement.mjs';
import {isDeploying} from './engine.mjs';
import {armyBattle,roadLength} from './strategic-campaign.mjs';
import {currentDomesticWork,strategicOrderLabel} from './strategic-orders.mjs';
import {domesticWaitingStatus} from './domestic-staffing.mjs';
import {constructionProjectStatus} from './domestic-feedback.mjs';
import {DIPLOMACY_GOALS,DIPLOMACY_DIRECTIONS,DIPLOMACY_RULES} from './data/design/diplomacy-rules.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
const days=v=>remainingDaysText(v)+' 天';
const town=(s,id)=>mapNode(s,id)?.name||'位置未确认';
const route=(s,t)=>`${town(s,t.from)} → ${town(s,t.to)}（途中）`;
export function personnelPosition(o,place){
 const next=o.journey?.blocked?(o.journey.progress>0?o.journey.route[0]:null):o.destination;
 return next&&next!==o.location?`${place(o.location)} → ${place(next)}`:place(o.location);
}
const battleLabel=r=>r.awaiting?'遭遇敌军，等待指挥决定':isDeploying(r.battle)?'战前布阵':r.control==='manual'?'交战中 · 亲自指挥':'交战中 · 委托作战';
export function armyDestinationLabel(s,a){
 const camp=a.faction===playerFaction(s)&&a.banditTarget&&banditIntelligence(s,a.banditTarget)?.data;
 if(camp&&camp.nodeId===a.target)return camp.name+(camp.clearedDay===null?'':'（已平定）');
 return town(s,a.target);
}
function marchDays(s,a){
 return (a.travel?remainingMarchDays(s,a):0)+marchItinerary(s,a.travel?.to||a.location,a.travel?a.route.slice(1):a.route,a,a.roadPolicy).days;
}
export function marchSummary(s,a){
 if(a.faction!==playerFaction(s)||!a.target)return '';
 const order=(a.banditTarget?'讨伐':'前往')+armyDestinationLabel(s,a);
 if(armyBattle(s,a.id))return a.route.length?'交战中 · 原令'+order:'';
 const next=a.travel?.to||a.route[0],days=marchDays(s,a),rest=a.cooldownDay-s.campaign.day;
 return [rest>0?'休整 '+rest+' 天后'+order:order,next&&next!==a.target?'途经'+town(s,next):'',!next?'本地出击':Number.isFinite(days)?(rest>0?'行军约 ':'约 ')+remainingDaysText(days)+' 天':'道路不通'].filter(Boolean).join(' · ');
}
function armyStatus(s,a){
 const battle=armyBattle(s,a.id),waiting=s.campaign.domestic.orders.find(q=>q.kind==='march'&&q.armyId===a.id),rest=Math.max(0,a.cooldownDay-s.campaign.day);
 const waitingForShips=!a.travel&&a.route.length&&a.task==='缺少船只，等待整备'&&a.units.some(u=>u.troops>0&&!u.equipment?.ship);
 const result=[['位置',battle?.kind==='siege'?town(s,battle.cityId):a.travel?route(s,a.travel):town(s,a.location)],['动向',battle?battleLabel(battle):waiting?'待执行':rest?'战后休整':waitingForShips?a.task:a.travel&&a.task==='行军中'||a.route.length&&(a.travel||s.junctions?.some(n=>n.id===a.location))?'沿道路行军':a.route.length?'待出发':'驻扎待命']];
 if(battle)result.push(['战场',battle.name],['交战时间',`${s.campaign.day-battle.startedDay+1} 天`]);
 if(a.travel&&!battle){const length=roadLength(s,a.travel.from,a.travel.to);result.push(['路段进度',`${Math.min(100,Math.max(0,Math.round(a.travel.progress/length*100)))}%`]);}
 if(a.route.length&&!battle&&!waiting){
  const remaining=marchDays(s,a);
  result.push(['剩余行程',Number.isFinite(remaining)?`约 ${remaining} 天（按当前速度，不含停留）`:'当前无法通行']);
 }
 if(rest&&!battle)result.push(['休整剩余',days(rest)]);
 if(a.target)result.push(['行军目的地',armyDestinationLabel(s,a)]);
 if(waiting)result.push(['等待命令',strategicOrderLabel(s,waiting)]);
 return result;
}
export const factionBattles=(s,id)=>s.campaign.battles.filter(b=>!b.settled&&b.battle.sides.some(side=>side.faction===id));
// Derived live status, kept separate from static attributes and safe for read-only consumers.
export function campaignCurrentStatus(s,type,entry,index){
 if(type==='army')return armyStatus(s,entry);
 if(type==='unit'||type==='officer'){
  const r=entry,id=r.unit.id,work=currentDomesticWork(s,id),assignment=s.campaign.domestic.assignments.find(a=>a.officerId===id),order=s.campaign.domestic.orders.find(q=>q.officerIds.includes(id));
  const scout=scoutAssignment(s,id);if(scout)return [['动向','在城负责侦察'],['位置',town(s,scout.homeCity)],['侦察终点',town(s,scout.targetCity)],['斥候',scoutStatus(scout)],['斥候位置',town(s,scout.location)+(scout.route.length?' → '+town(s,scout.route[0]):'')],['工作状态',scout.paused?'暂停':'办理中']];
  if(r.personFate){const p=r.personFate;return [['动向',p.status==='DEAD'?(p.fate.reason.endsWith('处决')?'已处决':'已战死'):p.custody?'被俘，押送途中':p.diplomaticLock?'被俘，等待外交交接':'被俘，等待赎回或释放'],['位置',town(s,p.cityId)+(p.custody?' → '+town(s,p.custody.route[0]):'')],['事由',p.fate.reason],['发生日期',campaignDate(s,{day:p.fate.day})]];}
  if(r.unit.mission){const m=r.unit.mission,p=m.type==='diplomacy'&&[...s.campaign.diplomacy.proposals,...s.campaign.diplomacy.contracts].find(p=>p.id===m.projectId),speed=m.captiveId?DIPLOMACY_RULES.captiveSpeed:m.cargo?DIPLOMACY_RULES.cargoSpeed:DIPLOMACY_RULES.lightSpeed;return [...(type==='unit'&&r.stationedCity?[['部队驻地',town(s,r.stationedCity)]]:[]),[type==='unit'?'主将动向':'动向',missionStatus(m)],[type==='unit'?'主将位置':'位置',town(s,m.location)+(m.route.length?' → '+town(s,m.route[0]):'')],['派出城',town(s,m.homeCity)],['目的地',town(s,m.targetCity)],['当前事务',p?DIPLOMACY_GOALS[p.goal]:work?.title||'返城'],...(!p&&m.phase==='work'?[['当地办理剩余',days(work?.remaining??0)]]:[]),...(m.cargo?[['押运物资',`${m.cargo.amount}${m.cargo.kind==='grain'?'粮':'预备兵'}`]]:[]),['每日行动力',String(speed)],['路段进度',m.route.length?Math.floor(m.progress/roadCost(s,m.location,m.route[0])*100)+'%':'已抵达']];}
  const siege=s.campaign.battles.find(b=>!b.settled&&b.kind==='siege'&&b.cityId===r.city);
  const result=r.army?armyStatus(s,r.army):[
   ['位置',r.returning?'返城安排中':r.idle?.destination?personnelPosition(r.idle,id=>town(s,id)):town(s,r.city)],
   ['动向',r.returning?'待返城':r.idle?.retreating?(r.idle.journey?.blocked||'撤离途中'):r.idle?.destination?(r.idle.journey?.blocked||(isTransport(r.idle)?'运输途中':r.idle.movementReason||'调任途中')):siege?'据点被围 · 内政暂停':work?work.paused?'内政事务暂停':'办理内政事务':order?'待执行':assignment?domesticWaitingStatus(assignment.waiting):s.cities.some(c=>c.governor===id)?'驻城任太守':r.prepared?'驻城备战':!administrationKnown(s,r.faction)?'在城':'驻城待命']]
  ;
  if(r.idle?.destination){
   const o=r.idle;
   if(o.location!==o.destination)result.push([o.journey?.blocked?'原定目的地':r.returning?'返城目的地':isTransport(o)?'运输目的地':'调任目的地',town(s,o.destination)]);
   if(!o.journey?.blocked)result.push([isTransport(o)?'预计抵达':'调任 / 返城剩余',days(remainingPersonnelDays(s,o))]);
  }
  if(r.idle?.destination||r.idle?.retreating){const o=r.idle;result.push(['每日行动力',String(currentPersonnelSpeed(s,o))],['行军方式',o.retreating?'撤离队':isTransport(o)?'运输队':'轻装行军']);if(o.journey?.route.length)result.push(['当前路段',town(s,o.location)+' → '+town(s,o.journey.route[0])]);if(isTransport(o))result.push(['运输物资',`金 ${o.cargo?.gold||0} · 粮草 ${o.cargo?.grain||0} · 预备兵 ${o.cargo?.manpower||0}`],['随行部队',`${o.unit.troops} 人 · 伤兵 ${o.unit.wounded} 人`]);}
  if(work)result.push(['内政事务',`${work.title}${work.target?' · '+work.target:''}`],['事务剩余',days(work.remaining)+(work.paused||siege?' · 暂停':'')]);
  const source=work&&s.cities.find(c=>c.id===work.cityId);
  if(work&&source?.project?.actionId===work.actionId&&source.owner===playerFaction(s)){
   const project=constructionProjectStatus(s,source);
   result.push(['工地',town(s,source.project.siteId||source.id)],['工程状态',project.label]);
  }
  const diplomatic=diplomaticAssignment(s,id);if(diplomatic&&administrationKnown(s,r.faction))result.push(['外交任职',DIPLOMACY_DIRECTIONS[diplomatic.direction].name+' · '+diplomatic.waiting]);
  if(order&&!result.some(([label])=>label==='等待命令'))result.push(['等待命令',strategicOrderLabel(s,order)],['执行时机','事务完成后']);
  const battle=r.army&&armyBattle(s,r.army.id),unit=battle?.battle.sides.flatMap(side=>side.units).find(u=>u.id===id&&u.armyId===r.army.id);
  if(r.army&&r.unit.troops===0&&!unit)result.push(['人员状态','随军待整编'],['参战资格','无现役兵，不可参战']);
  if(unit)result.push(['战场状态',({active:'在场',reserve:'预备队',defeated:'已溃败',withdrawn:'已撤离'})[unit.status]||unit.status],['行动',unit.action||'等待行动'],['战场兵力',String(Math.round(unit.hp))],['战意',String(Math.round(unit.intent))]);
  return result;
 }
 if(type==='city'){
  const hiddenAdministration=!administrationKnown(s,entry.owner);
  const siege=s.campaign.battles.find(b=>!b.settled&&b.kind==='siege'&&b.cityId===entry.id);
  const result=[['位置',entry.province||'—']];
  if(siege){
   const phase=siege.awaiting?'待指挥':isDeploying(siege.battle)?'布阵中':siege.control==='manual'?'亲自指挥':'委托';
   result.push(['被围',siege.name],['战况',phase]);
  }
  if(hiddenAdministration)result.push(['城务','未知']);
  else{
   const jobs=s.campaign.domestic.assignments.filter(a=>a.cityId===entry.id&&a.action).length;
   const orders=s.campaign.domestic.orders.filter(q=>q.cityId===entry.id).length;
   if(jobs)result.push(['在办',jobs+' 项','武将与内政']);
   if(orders)result.push(['待执行',orders+' 项']);
  }
  return result;
 }
 const cities=index.city.filter(c=>c.owner===entry.id&&cityInformation(s,c.id).state!=='unknown'),battles=factionBattles(s,entry.id);
 const result=[];
 if(battles.length)result.push(['战事',battles.length+' 场','城池与军团']);
 if(!administrationKnown(s,entry.id))result.push(['内政','未知'],['调任','未知']);
 else{
  const jobs=s.campaign.domestic.assignments.filter(a=>a.action&&cities.some(c=>c.id===a.cityId)).length;
  const transfers=index.officer.filter(r=>r.faction===entry.id&&r.idle?.destination).length;
  if(jobs)result.push(['在办',jobs+' 项']);
  if(transfers)result.push(['调任',transfers+' 人']);
 }
 return result;
}
