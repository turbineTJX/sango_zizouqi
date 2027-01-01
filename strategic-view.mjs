import {marchSummary} from './campaign-info-status.mjs';
import {officerFace} from './page-visuals.mjs';
import {metricLabel,capacityLine,factionFlag} from './visual-metrics.mjs';
import {loyaltyLoss} from './officer-bands.mjs';
import {columnHelp,columnHeaders} from './column-help.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {battleLoss,reportName,campaignReportMarkup,officerHighlights} from './battle-report-view.mjs';
import {integerText,playbackSpeedText} from './number-rules.mjs';
import {planningRestriction,supplyDuration,hungerNotice} from './information-display.mjs';
import {isRoutineMerit} from './journal-record.mjs';
import {recentActivityReports} from './activity-nodes.mjs';
import {armyInfoCounts,armySupplyRouteMarkup} from './army-details.mjs';
import {domesticStaffing} from './domestic-staffing.mjs';
import {gateDurability,buildingDurability,DURABLE_BUILDINGS} from './building-durability.mjs';
import {technologyMarkup} from './technology-view.mjs';
import {citySoldierLabel} from './city-budget.mjs';
import {arrearsAlert} from './payroll-view.mjs';
import {domesticPriority} from './faction-affairs.mjs';
import {cityIncidentMarkup,cityEventMarkup} from './domestic-incident-view.mjs';
import {domesticApprovalMarkup} from './domestic-proposal-view.mjs';
import {recoveryNotice,recoveryPanel} from './war-recovery-view.mjs';
import {domesticGovernanceMarkup,domesticWorkMarkup,governorApprovalControl,staffingSummary} from './domestic-governance-view.mjs';
import {pendingDomesticProposals} from './domestic.mjs';
import {intelligenceWorld,cityVisible,visionEnabled,fogMarkup,armyVisionRadius} from './strategic-vision.mjs';
import {campaignInfoDetail,campaignInfoSections} from './campaign-info.mjs';
import {diplomacyMarkup} from './diplomacy-view.mjs';
import {replayFrames,replayFrame,replayLineupAt} from './campaign-replay.mjs';
import {battleMapArtwork} from './battle-map-view.mjs';
import {hidden} from './battle-status-rules.mjs';
import {ENVIRONMENT_WIDTH,ENVIRONMENT_HEIGHT} from './battle-environment-art.mjs';
import {hexCenter,HEX_ASPECT} from './hex-grid.mjs';
import {battleDay,battleDays} from './player-time.mjs';
import {campaignTurnControl,strategicHUD} from './strategic-hud.mjs';
import {marchModes} from './strategic-traits.mjs';
import {mapDirectoryData,mapQuickDirectory} from './faction-directory.mjs';
import {factionStrategicProfile} from './strategic-ai.mjs';
import {siegeDefenseOptionsMarkup} from './military-flow.mjs';
import {domesticReference,buildingReference} from './domestic-reference.mjs';
import {constructionProjectStatus} from './domestic-feedback.mjs';
import {abilityButton} from './ability-reference.mjs';
import {mapObjectMenu} from './map-object-menu.mjs';
import {mapNode,isJunction} from './road-network.mjs';
import {grainCapacity} from './domestic.mjs';

import {metropolitanCenter,metropolitanMembers,buildingLocations,buildingSiteName,constructionSiteAvailable} from './metropolitan-areas.mjs';
import {playerFaction,isPlayerControlled} from './player-faction.mjs';
import {sortRows,sortHeader} from './list-sort.mjs';
import {armyMapMarkers,battleMapMarkers} from './strategic-army-markers.mjs';
import {metropolitanSiteName} from './city-classification.mjs';
import {infoLink,campaignInfoIndex} from './campaign-info.mjs';
import {pendingOrdersMarkup} from './strategic-order-view.mjs';
import {armyWaitingOrder} from './strategic-orders.mjs';
import {campaignRoads,roadCost,renderRoads,renderMarchRoute} from './strategic-movement.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {campaignOfficers} from './strategic-roster.mjs';
import {governorDismissalLoss} from './campaign-personnel.mjs';
import {nationalScenario,campaignDate} from './national-scenarios.mjs';
import {CAMPAIGN,PROJECTS,calendar,isPlanning,activeBattles,armyBattle,armyPosition,armyActionPoints,liveSoldiers,dailyConsumption,canEditArmy,readDailySnapshot,supplyConnection,canCommandCampaignBattle} from './strategic-campaign.mjs';
import {FACTIONS,TROOPS} from './engine.mjs';
import {BATTLE_TERRAINS} from './battlefield.mjs';
import {strategicArtMap} from './art-strategic-map.mjs';
import {projectCost,reliefAmount,governorSkillList} from './strategic-campaign.mjs';
import {passiveList,PASSIVES} from './passives.mjs';
import {DIRECTIONS,BUILDINGS,ACTIONS,TECHS,actionName,assignmentFor,cityMilitary,siegeOpening,canTrain} from './domestic.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';


