import {FACTIONS} from './engine.mjs';
import {FACTION_STRATEGIES} from './ai-policy/faction-methods.mjs';
import {scoutLessonMarkup} from './opening-scout-lesson.mjs';
import {scoutOrigins} from './scouting-options.mjs';
import {staffingCoverage} from './domestic-staffing.mjs';
import {domesticPriority} from './domestic-state.mjs';
import {DIRECTIONS} from './domestic-designs.mjs';
import {scoutAssignments,scoutJourney} from './scouting-state.mjs';
import {mapNode} from './map-node-data.mjs';
import {harvestStripMarkup} from './reward-presentation.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {awaitsPlayerReply} from './diplomatic-labels.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {isPlanning,activeBattles} from './strategic-campaign.mjs';
import {FACTION_DIRECTORIES,factionDirectoryCounts,mapDirectoryData} from './faction-directory.mjs';
import {icon} from './ui-icons.mjs';
import {turnPlanBadge} from './turn-plan-view.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>Math.round(v).toLocaleString('zh-CN');
const button=(action,label,extra='')=>`<button data-action="${action}" ${extra}>${label}</button>`;
const toolbarButton=(action,label,symbol)=>button(action,icon(symbol),`class="toolbar-icon-button" title="${label}" aria-label="${label}"`);
export function campaignTurnControl(s,ui){
 const planning=isPlanning(s),running=!ui.paused&&(ui.campaignComputing||!planning);
 return {action:planning&&!ui.campaignComputing?'campaign-begin':'campaign-run',running:!!running,label:running?'暂停':'进行'};
}

