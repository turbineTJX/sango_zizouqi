import {metricLabel,factionFlag} from './visual-metrics.mjs';
import {cityLeadUse} from './technology-opportunities.mjs';
import {orderWarning} from './strategic-order-view.mjs';
import {TECHS} from './city-technology.mjs';
import {linkedBenefit,localOpportunities,scoutOpportunities,scoutVisits,opportunityEnd,opportunityName,opportunityBenefit,opportunityUse,freshScoutSite} from './city-opportunities.mjs';
import {scoutMethodName,scoutMethod} from './appointment-methods.mjs';
import {routeDetailLink,listDetail} from './ui-detail-table.mjs';
import {assignmentField} from './assignment-picker.mjs';
import {mapTargetField} from './map-target-picker.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {gateDurability} from './building-durability.mjs';
import {reportedCityMilitary} from './city-military.mjs';
import {isMainCity} from './city-classification.mjs';
import {mapNode,nodeKindName} from './map-node-data.mjs';
import {scoutCandidates,scoutTargets,scoutRoute,scoutAssignments,scoutSightRange,scoutJourney} from './scouting.mjs';
import {scoutOperator,scoutStatus,scoutPreviewRoute} from './scouting-state.mjs';
import {scoutOrigins,scoutDestinations,scoutOfficers} from './scouting-options.mjs';
import {icon} from './ui-icons.mjs';
import {isCampaignPlanning,nextCampaignPlanningDay} from './ai-turn.mjs';
import {NATIONAL_FACTIONS as FACTIONS} from './national-scenarios.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {playerFaction} from './player-faction.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=v=>Number.isFinite(v)?Math.floor(v).toLocaleString('zh-CN'):'—';
export function scoutSelection(s,selection={}){
 const faction=playerFaction(s),cities=s.cities.filter(c=>c.owner===faction),city=cities.find(c=>c.id===selection.city);
 const candidates=city?scoutCandidates(s,city.id,playerFaction(s),{reassign:true}):[],officer=candidates.find(o=>o.unit.id===selection.officer);
 const targets=officer?scoutTargets(s,city.id):[],target=targets.find(n=>n.id===selection.target);
 const route=target?scoutPreviewRoute(s,city.id,target.id,selection):null;
 return {cities,city,candidates,officer,targets,target,route};
}
// A post or road stop can be extended. A main city can only end a scouting trip, so a
// subsequent road stop goes before it. Never silently discard a chosen stop.
export function scoutPointPlan(s,draft,{city,target,route,targets},id){
 const point=targets.find(n=>n.id===id);
 if(!point||route?.includes(id))return null;
 if(!target||isMainCity(target)&&isMainCity(point))return {target:id,route:null,waypoints:[]};
 const end=isMainCity(target)?target.id:id;
 const waypoints=[...(draft.waypoints||[]),isMainCity(target)?id:target.id];
 const path=scoutRoute(s,city.id,end,waypoints);
 return path?{target:end,route:path,waypoints}:null;
}
export function changeScoutRoute(draft,next){
 const {target,route,waypoints,routeHistory=[]}=draft;
 draft.routeHistory=[...routeHistory,{target,route,waypoints}];
 Object.assign(draft,next);
}
export function undoScoutRoute(draft){
 const history=draft.routeHistory;
 if(history?.length)Object.assign(draft,history.at(-1),{routeHistory:history.slice(0,-1)});
}
export function scoutRouteControls(draft){
 if(!draft.target&&!draft.routeHistory?.length)return '';
 return `<div class="scout-route-tools">
  ${draft.routeHistory?.length?'<button class="button secondary" data-action="scout-undo">撤销</button>':''}
  ${draft.route?'<button class="button secondary" data-action="route-reset">重置路线</button>':''}
  ${draft.target?'<button class="button secondary" data-action="scout-reselect">重选终点</button>':''}
 </div>`;
}
export function scoutDetours(s,draft,selected){
 const {city,target,targets,route}=selected;
 if(!isMainCity(target)||!route)return '';
 const options=[];
 for(const n of targets){
  if(isMainCity(n))continue;
  const plan=scoutPointPlan(s,draft,selected,n.id);
  if(!plan)continue;
  const trip=scoutJourney(s,city.id,plan.route);
  options.push(`<button type="button" class="button secondary" data-action="scout-via" data-id="${esc(n.id)}"><span>途经${esc(n.name)}</span><span>${trip.days}天</span><span>${trip.gold}金</span></button>`);
 }
 return options.length?`<div class="scout-detours" role="group" aria-label="可选途经地">${options.join('')}</div>`:'';
}
function scoutShortlist(s,{city,officer,targets,candidates}){
 const option=(field,item,body)=>`<button type="button" class="scout-option" data-action="scout-choose" data-field="${field}" data-id="${esc(item.id)}">${body}${icon('chevron')}</button>`;
 const group=(title,rows)=>rows.length?`<section class="scout-options"><h3>${title}</h3>${rows.join('')}</section>`:'';
 if(!city)return group('从哪里出发',scoutOrigins(s).map(({city,idle,target,days,gold})=>
  option('city',city,`<span><b>${esc(city.name)}</b><span>${idle?`<span class="idle-mark" title="可派侦察">${icon('people')}${idle}</span>`:'需改任'}</span></span><span><span>可探${esc(target.name)}</span><span class="scout-quote"><span>${days}天</span><span>${gold}金</span></span></span>`)));
 if(!officer){
  if(!candidates.length)return '';
  const idle=scoutOfficers(s,city);
  if(!idle.length)return '<p class="order-risk" role="status">本城诸将皆已受命。点“执行人”可改派。</p>';
  return group('可派人选',idle.map(u=>{
   const visits=scoutVisits(u),benefits=scoutOpportunities(u).map(o=>o.kind==='market'?'商路加快开市':'图志推进研制');
   if(visits)benefits.push('入城访贤最多'+visits+'人');
   return option('officer',u,`<span class="scout-face" data-art-portrait="${esc(u.id)}" data-art-scene="roster" aria-hidden="true"><span>${esc(u.name.slice(-1))}</span></span><span><b>${esc(u.name)}</b><span>智力 ${u.intellect}</span></span><span>${benefits.map(b=>'<span>'+esc(b)+'</span>').join('')}</span>`);
  }));
 }
 return group('可选去处',scoutDestinations(s,city,targets).map(({target,unknown,fresh,thisTurn,days,gold})=>{
  const use=unknown?'探明守军':!fresh?'更新情报':target.units&&scoutVisits(officer.unit)?'入城访贤':thisTurn?'本旬可达':nodeKindName(target);
  return option('target',target,`<span><b>${esc(target.name)}</b><span>${esc(use)}</span></span><span class="scout-quote"><span>${days}天</span><span>${gold}金</span></span>`);
 }));
}
export function scoutingMarkup(s,selection={},mapMarkup='',selected=scoutSelection(s,selection)){
 const {city,candidates,officer,target,route}=selected,range=officer?scoutSightRange(officer.unit):null,tasks=scoutAssignments(s).filter(t=>t.faction===playerFaction(s));
 const trip=route&&scoutJourney(s,city.id,route),besieged=city&&s.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===city.id),allowed=s.campaign.phase==='planning'&&!s.finished&&!besieged&&officer&&trip&&city.gold>=trip.gold;
 const fields=`<div class="scout-fields">${assignmentField('scout-city','派出城市',city?.name,{kind:'scout-city',selection:city?.id})}${assignmentField('scout-officer','执行人',officer?.unit.name,{kind:'scout-officer',disabled:!city,selection:officer?.unit.id})}<div class="scout-endpoint">${assignmentField('scout-target','终点',target?.name,{kind:'scout-target',disabled:!officer,selection:target?.id})}${mapTargetField('scout-target','地图选点',{disabled:!officer})}</div></div>${city&&!candidates.length?'<p role="status">本城暂无可执行侦察的武将</p>':''}`;
 const itinerary=route?.length?routeDetailLink([city.id,...route].map(id=>mapNode(s,id).name)):'';
 const canRecall=isCampaignPlanning(s)&&!s.campaign.allAI;
 const missions=tasks.map(t=>{
  const o=scoutOperator(s,t),remaining=scoutJourney(s,t.location,t.route,t.progress);
  const facts=[['派出',mapNode(s,t.homeCity).name],['终点',mapNode(s,t.targetCity).name],['剩余',(remaining?.days??0)+'天'],['已付',t.paidGold+'金']];
  const contacts=t.contacts.map(c=>`<p><b>${esc(c.name)}</b><time>${campaignDate(s,{day:c.report.day})}</time><button class="personnel-name" data-action="scout-report" data-task="${t.id}" data-key="${esc(c.key)}">查看</button></p>`).join('');
  return `<article><b>${esc(o?.unit.name)}</b><b>${esc(scoutStatus(t))}</b><button class="button secondary" data-action="scout-recall" data-officer="${esc(t.officerId)}" ${canRecall?'':'disabled'}>停止</button><dl>${facts.map(([k,v])=>`<div><dt>${k==='已付'?metricLabel('金',k):metricLabel(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><details class="scout-contact-list"><summary>情报 ${t.contacts.length}</summary>${contacts||'<p>暂无情报</p>'}</details></article>`;
 }).join('');
 const readiness=stateMessage();
 function stateMessage(){
  if(s.finished)return '本局已结束';
  if(s.campaign.phase!=='planning'){const nextDay=nextCampaignPlanningDay(s.campaign.day);return `当前为执行阶段；请在${campaignDate(s,{day:nextDay})}新旬筹划时派遣或停止侦察`;}
  if(besieged)return '围城中，无法派遣';
  if(!city)return '请选择派出城市';
  if(!officer)return candidates.length?'请选择执行人':'本城暂无可用武将';
  if(!target)return '请选择侦察终点';
  if(!route?.length)return '当前路线不可达';
  if(city.gold<trip.gold)return `本城金不足，还差 ${number(trip.gold-city.gold)} 金`;
  return '';
 }
 let finding='',outlook='';
 if(officer&&target&&trip){
  const arrival=s.campaign.day+trip.days-1,visits=target.units&&scoutVisits(officer.unit);
  const held=localOpportunities(s,city).filter(o=>opportunityEnd(o)>=arrival);
  const benefits=scoutOpportunities(officer.unit,target),rows=[];
  let linked=false;
  for(const o of benefits){
   const known=held.some(v=>v.kind===o.kind);
   rows.push([opportunityName(o),opportunityUse(o),known?'已持有，不叠加':opportunityBenefit(o)]);
   const link=!known&&cityLeadUse(city,o.kind);
   if(link){
    linked=true;
    rows.push([opportunityName(o),link.use,linkedBenefit(o),TECHS[link.tech].name]);
   }
  }
  if(visits)rows.push(['访贤','寻访在野人才','最多'+visits+'人']);
  const headings=['收获','用途','预估'];
  if(linked)headings.push('所需科技');
  const count=benefits.length+Number(!!visits);
  if(freshScoutSite(s,city.owner,target.id,arrival)){
   finding=listDetail(linked?'每份机会限用一次':'预计抵达收获',headings,rows.map(row=>headings.map((_,i)=>row[i])),'项',count+' 项');
   outlook=`<dl class="scout-outlook">${rows.filter(row=>row.length===3).map(([name,use,effect])=>
    `<div><dt>${esc(name==='访贤'?'入城访贤':use)}</dt><dd>${esc(effect)}</dd></div>`).join('')}</dl>`;
  }else finding=listDetail('抵达时的视野',['情况','结果'],[['原视野预计剩余超过10天','只更新情报']],'项','仅更新情报');
 }
 const method=officer&&scoutMethod(officer.unit),normal=range&&range.min+'–'+range.max;
 const quote=trip&&officer?`<span class="scout-quote"><span>${metricLabel('预计用时')}<span class="scout-route">${trip.days} 天</span></span><span title="派遣费用">${metricLabel('金')} <span class="scout-cost">${trip.gold} 金</span></span></span>`:'';
 const balance=trip&&officer?`<div class="scout-balance"><dt>${metricLabel('本城金')}</dt><dd>${number(city.gold)}${allowed?' → '+number(city.gold-trip.gold):''}</dd></div>`:'';
 const preview=officer?`<dl class="scout-preview">${balance}<div><dt>方式</dt><dd>${scoutMethodName(officer.unit)}</dd></div><div><dt>${metricLabel('视野半径','据点视野')}</dt><dd>${method==='road'?normal:range.max} 天</dd></div><div><dt>${metricLabel('行程','道路视野')}</dt><dd class="scout-duration">${method==='site'?normal:range.max} 天</dd></div></dl>`:'';
 const shortlist=canRecall&&!target&&!besieged?scoutShortlist(s,selected):'';
 const current=tasks.length?`<h3>侦察中 ${tasks.length}</h3><div class="scout-missions">${missions}</div>`:'';
 const dispatched=canRecall&&!officer&&tasks.some(t=>t.id===selection.dispatched);
 const submit=dispatched?'<button class="button primary" data-action="faction-domestic">安排内政</button>':
  `<button class="button primary" data-action="scout-dispatch" aria-describedby="scout-readiness" data-city="${city?.id||''}" data-officer="${officer?.unit.id||''}" data-target="${target?.id||''}" ${allowed?'':'disabled'}>派遣</button>`;
 return `<section class="scouting-workbench command-target-layout"><div class="command-map">${mapMarkup}</div><aside>
  ${dispatched?current:''}${fields}${officer?orderWarning(s,{kind:'scout',cityId:city.id,officerIds:[officer.unit.id]}):''}${shortlist}${itinerary?`<div class="scout-trip" role="status"><span class="scout-itinerary">${metricLabel('行程','路线')} ${itinerary}</span>${finding?`<span class="scout-finding">预计收获 ${finding}</span>`:''}</div>`:''}
  ${outlook}${preview}${scoutDetours(s,selection,selected)}
  ${dispatched?'':current}</aside></section><footer class="map-command-footer">${scoutRouteControls(selection)}<span class="command-selection-status" id="scout-readiness" role="status">${dispatched?'斥候待出发':quote+(readiness?`<span class="scout-reason">${esc(readiness)}</span>`:'')}</span>${submit}</footer>`;
}
export function scoutingReportMarkup(s,selection={}){
 const t=scoutAssignments(s).find(t=>t.id===selection.task&&t.faction===playerFaction(s)),c=t?.contacts.find(c=>c.key===selection.key);
 if(!c)return {title:'侦察情报',body:'<p>该侦察记录已结束。</p>'};
 const d=c.report.data,fields=c.kind==='city'?[['势力',FACTIONS[d.owner]?.name||'无主'],...(isMainCity(d)?[['本城金',number(d.gold)],['存粮',number(d.grain)],['预备兵',number(d.manpower)],['城门耐久',number(gateDurability(d).hp)]]:[['类型',nodeKindName(d)],['存粮',number(d.grain)]]),['主将在城兵力',number(reportedCityMilitary(d).troops)]]:c.kind==='army'?[['势力',FACTIONS[d.faction]?.name||'无主'],['兵力',number(d.units.reduce((n,u)=>n+u.troops,0))],['士气',number(d.morale)],['携粮',number(d.supply)],['观察位置',d.travel?mapNode(s,d.travel.from).name+' → '+mapNode(s,d.travel.to).name:mapNode(s,d.location).name]]:[['类型',nodeKindName(d)],['地域',d.province]];
 if(c.kind==='bandit')fields.splice(0,fields.length,['类型','固定贼寨'],['所在',mapNode(s,d.nodeId).name],['兵力',number(d.units.reduce((n,u)=>n+u.troops,0))],['贼将',d.units.length]);
 const troopsHeading={army:'所属部队',bandit:'贼寨守军',city:'驻城部队（主将在城）'}[c.kind];
 return {title:c.name,body:`<p>${campaignDate(s,{day:c.report.day})} · ${esc(scoutOperator(s,t)?.unit.name)}</p><dl class="info-fields">${fields.map(([k,v])=>`<div><dt>${metricLabel(k,esc(k))}</dt><dd>${k==='势力'?factionFlag(FACTIONS[c.kind==='city'?d.owner:d.faction]):''}${esc(v)}</dd></div>`).join('')}</dl>${d.units?`<h3>${troopsHeading}</h3><div class="personnel-table-wrap"><table><thead><tr><th>武将</th><th>兵种</th><th>士兵</th></tr></thead><tbody>${d.units.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(TROOP_DESIGNS[u.type]?.name)}</td><td>${number(u.troops)}</td></tr>`).join('')||'<tr><td colspan="3">未发现驻军</td></tr>'}</tbody></table></div>`:''}`};
}