const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('zh-CN');
const button=(action,label,disabled=false,extra='')=>`<button class="button secondary" data-action="${action}" ${disabled?'disabled':''} ${extra}>${label}</button>`;
export function campaignBattleBar(s,r=s.campaign.battles.find(b=>b.id===s.campaign.focusId)){
 const world=intelligenceWorld(s),d=calendar(s);
 const options=activeBattles(world).map(b=>`<option value="${esc(b.id)}" ${b.id===r?.id?'selected':''}>${esc(b.name)}${b.id===r?.id?' · 当前':b.awaiting?' · 待开战':b.battle.reinforcementCouncil?' · 援军待部署':''}</option>`).join('');
 return `<div id="campaign-battle-bar" class="campaign-battle-bar"><span><b>${campaignDate(s)}</b>　交战第 ${d.day-(r?.startedDay||d.day)+1} 天 / ${CAMPAIGN.maxBattleDays} 天</span><div><label class="campaign-view-switch">切换视图<select id="campaign-view-target" aria-label="切换战场或大地图">${options}<option value="map">大地图</option></select></label></div></div>`;
}
export function strategicView(s,ui,options){
  // Fog removes AI plans. Only pass the observer's own opening label through.
  const approach=s.campaign.allAI?s.campaign.ai?.factions[playerFaction(s)]?.approach:null;
  s=intelligenceWorld(s);
  const planning=isPlanning(s),a=s.armies.find(a=>a.id===ui.army)||s.armies.find(a=>a.faction===playerFaction(s)),selected=s.cities.find(c=>c.id===ui.city)||s.cities.find(c=>c.owner===playerFaction(s))||s.cities[0];
  const live=activeBattles(s),pending=live.filter(r=>r.awaiting||r.battle.reinforcementCouncil==='pending'),tabs=ui.strategyTab==='battles'?{battles:'战役'}:ui.strategyTab==='node'?{node:'据点'}:ui.strategyTab==='battle'?{battle:'战场'}:ui.strategyTab==='army'?{army:'军团'}:{city:'据点',officers:'人事'};
  const tab=ui.strategyTab||'city',unpaid=arrearsAlert(s),warnings=s.cities.filter(c=>c.owner===playerFaction(s)&&c.budget.warning);
  const classes=['campaign','strategy-page','strategy-map-first',campaignTurnControl(s,ui).running?'map-running':'map-paused',ui.mapPanelOpen&&'panel-open',ui.mapDirectoryOpen&&'directory-open'].filter(Boolean).join(' ');
  const directory=mapDirectoryData(s),proposalCount=pendingDomesticProposals(s).length;
  // Keep the sibling before the map in place when its list is closed.
  const quick=options?.deferHiddenPanel&&!ui.mapDirectoryOpen
   ?'<section class="city-directory map-quick-directory"></section>'
   :mapQuickDirectory(s,ui,directory);
  return `<main class="${classes}">${strategicHUD(s,ui,approach,directory)}
  ${warnings.length||unpaid?`<aside class="city-budget-alerts" role="alert">${unpaid}${warnings.length?'<b>城市钱粮不足</b>':''}${warnings.map(c=>['gold','grain'].filter(k=>c.budget.warning.includes(k)).map(k=>`<button data-action="domestic-alert-city" data-town="${c.id}" data-shortage="${k}">${esc(c.name)} · ${k==='gold'?'金不足':'粮不足'}</button>`).join('')).join('')}</aside>`:""}
  ${pending.map(r=>`<section class="encounter-callout"><div><b>${esc(r.name)}</b></div><div>${siegeDefenseOptionsMarkup(s,r)}${button(r.battle.reinforcementCouncil?'campaign-focus':'campaign-prepare',r.battle.reinforcementCouncil?'部署':'开战',false,`data-battle="${r.id}"`)}${r.battle.reinforcementCouncil?button('reinforcement-continue','继续作战',false,`data-battle="${r.id}"`):''}</div></section>`).join('')}
  <div class="strategy-layout">${quick}<section class="strategy-map-panel" ${options?.retainMap?'data-retain-map':''}><div class="strategy-map-caption"><b>${s.campaign.scenarioId?'当前操作区域':'中原战区'}</b><span><i class="legend-own"></i>己方　<i class="legend-enemy"></i>敌军　<span class="supply-key">实线：道路 · 虚线：横向小路 · 蓝线：粮道</span></span></div>${options?.retainMap?'':map(s,ui,a,options)}<div class="strategy-map-caption"><b>${s.armies.filter(a=>a.route.length&&!armyBattle(s,a.id)).length} 支军团行军中</b></div></section>
  <aside class="strategy-panel"><button class="map-panel-close" data-action="map-panel-toggle">收起</button><nav class="strategy-tabs">${Object.entries(tabs).map(([key,label])=>`<button data-action="campaign-tab" data-tab="${key}" class="${tab===key?'active':''}">${label}</button>`).join('')}</nav>${options?.deferHiddenPanel&&!ui.mapPanelOpen?'':tab==='node'?nodePanel(s,mapNode(s,ui.city)):tab==='city'?cityPanel(s,selected,ui):tab==='army'?armyPanel(s,a):tab==='officers'?officerPanel(s,selected):tab==='battles'?battlesPanel(s,planning):battlesPanel({...s,campaign:{...s.campaign,battles:s.campaign.battles.filter(r=>r.id===ui.directoryBattle),archive:[]}},planning)}</aside></div>
  ${proposalCount?'<aside class="city-budget-alerts"><button data-action="domestic-proposals">待处理 '+proposalCount+'</button></aside>':''}${mapObjectMenu(s,ui.mapObject)}</main>`;
}
export function campaignJournalMarkup(s,requested='all'){
 const reports=recentActivityReports(s).length;
 s=intelligenceWorld(s);
 const tabs={all:'全部',domestic:'内政',personnel:'人员',battle:'战事',orders:'命令'},tab=Object.hasOwn(tabs,requested)?requested:'all';
 // Keep diagnostic rolls in the ledger, but omit no-result cooperation from the player journal.
 const noResult=e=>e.phase==='cooperation'&&e.result?.success===false&&e.result.actual===0&&e.result.relationGain===0;
 const diagnosticTexts=new Set(s.campaign.domestic.events.filter(noResult).map(e=>e.text));
 const plainLog=text=>text.replace(/^第\s*\d+\s*(?:旬|天)[\s·：:]*/u,'');
 const visibleSources=new Set(s.logs.map(e=>e.sourceId).filter(Boolean)),coveredMerits=new Set();
 const nodes=s.campaign.activity?.nodes||[],bySource=new Map(nodes.map(n=>[n.sourceId,n]));
 for(const outcome of nodes){
  if(outcome.category!=='domestic'||!['complete','failure'].includes(outcome.phase)||!visibleSources.has(outcome.sourceId))continue;
  const merit=bySource.get(outcome.result?.meritSourceId);
  if(merit?.phase==='merit'&&merit.result?.growth&&['faction','officerId','day','cityId'].every(k=>merit[k]===outcome[k])&&JSON.stringify(merit.result.growth)===JSON.stringify(outcome.result.growth))coveredMerits.add(merit.sourceId);
 }

 const date=entry=>{const day=entry.day||bySource.get(entry.sourceId)?.day;return campaignDate(s,day?{day}:{turn:entry.turn,period:true});};
 const entryText=entry=>{
  // Settlement source IDs retain their reporting faction even after the receipt expires.
  const source=/^battle:[^:]+:([^:]+)$/.exec(entry.sourceId||''),faction=source?.[1];
  if(!faction||faction===playerFaction(s)||!(faction==='neutral'||FACTIONS[faction]))return entry.text;
  const label=faction==='neutral'?'地方势力':FACTIONS[faction].name;
  return `${label}战报：${entry.text.replaceAll('本方','该军').replaceAll('敌方','对方')}`;
 };
 const row=(date,text)=>`<article class="campaign-journal-row"><time>${esc(date)}</time><p>${text.replace(/^第\s*\d+\s*(?:旬|天)[\s·：:]*/u,'')}</p></article>`;
 let body='';
 if(tab==='all'){
  const entries=s.logs.filter(e=>!coveredMerits.has(e.sourceId)&&!diagnosticTexts.has(plainLog(e.text))),routine=[],main=[];
  for(const e of entries){
   const daily=e.routineMerit===true||isRoutineMerit(bySource.get(e.sourceId));
   (daily?routine:main).push(e);
  }
  body=main.map(e=>row(date(e),esc(entryText(e)))).join('');
  if(routine.length)body+=`<details class="strategy-ledger journal-routine-merit"><summary>日常功绩 · ${routine.length} 条</summary>${routine.map(e=>row(date(e),esc(e.text))).join('')}</details>`;
 }
 if(tab==='domestic'){
  body=s.campaign.domestic.events.filter(e=>e.faction===playerFaction(s)&&!noResult(e)).slice(0,80).map(e=>{const city=mapNode(s,e.cityId)?.name;return row(date(e),`${city&&!e.text.includes(city)?`<b>${esc(city)}</b> · `:''}${esc(e.text)}`);}).join('');
  const report=s.campaign.turnReports[0];
  if(report)body+=`<details class="strategy-ledger"><summary>${campaignDate(s,{turn:report.turn,period:true})}收支</summary>${report.items.map(x=>`<p>${esc(x)}</p>`).join('')}</details>`;
 }
 if(tab==='personnel')body=s.campaign.domestic.people.filter(p=>p.fate&&p.status==='CAPTIVE'&&(p.fate.originalFaction===playerFaction(s)||p.fate.captor===playerFaction(s))).map(p=>row(campaignDate(s,{day:p.fate.day}),`${infoLink('officer',p.id,p.unit.name)} · ${p.custody?'押送途中':'被俘'} · ${esc(FACTIONS[p.fate.captor].name)}`)).join('')+s.campaign.personnelEvents.slice(0,80).map(e=>row(date(e),esc(e.text))).join('');
 if(tab==='orders')body=pendingOrdersMarkup(s);
 if(tab==='battle')body=battlesPanel(s,isPlanning(s))+strategicAIMarkup(s);
 const review=reports?`<button class="button secondary" data-action="journal-reports">查看奏报（${reports}）</button>`:'';
 return `<section class="campaign-journal"><nav class="info-tabs" aria-label="日志分类">${Object.entries(tabs).map(([key,label])=>`<button class="button ${tab===key?'primary':'secondary'}" data-action="journal-tab" data-tab="${key}" aria-pressed="${tab===key}">${label}</button>`).join('')}${review}</nav><div class="campaign-journal-content" data-journal-tab="${tab}">${body||'<p class="muted">暂无记录</p>'}</div></section>`;
}
export function strategicAIMarkup(s){
 if(visionEnabled(s))return '';
 if(!s.campaign.ai)return '';
 const phase={prepare:'筹备',assemble:'集结',attack:'出征交战',consolidate:'巩固守备',complete:'已完成',cancelled:'已取消'},ai=s.campaign.ai;
 const profiles=Object.keys(ai.factions).map(f=>{const p=factionStrategicProfile(s,f);return `<p><b>${esc(FACTIONS[f]?.name)} · ${esc(p.name)}</b><br><small>${{bold:'偏重扩张与军备',balanced:'兼顾扩张与发展',cautious:'偏重守备与发展'}[p.style]} · 军事研判${p.judgment>=80?'细致':p.judgment>=60?'稳健':'粗略'}</small></p>`;}).join('');
 const plans=ai.plans.filter(p=>!['complete','cancelled'].includes(p.phase)).map(p=>`<p><b>${esc(FACTIONS[p.faction]?.name)} · ${phase[p.phase]}</b> ${esc(s.cities.find(c=>c.id===p.staging)?.name)} → ${esc(s.cities.find(c=>c.id===p.target)?.name)}<br><small>${p.officerIds.length} 支部队 · ${esc(p.reason)}</small></p>`).join('');
 const recent=ai.decisions.slice(0,12).map(d=>`<p><small>${campaignDate(s,{day:d.day})} · ${esc(FACTIONS[d.faction]?.name)} · ${esc(d.name)}</small> ${esc(d.reason)}${d.target?' · '+esc(s.cities.find(c=>c.id===d.target)?.name):''}</p>`).join('');
 return `<details class="strategy-ledger faction-plans"><summary>诸侯动向</summary>${profiles}${plans}${recent||'<p>暂无动向</p>'}</details>`;
}
export const commandMap=(s,ui,a)=>map(intelligenceWorld(s),ui,a,{layeredTerrain:true});
function map(s,ui,a,options){
  const artwork=strategicArtMap(s,ui,a,options);if(artwork)return artwork;
  const selected=ui.city;
  return `<svg class="strategy-world" viewBox="100 25 820 760" aria-label="军团与粮道地图"><defs><pattern id="strategy-grid" width="35" height="35" patternUnits="userSpaceOnUse"><path d="M35 0H0V35" fill="none" stroke="#899b85" stroke-opacity=".055"/></pattern></defs><rect x="100" y="25" width="820" height="760" fill="url(#strategy-grid)"/><path d="M150 175 Q280 130 400 220 T780 210 Q800 255 900 300" class="strategy-river"/><text x="610" y="208" class="river-label">黄 河</text><path d="M170 100l40-40 40 40m-30 0 45-60 45 60M150 410l35-50 35 50m-10 0 40-65 40 65" class="strategy-mountains"/>
  ${renderRoads(s)}
  ${renderMarchRoute(s,a)}
  ${armySupplyRouteMarkup(s,ui)}
  ${s.cities.map(c=>`<g data-city="${c.id}" tabindex="0" role="button" aria-label="${c.name}，${FACTIONS[c.owner].name}" class="strategy-city ${c.owner} ${selected===c.id?'selected':''}" transform="translate(${c.x} ${c.y})">${citySoldierLabel(s,c,-36)}<circle r="27"/><path d="M-14 11V-5h5v-9h5v7h8v-7h5v9h5v16Z"/><text y="48">${c.name}</text><text class="city-stock" y="64">粮 ${fmt(c.grain)}</text></g>`).join('')}
  ${armyMapMarkers(s,ui)}
  ${battleMapMarkers(s)}${fogMarkup(s)}</svg>`;
}
function metropolitanMarkup(s,c){
 const center=metropolitanCenter(s,c),members=metropolitanMembers(s,c);
 if(center.citySize!=='large')return '';
 return `<details class="metropolitan-summary"><summary>都市圈</summary><div class="metropolitan-members">${members.map(n=>`<button data-action="map-city-inspect" data-town="${esc(n.id)}">${esc(n.name)}<small>${metropolitanSiteName(n,center)}${constructionSiteAvailable(s,center,n.id)?'':' · 暂不可建设'}</small></button>`).join('')}</div></details>`;
}
function domesticDirections(s,c){
 const editable=isPlayerControlled(s,c.owner)&&isPlanning(s)&&!s.finished;
 return '<div class="domestic-directions">'+Object.entries(DIRECTIONS).map(([direction,name])=>{
  const slots=domesticStaffing(s,c.id,direction),assignments=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.direction===direction);
  const people=assignments.map(({officerId:id})=>`<button type="button" class="personnel-name" data-domestic-officer="${esc(id)}" data-action="campaign-person-detail" data-officer="${esc(id)}" title="${esc(OFFICER_BY_ID[id].name)}" aria-label="${esc(OFFICER_BY_ID[id].name)}" ${editable?`data-drag-officer="${esc(id)}"`:''}>${officerFace(id,OFFICER_BY_ID[id].name)}</button>`).join('');
  const vacancy=editable&&slots.remaining?button('campaign-pick','＋ 委任',false,`data-task="domestic" data-town="${esc(c.id)}" data-vacancy="${direction}" aria-label="为${name}委任负责人"`):'';
  return `<article class="domestic-direction" data-direction="${direction}">
   <h3><button type="button" data-action="domestic-direction-open" data-town="${esc(c.id)}" data-direction="${direction}" aria-label="查看${name}岗位">${name} ›</button><small class="duty-badge ${assignments.length?'staffed':'vacant'}">${assignments.length} / ${slots.limit} 人${slots.reserved?' · 待任'+slots.reserved+'人':''}</small></h3>
   ${vacancy}${people?`<div class="domestic-assignee-names">${people}</div>`:''}</article>`;
 }).join('')+'</div>';
}
export function cityDomesticMarkup(s,id,ui={}){
 const c=s.cities.find(c=>c.id===id);if(!c)return '<p>据点已不存在。</p>';
 return `<section class="domestic-workbench">${recoveryPanel(s,c)}${domesticGovernanceMarkup(s,{cityId:id})}${domesticDirections(s,c)}${domesticWorkMarkup(s,{cityId:id})}</section>`;
}
function cityProjectsMarkup(s,c){
 const projects=s.cities.filter(t=>t.project&&(t.id===c.id||t.project.siteId===c.id&&(t.owner===c.owner||cityVisible(s,t.id))));
 return projects.map(source=>{
  const p=source.project,work=constructionProjectStatus(s,source),site=buildingSiteName(s,p.siteId||source.id);
  const name=p.mode==='repair'?'修复'+DURABLE_BUILDINGS[p.key].name:PROJECTS[p.key].name;
  const place=source.id===c.id?site+'工地':source.name+'承办 · '+site+'工地';
  const details=[work.terms,work.next].filter(Boolean).join(' · ');
  return `<div class="project-progress"><b>${esc(name)}</b><span>${esc(place)} · ${esc(work.label)} · ${fmt(work.completed)} / ${fmt(work.required)}（${work.percent}%）</span>${details?`<span>${esc(details)}</span>`:''}</div>`;
 }).join('')||'<p class="strategy-muted">暂无在建工程</p>';
}
function cityPanel(s,c,ui){
  if(!cityVisible(s,c.id))return '<div class="strategy-panel-body"><h2>'+esc(c.name)+'</h2>'+campaignInfoSections(campaignInfoDetail(s,'city',c.id))+'</div>';
  const own=isPlayerControlled(s,c.owner),editable=isPlanning(s)&&own,officers=cityPersonnel(s,c.id);
  if(c.citySize==='small'){
   const center=metropolitanCenter(s,c),military=cityMilitary(s,c);
   return `<div class="strategy-panel-body"><div class="panel-title"><h2>${esc(c.name)} · 府</h2>${infoLink('city',c.id,'详情')}</div>
    <div class="strategy-stats"><span>${factionFlag(FACTIONS[c.owner])}${esc(FACTIONS[c.owner].name)}</span><span>${infoLink('city',center.id,center.name)}</span>
    <span>驻军 <b>${fmt(military.troops)}</b></span><span>粮仓 <b>${fmt(c.grain)} / ${fmt(grainCapacity(c))}</b></span></div>
    <div class="strategy-officers">${officers.map(({unit:u})=>`<div><button class="personnel-name" data-action="campaign-person-detail" data-officer="${u.id}">${esc(u.name)}</button><span>${fmt(u.troops)} 人</span></div>`).join('')}</div></div>`;
  }
  const loss=own?governorDismissalLoss(s,c):0;
  const military=cityMilitary(s,c),opening=siegeOpening(c,s.campaign.day,s);
  return `<div class="strategy-panel-body"><div class="panel-title"><h2>${c.name}</h2>${infoLink('city',c.id,'详情')}</div><div class="strategy-stats"><span><b>${factionFlag(FACTIONS[c.owner])}${esc(FACTIONS[c.owner].name)}</b></span><span>州郡<b>${esc(c.province)}</b></span><span><span>${metricLabel('本城金')}</span><b>${fmt(c.gold)}</b></span><span><span>${metricLabel('存粮')}</span><b>${fmt(c.grain)} / ${fmt(grainCapacity(c))}</b>${capacityLine(Math.round(c.grain),Math.round(grainCapacity(c)))}${c.pendingArmyGrain?`<small>待入仓军粮 ${fmt(c.pendingArmyGrain)}</small>`:''}</span><span><span>${metricLabel('预备兵')}</span><b>${fmt(c.manpower)}</b><small>已预留 ${fmt(c.domestic.reserved)}</small></span><span><span>${metricLabel('城内士兵')}</span><b>${fmt(military.troops)}</b><small>${military.units}支部队</small></span><span><span>${metricLabel('城内伤兵')}</span><b>${fmt(military.wounded)}</b></span><span><span>${metricLabel('城门耐久')}</span><b>${fmt(gateDurability(c).hp)} / ${fmt(gateDurability(c).maxHp)}</b>${capacityLine(Math.round(gateDurability(c).hp),Math.round(gateDurability(c).maxHp))}</span><span>守城首发战意<b>+${Math.floor(opening.intent)}</b></span><span>守城首发护盾<b>${Math.round(opening.shield*100)}%</b></span></div>${own?infoLink('city',c.id,'收支预算','收支预算'):''}
  ${own?`<details class="city-affairs" data-city-disclosure="${c.id}:offices" ${ui.cityDisclosures?.[c.id+':offices']?'open':''}><summary>太守</summary><div class="governor-slot"><div><b>${OFFICER_BY_ID[c.governor]?officerFace(c.governor,OFFICER_BY_ID[c.governor].name,true):'未任命'}</b>${loss?`<small>撤换后${loyaltyLoss(s.campaign.domestic.loyalty[c.governor]??85,loss)}</small>`:''}</div>${button('campaign-pick','任命',!editable,`data-task="governor" data-town="${c.id}"`)}${c.governor?button('campaign-clear-governor','解除',!editable,`data-town="${c.id}"`):''}</div>
  ${governorApprovalControl(s,c)}${domesticReference()}${governorSkillList(s,c).map(p=>abilityButton('trait',p.id,p.name)).join('')}

  </details><details class="city-affairs" data-city-disclosure="${c.id}:affairs" ${ui.cityDisclosures?.[c.id+':affairs']?'open':''}><summary>内政</summary>${domesticDirections(s,c,officers,editable)}</details>
  <details class="city-affairs"><summary>驻城部队<b class="city-garrison-count">${c.units.length} 队</b></summary><div class="strategy-officers">${c.units.map(u=>`<div><button class="personnel-name" data-action="campaign-person-detail" data-officer="${u.id}">${esc(u.name)} ↗</button><span>${TROOPS[u.type].name}</span><span>${fmt(u.troops)} 人</span></div>`).join('')||'<p>尚未编制部队。</p>'}</div></details><details class="city-affairs" data-city-disclosure="${c.id}:technology" ${ui.cityDisclosures?.[c.id+':technology']?'open':''}><summary>城市科技</summary>${technologyMarkup(s,c)}</details>
  ${metropolitanMarkup(s,c)}<details class="domestic-facilities"><summary>设施</summary>
  ${cityProjectsMarkup(s,c)}
  <div class="project-list">${Object.entries(PROJECTS).map(([key,p])=>{
   const sites=buildingLocations(s,c,p.field).map(n=>{
    const d=buildingDurability(c,p.field,n.id);
    return [n.name,n.level+'级',fmt(d.hp)+' / '+fmt(d.maxHp)];
   });
   return `<article><div><b>${p.name} <small>${c[p.field]}级</small></b>${sites.length?listDetail(p.name+'分布',['地点','等级','耐久'],sites,'处'):'未建'}${buildingReference(c,key)}</div></article>`;
  }).join('')}</div>
  </details>`:''}</div>`;
}
export function factionAffairsMarkup(s,tab='domestic',draft={},proposalOptions={}){
 if(tab==='diplomacy')return '<section class="faction-affairs">'+diplomacyMarkup(s,draft,proposalOptions.proposalId)+'</section>';
 const editable=isPlanning(s)&&!s.finished&&!s.campaign.allAI;
 const priorities=domesticPriority(s);
 const incidents=s.cities.filter(c=>c.owner===playerFaction(s)).map(c=>{const html=cityIncidentMarkup(s,c);return html?`<section class="domestic-events"><h3>${esc(c.name)}</h3>${html}</section>`:'';}).join('');
 const move=(d,step,disabled)=>`<button class="priority-move" data-action="faction-priority-${step}" data-direction="${d}" title="${DIRECTIONS[d]}${step==='up'?'上移':'下移'}" aria-label="${DIRECTIONS[d]}${step==='up'?'上移':'下移'}" ${disabled?'disabled':''}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="${step==='up'?'m5 12 5-5 5 5':'m5 8 5 5 5-5'}" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>`;
 return `<section class="faction-affairs domestic-ledger">${staffingSummary(s,priorities,editable)}${domesticApprovalMarkup(s,proposalOptions)}${recoveryNotice(s)}${cityEventMarkup(s)}${domesticGovernanceMarkup(s,{query:proposalOptions.query})}
 <section class="priority-ledger" aria-labelledby="priority-heading"><header><h3 id="priority-heading">委任优先级</h3></header><div class="faction-priorities"><div class="priority-table-head"><span>${columnHelp('顺位','数字越小越优先。人手不足时，先为靠前的内政方向安排负责人。')}</span><span>${columnHelp('方向','统一委任时要安排人手的内政方向。具体事务由负责人按城况选择。')}</span><span>${columnHelp('调整','拖到目标顺位或用箭头逐项移动。调整即保存，不立即派人。')}</span></div>${priorities.map((d,i)=>`<div class="priority-row" data-priority-direction="${d}" ${editable?'data-reorder title="拖至目标顺位，松开保存"':''}><span class="priority-rank">${i+1}</span><b>${DIRECTIONS[d]}</b><span class="priority-controls">${move(d,'up',!editable||i===0)}${move(d,'down',!editable||i===priorities.length-1)}</span></div>`).join('')}</div></section>
 ${domesticWorkMarkup(s)}${incidents}</section>`;
}
function armyPanel(s,a){
  if(!a)return '<div class="strategy-panel-body">暂无出征军团</div>';
  const own=isPlayerControlled(s,a.faction),can=canEditArmy(s,a),r=armyBattle(s,a.id),counts=armyInfoCounts(s,a),need=dailyConsumption(s,a),connection=supplyConnection(s,a),byId=id=>mapNode(s,id),location=a.travel?`${byId(a.travel.from).name} → ${byId(a.travel.to).name}`:byId(a.location).name;
  return `<div class="strategy-panel-body"><h2>${esc(a.name)}</h2>${infoLink('army',a.id,'详情')}<p>${location} · ${armyWaitingOrder(s,a.id)?'等待内政完成后出发':r?'正在交战':a.task}</p><div class="strategy-stats"><span><span>${metricLabel('部队数')}</span><b>${counts.unitCount} 队</b><small>待整编 ${a.units.filter(u=>u.troops===0).length} 人</small></span><span><span>${metricLabel('现役兵')}</span><b>${fmt(counts.soldiers)}</b></span><span><span>${metricLabel('伤兵')}</span><b>${fmt(counts.wounded)}</b></span><span><span>${metricLabel('士气')}</span><b>${fmt(a.morale)} / 100</b>${capacityLine(Math.round(a.morale),Math.round(100))}</span><span>${{normal:'常行',light:'轻装',forced:'急行'}[a.marchMode||'normal']}行动力<b>${integerText(armyActionPoints(a))} 点</b></span><span><span>${metricLabel('每日耗粮')}</span><b>${fmt(need)}</b></span><span><span>${metricLabel('携粮')}</span><b>${fmt(a.supply)} / ${fmt(a.supplyCapacity)}</b>${capacityLine(Math.round(a.supply),Math.round(a.supplyCapacity))}</span><span><span>${metricLabel('无补给续航')}</span><b>${supplyDuration(a.supply,need)}</b></span></div>
  <div class="supply-status ${a.hunger?'danger':''}"><b>${connection?`粮道连接 · ${byId(connection.source).name}`:'粮道未连接'}</b><span>昨日运入 ${fmt(a.supplyIn)}</span><small>${hungerNotice(a)||'未缺粮'}</small></div>
  ${a.units.some(u=>u.spoilsGold||u.spoilsGrain)?`<p>待入库战利品：${a.units.reduce((n,u)=>n+(u.spoilsGold||0),0)}金、${a.units.reduce((n,u)=>n+(u.spoilsGrain||0),0)}粮</p>`:""}
  ${a.target?`<p class="march-road-summary">${esc(marchSummary(s,a)||byId(a.target).name)}　${listDetail('行军路线',['起点','终点','道路','消耗'],a.route.map((to,i)=>{
   const from=i?a.route[i-1]:a.location,road=i===0&&a.travel?(a.travel.road||'main'):a.roadPolicy,cost=roadCost(s,from,to,road);
   return [byId(from).name,byId(to).name,campaignRoads(s,from,to).find(r=>r.cost===cost)?.name,cost+' 点'];
  }),'段')}</p>`:''}

  <p>视野半径 ${integerText(armyVisionRadius(a))}</p>
  ${own?`<div class="strategy-actions">${button('campaign-order-hold','驻守',!isPlanning(s)||!!r,`data-army="${esc(a.id)}"`)}${button('campaign-order','变更目的地',!isPlanning(s)||!!r)}${marchModes(a).length>1?button('march-mode-open','行军方式',!isPlanning(s)||!!r):''}${button('army','调整编制',!can)}${isJunction(s,a.location)?'':button('recruit','征募整补',!can)}</div>${r?button('campaign-focus','战场',isPlanning(s),`data-battle="${r.id}"`):''}`:''}
  ${own&&(!can||!isPlanning(s)||r)?'<p class="strategy-muted">'+esc(planningRestriction(s,{army:a})||(a.diplomaticTask?'外交中':armyWaitingOrder(s,a.id)?'待执行':a.travel||a.route.length?'行军中':'驻地受限'))+'</p>':''}
  ${s.campaign.ai?.decisions.find(d=>d.armyId===a.id)?`<p class="strategy-muted"><b>军团方略</b> · ${esc(s.campaign.ai.decisions.find(d=>d.armyId===a.id).reason)}</p>`:''}
  <div class="strategy-officers">${counts.members.map(({unit:u,soldiers,wounded})=>`<div data-army-member="${esc(u.id)}"><span>${esc(u.name)}<small>${u.troops>0?TROOPS[u.type].name:'待整编'} · 归属 ${byId(u.homeCity)?.name||'—'}</small></span><b>${fmt(soldiers)}<small>伤兵 ${fmt(wounded)}</small></b></div>`).join('')}</div></div>`;
}
function officerPanel(s,c){
 const own=isPlayerControlled(s,c.owner),local=own?campaignOfficers(s).filter(r=>r.location===c.id):campaignInfoIndex(s).officer.filter(r=>r.city===c.id&&!r.personFate).map(r=>({...r,status:r.army?'驻军':'驻城',duty:'—'})),editable=isPlanning(s)&&own;
 return `<div class="strategy-panel-body"><div class="panel-title"><span class="eyebrow">本据点 ${local.length} 人</span><h2>${esc(c.name)} · 人事</h2></div><div class="strategy-actions">${own?button('campaign-city-personnel','武将',false,`data-town="${c.id}"`):infoLink('city',c.id,'驻城武将')}</div>${own?`<div class="personnel-task-grid">${button('campaign-pick',c.citySize==='small'?'驻军编制':'守城编制',!editable,`data-task="draft" data-town="${c.id}"`)}${button('campaign-pick','调任',!editable,`data-task="transfer" data-town="${c.id}"`)}</div>${!s.finished&&s.campaign.phase==='executing'?'<p class="strategy-muted">执行中</p>':''}`:''}<div class="strategy-officers">${local.map(r=>`<div>${own?`<button class="personnel-name" data-action="campaign-person-detail" data-officer="${r.unit.id}">${esc(r.unit.name)} ↗</button>`:infoLink('officer',r.unit.id,r.unit.name)}<span>${r.status}<small>${esc(r.duty)}</small></span></div>`).join('')||'<p>本据点暂无武将。</p>'}</div></div>`;
}
export const campaignBattleName=r=>r.name.endsWith('贼寨讨伐战')?reportName(r.name):r.name.replace(/(?:之战|攻守战|港口战|关卡战|遭遇战|战)$/u,'')+'之战';
export const campaignBattleDate=(s,day)=>campaignDate(s,{day});
export function campaignBattleOutcome(r){
 const result=r.report||r,reason=result.reason||'',winner=r.report?r.battle?.sides[result.winner]?.faction:result.winner;
 if(result.winner===null)return `双方收兵${reason?' · '+reason:''}`;
 if(!winner||!FACTIONS[winner])return reason;
 const loser=r.report&&result.reason==='撤退'?r.battle?.sides.find((side,index)=>index!==result.winner)?.faction:null;
 return `${FACTIONS[winner].name}获胜${loser?' · '+FACTIONS[loser].name+'撤退':reason?' · '+reason:''}`;
}
export function battlesPanel(s,planning){
 s=intelligenceWorld(s);
 const records=[...s.campaign.battles].sort((a,b)=>Number(a.settled)-Number(b.settled)||b.startedDay-a.startedDay);
 const name=r=>`<td><b>${esc(campaignBattleName(r))}</b><small class="campaign-ended">${esc(campaignBattleDate(s,r.startedDay))}${r.endedDay&&r.endedDay!==r.startedDay?' 至 '+esc(campaignBattleDate(s,r.endedDay)):''}</small></td>`;
 const row=r=>{
  const commandable=canCommandCampaignBattle(s,r),observing=!r.settled&&!s.campaign.allAI&&!commandable;
  const status=r.settled?campaignBattleOutcome(r).split(' · ')[0]:r.awaiting||r.battle.reinforcementCouncil?'尚未开战':r.control==='manual'?'亲自指挥':commandable?'委托交战':'交战中';
  const data=`data-battle="${esc(r.id)}"`;
  const actions=r.settled?button('campaign-report','战报',false,data)+button('campaign-replay','回放',false,data):button(s.campaign.allAI?'campaign-history':'campaign-focus',observing?'观战':'进入',false,data);
  const pair=fn=>'<td>'+r.battle.sides.map((team,i)=>'<div>'+fn(team,r.report?.stats?.[i])+'</div>').join('')+'</td>';
  return `<tr>${name(r)}<td><b>${esc(status)}</b></td>
   ${pair(team=>esc(r.banditCampId&&team.faction==='neutral'?'贼军':FACTIONS[team.faction].name))}
   ${pair((team,st)=>fmt(st?.initial??team.units.reduce((n,u)=>n+u.initial,0)))}
   ${pair((team,st)=>r.settled&&st?fmt(battleLoss(st)):'—')}
   <td><div class="battle-row-actions">${actions}</div></td></tr>`;
 };
 const archived=(s.campaign.archive||[]).map(r=>`<tr>${name(r)}<td>${esc(campaignBattleOutcome(r))}</td><td colspan="3">已归档</td><td>${button('campaign-archive','战报',false,`data-battle="${r.id}"`)}</td></tr>`).join('');
 return `<div class="strategy-panel-body"><div class="battle-table-wrap"><table class="battle-overview"><thead><tr>${columnHeaders([['战役','开战至结束日期'],['战况','交战状态或胜方'],['双方','参战势力'],['总兵力','编入战场的兵力，含后备'],['损失','总兵力减去余兵，含受伤、阵亡和逃散'],['操作','指挥、查看战报或回放']])}</tr></thead><tbody>${(records.map(row).join('')+archived)||'<tr><td colspan="6">暂无战役</td></tr>'}</tbody></table></div></div>`;
}
function battlefieldOverview(b,{observing=false,labels=b.sides.map(t=>FACTIONS[t.faction].name+'军')}={}){
 const units=b.sides.flatMap(side=>side.units).filter(u=>u.status==='active'&&(!observing||!hidden(b,u))).map(u=>{
  const p=hexCenter(u.x,u.y),color=FACTIONS[b.sides[u.side].faction].color;
  return `<g transform="translate(${p.x*ENVIRONMENT_WIDTH} ${p.y*ENVIRONMENT_HEIGHT})" style="--replay-faction:${color}" data-replay-unit="${esc(u.id)}"><rect class="replay-unit-card" x="-35" y="-20" width="70" height="38" rx="2"/><text class="replay-unit-name" y="-3" text-anchor="middle">${esc(u.name)}</text><rect class="replay-unit-track" x="-29" y="5" width="58" height="6"/><rect class="replay-unit-health" x="-29" y="5" width="${58*u.hp/Math.max(1,u.maxHp)}" height="6"/><title>${esc(u.name)} · ${fmt(u.hp)}人 · 战意${Math.floor(u.intent)}</title></g>`;
 }).join('');
 return {units,summary:battlefieldSummary(b,labels)};
}
function battlefieldSummary(b,labels){
 const gate=b.siege?.gate;
 return b.sides.map((side,i)=>`${esc(labels[i])} ${fmt(side.units.reduce((n,u)=>n+u.hp,0))}人`).join(' · ')+(gate?` · 城门 ${fmt(gate.hp)} / ${fmt(gate.maxHp)}`:'');
}
export function observedBattleView(r){
 return battlefieldOverview(r.battle,{observing:true});
}
export function observedBattleMarkup(s,r,paused){
 const view=observedBattleView(r);
 const takeOver=canCommandCampaignBattle(s,r)?button('campaign-focus','接管战场',false,`data-battle="${esc(r.id)}"`):'';
 return `${campaignBattleBar(s,r)}<main class="observed-battle" data-observed-battle="${esc(r.id)}"><div class="battle-rotate-notice"><h2>请横屏游玩</h2><p>战斗已暂停</p></div><header><div><h1>${esc(r.name)} · 观战</h1><p data-observed-summary>${view.summary}</p></div>${takeOver}${button('campaign-run',paused?'继续':'暂停')}</header><div class="replay-field"><svg viewBox="0 0 ${ENVIRONMENT_WIDTH} ${ENVIRONMENT_HEIGHT}" role="img" aria-label="当前可见战场">${battleMapArtwork(r.battle,{prefix:'observed-terrain'})}<g data-observed-units>${view.units}</g></svg></div></main>`;
}
export function replayView(s,r,index){
 const frame=replayFrame(r,index);if(!frame)return null;const b=frame.battle;
 const hour=frame.tick===undefined?'':` ${String(frame.tick%24).padStart(2,'0')}:00`;
 const date=r.standalone?'交战第 '+(frame.final?Math.max(1,battleDays(frame.tick)):battleDay(frame.tick))+' 天':campaignDate(s,{day:frame.day});
 const position=`回放：${date}${r.standalone?'':hour}${frame.final?' · 最终战果':frame.tick===undefined?' · 日初快照':''}`;
 const labels=r.standalone?['我军','敌军']:b.sides.map(t=>FACTIONS[t.faction].name+'军');
 const summary=battlefieldSummary(b,labels);
 const change=replayLineupAt(r,index);
 const lineup=change?listDetail('阵容变化',['阵营','武将','变动'],change.entries.map(e=>[labels[e.side],e.name,e.action]),'项','阵容变化 '+change.entries.length+' 项'):'';
 const highlights=frame.tick===undefined?'':officerHighlights(r.report?.moments??r.battle.moments,labels,frame.tick);
 return {frame,position,lineup,summary:summary+(frame.final&&b.result?` · ${esc(r.standalone?r.report.reason:campaignBattleOutcome(r))}`:'')+highlights};
}
export function replayMarkup(s,r,index,playing,speed=1){
 if(!r.settled)return '<p>交战中</p>';
 const frames=replayFrames(r),view=replayView(s,r,index);if(!view)return '<p>暂无回放记录。</p>';
 return `<section class="campaign-replay"><p data-replay-position>${view.position}</p><div class="replay-controls">${button('replay-prev','上一段',index<=0)}${button('replay-toggle',playing?'暂停回放':'播放回放',index>=frames.length-1)}${button('replay-next','下一段',index>=frames.length-1)}${button('replay-reset','重播')}<label>回放速度 <select id="campaign-replay-speed">${[.5,1,2,4].map(v=>`<option value="${v}" ${speed===v?'selected':''}>${playbackSpeedText(v)}</option>`).join('')}</select></label><label class="replay-timeline">回放进度 <input id="campaign-replay-frame" aria-label="回放时间条" type="range" min="0" max="${frames.length-1}" value="${index}"></label></div><div class="replay-field" style="--hex-aspect:${HEX_ASPECT}" role="img" aria-label="已结束战场的历史画面"><div class="arena-page" inert><div class="ability-cues"></div><div class="battle-layout"><div class="arena-stage"><div class="battle-board replay-art"><div class="replay-buildings"></div><div class="replay-troops"></div><div class="replay-zones"></div><canvas class="replay-effects"></canvas></div></div></div></div><div class="replay-feed" hidden></div></div><p data-replay-summary>${view.summary}</p><p data-replay-lineup>${view.lineup}</p>${r.standalone?'':`<details class="replay-result"><summary>战后战报与部队详情</summary>${campaignReportMarkup(s,r)}</details>`}</section>`;
}
export function snapshotMarkup(s,r,requestedDay,sorting={},replayBattle=null){
  const day=r.snapshots.some(x=>x.day===Number(requestedDay))?Number(requestedDay):r.snapshots.at(-1).day,b=replayBattle||readDailySnapshot(r,day);
  return `${replayBattle?'':`<p>${campaignDate(s,{day})}${r.settled?' · 已结束':''}</p><label class="strategy-field">选择日期<select id="campaign-snapshot-day">${r.snapshots.map(x=>`<option value="${x.day}" ${x.day===day?'selected':''}>${campaignDate(s,{day:x.day})}</option>`).join('')}</select></label>`}<div class="snapshot-board">${b.sides.flatMap(x=>x.units).filter(u=>u.status==='active').map(u=>`<span class="side-${u.side}" style="grid-column:${u.x+1};grid-row:${u.y+1}" title="${esc(u.name)}，${u.hp}人">${esc(u.name)}<small>${fmt(u.hp)}</small></span>`).join('')}</div><div class="snapshot-tables">${b.sides.map(side=>`<section><h3>${FACTIONS[side.faction].name}</h3><table><thead><tr>${[['name','部队'],['hp','余兵'],['intent','战意'],['status','状态']].map(([k,n])=>sortHeader('snapshot',k,n,sorting.sort,sorting.direction,k==='status'?'这一天部队是在场、后备、溃败还是已撤离。':undefined)).join('')}</tr></thead><tbody>${(sorting.sort?sortRows(side.units,sorting.sort,sorting.direction,(u,k)=>k==='status'?({active:'在场',reserve:'预备',defeated:'溃败',withdrawn:'撤离'})[u.status]:u[k]):side.units).map(u=>`<tr><td>${esc(u.name)}</td><td>${fmt(u.hp)}</td><td>${u.intent}</td><td>${({active:'在场',reserve:'预备',defeated:'溃败',withdrawn:'撤离'})[u.status]}</td></tr>`).join('')}</tbody></table></section>`).join('')}</div>${r.report?campaignReportMarkup(s,r):''}<div class="battle-logs">${b.logs.slice(0,8).map(x=>`<p>${esc(x.text)}</p>`).join('')}</div>`;
}

function nodePanel(s,n){
 if(!n)return '<p>请选择节点。</p>';
 const armies=s.armies.filter(a=>!a.disbanded&&!a.travel&&a.location===n.id);
 const center=metropolitanCenter(s,n),metropolitan=['junction','gate','port'].includes(n.kind)&&center.citySize==='large';
 return `<div class="strategy-panel-body node-panel-body"><h2>${esc(n.name)}</h2>${metropolitan?`<p class="muted">隶属${infoLink('city',center.id,center.name)}</p>`:''}${armies.length?`<h3>驻军</h3>${armies.map(a=>`<p>${infoLink('army',a.id,a.name)} · ${FACTIONS[a.faction].name} · ${fmt(liveSoldiers(s,a))} 人</p>`).join('')}`:'<p class="muted">无驻军</p>'}${metropolitan?`<div class="strategy-actions">${button('map-city-inspect','查看建筑',false,`data-town="${esc(n.id)}"`)}${center.owner===playerFaction(s)?button('city-domestic','委任',false,`data-town="${esc(center.id)}"`):''}</div>`:''}</div>`;
}
