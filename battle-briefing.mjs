import {capacityLine} from './visual-metrics.mjs';
import {HISTORICAL_BATTLES} from './data/design/historical-battles.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {BATTLE_EVENTS} from './battle-events.mjs';
import {battleDays} from './player-time.mjs';
import {statusIcon,STATUS_DISPLAY} from './status-display.mjs';
import {icon} from './ui-icons.mjs';

const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function troopBudgetMarkup(total,available,{setup=false,showAssigned=true}={}){
 const field=(label,count)=>`<div><dt>${label}</dt><dd><strong>${count.toLocaleString()}</strong> 人${label==='我方总预备兵'?'':capacityLine(count,total)}</dd></div>`;
 return `<dl class="troop-budget" ${setup?'data-scenario-budget':'data-custom-budget-summary'}>
  ${field('我方总预备兵',total)}
  ${showAssigned?field('已编制',total-available):''}
  ${field('可用',Math.max(0,available))}
 </dl>`;
}

// The map alone does not identify a historical army. Match both starting
// rosters in either orientation, otherwise identify each side by its leader.
export function battleSideNames(draft){
 const keys=['ownTeam','enemyTeam'];
 const history=!draft.mapData&&HISTORICAL_BATTLES.find(h=>h.id===draft.mapId);
 if(history){
  const same=(a,b)=>a.length===b.length&&a.every(u=>b.some(other=>u.id===other.id));
  const {ownTeam,enemyTeam}=history.draft;
  if(same(draft.ownTeam,ownTeam)&&same(draft.enemyTeam,enemyTeam))return [history.ownName,history.enemyName];
  if(same(draft.ownTeam,enemyTeam)&&same(draft.enemyTeam,ownTeam))return [history.enemyName,history.ownName];
 }
 return keys.map(key=>OFFICER_BY_ID[draft[key+'Roles']?.leader??draft[key][0].id].name+'军');
}

export function sideFlag(side,label=side?'敌军':'我军'){
 const relation=side?'敌军':'我军';
 const accessible=label===relation?'':` role="img" aria-label="${relation}，${esc(label)}"`;
 return `<span class="army-flag ${side?'opposing':'friendly'}" title="${relation}"${accessible}>${icon(side?'pennant':'flag')}${esc(label)}</span>`;
}

export function armyRoster(team,label){
 return `<ul class="army-roster" aria-label="${esc(label)}">${team.map(({id})=>{
  const name=OFFICER_BY_ID[id].name;
  return `<li><span class="roster-face" data-art-portrait="${esc(id)}" aria-hidden="true"><span>${esc(name.slice(-1))}</span></span><span class="roster-name">${esc(name)}</span></li>`;
 }).join('')}</ul>`;
}

export function forceTotalsMarkup(side,{units,troops,reinforcementUnits},label){
 return `<div class="force-totals">${sideFlag(side,label)}<span>${troops.toLocaleString()} 人</span><span>${units} 队</span><span>援军 ${reinforcementUnits} 队</span></div>`;
}

export function armyStrengthMarkup(team,capacity=false){
 const troops=team.reduce((n,u)=>n+u.troops,0);
 return `<small class="army-strength"><span>${team.length}${capacity?' / 10':''} 队</span><span>${troops.toLocaleString()} 人</span></small>`;
}

function eventIcons(e){
 return (BATTLE_EVENTS[e.kind]?.statuses||[]).map(key=>{
  const name=esc(STATUS_DISPLAY[key].name);
  return `<span class="event-status" role="img" title="${name}" aria-label="${name}">${statusIcon(key)}</span>`;
 }).join('');
}

export function battleEventList(events=[],sideNames=[]){
 if(!events.length)return '';
 return `<section class="battle-schedule"><h3>战役事件</h3><ul>${events.map(e=>`
  <li><strong>${eventIcons(e)}${esc(BATTLE_EVENTS[e.kind]?.name||'事件')}</strong>
   ${sideFlag(e.side,sideNames[e.side])}
   <span>开战后 <b>${battleDays(e.tick)}</b> 天</span>
   <span>持续 <b>${battleDays(e.duration)}</b> 天</span>
  </li>`).join('')}</ul></section>`;
}

export function battleEventsMarkup(draft){
 return '<section class="custom-events" aria-label="定时战役事件"><h3>定时战役事件</h3>'+(draft.events||[]).map((e,i)=>`<article class="custom-team"><div class="custom-options"><label><span class="event-kind">事件${eventIcons(e)}</span><select data-custom-event="kind" data-index="${i}">${Object.entries(BATTLE_EVENTS).map(([id,d])=>`<option value="${id}" ${e.kind===id?'selected':''}>${d.name}</option>`).join('')}</select></label><label>目标<select data-custom-event="side" data-index="${i}"><option value="1" ${e.side===1?'selected':''}>敌军</option><option value="0" ${e.side===0?'selected':''}>我军</option></select></label><label>开战后（天）<input type="number" min="1" max="${Math.max(1,battleDays(draft.limit??480)-1)}" data-custom-event="tick" data-index="${i}" value="${battleDays(e.tick)}"></label><label>持续（天）<input type="number" min="1" max="83" data-custom-event="duration" data-index="${i}" value="${battleDays(e.duration)}"></label><button class="button secondary" data-action="custom-event-remove" data-index="${i}">移除</button></div></article>`).join('')+'<button class="button secondary" data-action="custom-event-add" '+((draft.events||[]).length>=32?'disabled':'')+'>新增事件</button></section>';
}