// While the worker starts a turn, the committed world still says "planning".
export function mapPlayback(s,ui){
 const running=!s.finished&&(!!ui.campaignComputing||ui.paused===false);
 return {running,action:!running&&isPlanning(s)?'campaign-begin':'campaign-run',label:running?'暂停':'进行'};
}
export function factionNavigation(s,ui={},directory=mapDirectoryData(s)){
 const {idleCities}=directory,counts=factionDirectoryCounts(s,directory);
 const cityLabel=`城市<b>${idleCities}/${counts.city}</b>`;
 const cityHint=`共 ${counts.city} 座城，${idleCities} 座有空闲武将`;
 return `<nav class="faction-navigation" aria-label="本势力总览">${Object.entries(FACTION_DIRECTORIES).map(([kind,label])=>{
  const quick=['city','army','battle'].includes(kind);
  const expanded=quick?`aria-expanded="${!!ui.mapDirectoryOpen&&(ui.mapQuickKind||'city')===kind}"`:'';
  const cityAttrs=kind==='city'?`class="self-city-navigation${idleCities?' has-idle':''}" title="${cityHint}" aria-label="城市，${cityHint}"`:'';
  return button(quick?'map-quick-open':'faction-directory',kind==='city'?cityLabel:`${label}<b>${counts[kind]}</b>`,`data-kind="${kind}" ${expanded} ${cityAttrs}`);
 }).join('')}</nav>`;
}
function managementCommands(pendingOffers){
 const notice=pendingOffers?`<span class="pending-offers">${pendingOffers}</span>`:'';
 const attrs=pendingOffers?`title="${pendingOffers} 项外交提案待批" aria-label="外交，${pendingOffers} 项提案待批"`:'';
 return button('faction-domestic','内政')+button('scout-open','侦察')+button('faction-diplomacy','外交'+notice,attrs)+button('treasure-open','宝物');
}
function openingPlan(s,ui){
 const c=s.campaign;
 if(!c.scenarioId||c.allAI||!isPlanning(s)||c.day!==(c.startDay??1)||c.openingScoutLesson)return '';
 const own=playerFaction(s),{total,appointed,covered}=staffingCoverage(s,own);
 if(!total)return '';
 const tasks=scoutAssignments(s).filter(t=>t.faction===own);
 const choice=(action,title,fields,done,attrs='')=>button(action,
  `${icon(done?'check':action==='opening-scout'?'pennant':'people')}<span><strong>${esc(title)}</strong><span class="opening-facts">${fields.map(f=>'<span>'+esc(f)+'</span>').join('')}</span></span>${icon('chevron')}`,
  `class="opening-choice" data-ordered="${done}" ${attrs}`);
 let scout='';
 if(tasks.length){
  const task=tasks[0],trip=scoutJourney(s,task.location,task.route,task.progress);
  scout=choice('opening-scout',tasks.length===1?'侦察'+mapNode(s,task.targetCity).name:'侦察任务',
   tasks.length===1?['待出发',trip.days+'天',task.paidGold+'金']:['已派遣',tasks.length+'队'],true);
 }else{
  const route=scoutOrigins(s)[0];
  if(route)scout=choice('opening-scout',route.unknown?'探明'+route.target.name+'守军':(route.thisTurn?'本旬查探':'查探')+route.target.name,
   [route.city.name+'出发',route.days+'天',route.gold+'金',...(!route.idle?['需改任']:[])],false,`data-town="${esc(route.city.id)}"`);
 }
 const staff=choice('opening-domestic',appointed?'内政 '+appointed:'安排内政',
  domesticPriority(s).slice(0,2).map(key=>DIRECTIONS[key]+' '+covered(key)+'/'+total+'城'),!!appointed);
 const toggle=button('opening-toggle','首旬筹划'+icon('chevron'),`class="opening-toggle" aria-expanded="${!ui.openingFolded}"`);
 return `<aside class="opening-plan" aria-label="首旬筹划" data-ready="${!!appointed&&(!scout||!!tasks.length)}">${toggle}${ui.openingFolded?'':scout+staff}</aside>`;
}
import {factionLord} from './faction-lord.mjs';
export function strategicHUD(s,ui,approach='balanced',directory){
 const faction=FACTIONS[playerFaction(s)],leader=OFFICER_BY_ID[factionLord(s,playerFaction(s))],battles=activeBattles(s),blocked=!!s.finished||battles.some(b=>b.awaiting);
 const turn=campaignTurnControl(s,ui);
 const pendingOffers=s.campaign.diplomacy.proposals.filter(p=>awaitsPlayerReply(s,p)).length;
 const diplomacyPreview=pendingOffers?button('diplomacy-preview','提议','title="查看外交提议" aria-label="查看外交提议"'):'';
 const observer=s.campaign.allAI?`<span>观战 · ${FACTION_STRATEGIES[approach].name}</span>`:'';
 return `<header class="sovereign-hud"><div class="sovereign-portrait" title="${esc(leader?.name||'等候继任')}" data-art-portrait="${esc(leader?.id||'')}"><span>${esc(faction.short)}</span></div><div class="sovereign-identity"><small>${campaignDate(s)}</small><h1>${esc(s.campaign.court?.rulers[playerFaction(s)]&&leader?leader.name:faction.name)}${observer}</h1></div><div class="sovereign-resources"><span title="各城金钱合计">${icon('coin')}金钱 <b>${n(s.gold)}</b></span><span title="各城粮草合计">${icon('grain')}粮草 <b>${n(s.grain)}</b></span></div></header>
 <div class="world-turn" aria-busy="${!!ui.campaignComputing}"><button class="turn-seal" data-action="${turn.action}" data-running="${turn.running}" ${blocked?'disabled':''}>${turn.label}</button>${turnPlanBadge(s,ui)}</div>
 ${scoutLessonMarkup(s)}${harvestStripMarkup(s)}${ui.rewardMapReport?`<button class="reward-map-return" data-action="reward-return-report">返回报告</button>`:''}
 <nav class="world-commands" aria-label="势力命令">${s.campaign.allAI?button('observer-next','切换视角'):isPlanning(s)?managementCommands(pendingOffers):diplomacyPreview}${button('campaign-battles','战役')}</nav>
 <nav class="world-toolbar" aria-label="全局功能">${s.finished?button('ending-show','整局回顾'):''}${toolbarButton('campaign-info','情报','info')}${toolbarButton('journal','日志','scroll')}${toolbarButton('settings','设置','gear')}${toolbarButton('lobby','首页','home')}</nav>
 ${factionNavigation(s,ui,directory)}${openingPlan(s,ui)}`;
}
