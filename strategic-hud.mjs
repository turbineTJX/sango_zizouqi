import {FACTIONS} from './engine.mjs';
import {scoutLessonMarkup} from './opening-scout-lesson.mjs';
import {harvestStripMarkup} from './reward-presentation.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {isPlanning,activeBattles} from './strategic-campaign.mjs';
import {FACTION_DIRECTORIES,factionDirectoryRows} from './faction-directory.mjs';
import {icon} from './ui-icons.mjs';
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
export function factionNavigation(s){
 const cities=factionDirectoryRows(s,'city'),idleCities=cities.filter(c=>c.idle>0).length;
 return `<nav class="faction-navigation" aria-label="本势力总览">${Object.entries(FACTION_DIRECTORIES).map(([kind,label])=>button(['city','army','battle'].includes(kind)?'map-quick-open':'faction-directory',kind==='city'?`自辖城市<b><span class="city-total-count">${cities.length} 城 · </span>${idleCities?`${idleCities} 城有空闲`:'无空闲武将'}</b>`:`${label}<b>${factionDirectoryRows(s,kind).length}</b>`,`data-kind="${kind}" ${kind==='city'?`class="self-city-navigation ${idleCities?'has-idle':''}"`:''}`)).join('')}</nav>`;
}
export function strategicHUD(s,ui){
 const faction=FACTIONS[playerFaction(s)],leader=Object.values(OFFICER_BY_ID).find(o=>o.sourceId===faction.leaderSourceId),battles=activeBattles(s),blocked=!!s.finished||battles.some(b=>b.awaiting);
 const cities=factionDirectoryRows(s,'city'),idleCities=cities.filter(c=>c.idle>0).length;
 const turn=campaignTurnControl(s,ui);
 const own=playerFaction(s),pendingOffers=isPlanning(s)&&!s.finished?s.campaign.diplomacy.proposals.filter(p=>p.status==='pending'&&p.factions.includes(own)&&p.approvals[own]?.version!==p.version&&p.expiresDay>=s.campaign.day).length:0;
 return `<header class="sovereign-hud"><div class="sovereign-portrait" data-art-portrait="${esc(leader?.id)}"><span>${esc(faction.short)}</span></div><div class="sovereign-identity"><small>${campaignDate(s)}</small><h1>${esc(faction.name)}${s.campaign.allAI?'<span>观战</span>':''}</h1></div><div class="sovereign-resources"><span>${icon('coin')}各城金 <b>${n(s.gold)}</b></span><span>${icon('grain')}各城粮 <b>${n(s.grain)}</b></span></div></header>
 <div class="world-turn" aria-busy="${!!ui.campaignComputing}"><button class="turn-seal" data-action="${turn.action}" data-running="${turn.running}" ${blocked?'disabled':''}>${turn.label}</button></div>
 ${scoutLessonMarkup(s)}${harvestStripMarkup(s)}${ui.rewardMapReport?`<button class="reward-map-return" data-action="reward-return-report">返回报告</button>`:''}
 <nav class="world-commands" aria-label="势力命令">${s.campaign.allAI?button('observer-next','切换视角'):button('faction-domestic','内政')+button('scout-open','侦察')+button('faction-diplomacy',pendingOffers?`外交 · ${pendingOffers} 待批`:'外交')+button('treasure-open','宝物')}${button('campaign-battles','战役')}</nav>
 <nav class="world-toolbar" aria-label="全局功能">${s.finished?button('ending-show','整局回顾'):''}${toolbarButton('campaign-info','情报','info')}${toolbarButton('journal','日志','scroll')}${toolbarButton('settings','设置','gear')}${toolbarButton('lobby','首页','home')}</nav>
 <nav class="faction-navigation" aria-label="本势力总览">${Object.entries(FACTION_DIRECTORIES).map(([kind,label])=>{
  const quick=['city','army','battle'].includes(kind);
  const expanded=quick?`aria-expanded="${!!ui.mapDirectoryOpen&&(ui.mapQuickKind||'city')===kind}"`:'';
  return button(quick?'map-quick-open':'faction-directory',kind==='city'?`自辖城市<b><span class="city-total-count">${cities.length} 城 · </span>${idleCities?`${idleCities} 城有空闲`:'无空闲武将'}</b>`:`${label}<b>${factionDirectoryRows(s,kind).length}</b>`,`data-kind="${kind}" ${expanded} ${kind==='city'?`class="self-city-navigation ${idleCities?'has-idle':''}"`:''}`);
 }).join('')}</nav>`;
}
