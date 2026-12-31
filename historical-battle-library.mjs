import {capacityLine} from './visual-metrics.mjs';
import {HISTORICAL_BATTLES} from './data/design/historical-battles.mjs';
import {BATTLE_MAPS} from './data/design/battle-maps.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {arrivalLabel,customArmyColumns} from './reinforcement-arrival.mjs';
import {battleEventSummary} from './battle-events.mjs';
import {validateCustomBattle,customBattleTotals,customParticipants,customRoles} from './custom-battle-rules.mjs';
import {terrainAreaPath,ENVIRONMENT_WIDTH,ENVIRONMENT_HEIGHT} from './battle-environment-art.mjs';
import {hexCenter} from './hex-grid.mjs';
import {campaignLessons} from './campaign-lessons.mjs';
import {battleDays} from './player-time.mjs';
export {HISTORICAL_BATTLES};
export function historicalBattleDraft(id){const b=HISTORICAL_BATTLES.find(b=>b.id===id);if(!b)throw Error('未知历史战役');return validateCustomBattle(structuredClone(b.draft));}
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const terrainInks={forest:'#566e55',hill:'#9b8b65',rock:'#786c58',marsh:'#86978a',water:'#638a8a',bridge:'#e3cb9c'};
const maps=new Map();

function terrainPreview(id){
 if(maps.has(id))return maps.get(id);
 const map=BATTLE_MAPS[id];
 const patches=Object.entries(terrainInks).map(([type,fill])=>{
  const path=terrainAreaPath(map.tiles,[type]);
  return path?`<path d="${path}" fill="${fill}"/>`:'';
 }).join('');
 const paths=map.roads.map(road=>{
  const points=road.map(([x,y])=>{
   const point=hexCenter(x,y);
   return `${Math.round(point.x*ENVIRONMENT_WIDTH)},${Math.round(point.y*ENVIRONMENT_HEIGHT)}`;
  }).join(' ');
  return `<polyline points="${points}" fill="none" stroke="#725d40" stroke-width="5" stroke-dasharray="12 9"/>`;
 }).join('');
 const art=`<svg viewBox="0 0 ${ENVIRONMENT_WIDTH} ${ENVIRONMENT_HEIGHT}" aria-hidden="true"><g id="history-terrain-${id}"><rect width="${ENVIRONMENT_WIDTH}" height="${ENVIRONMENT_HEIGHT}" fill="#c8b991"/>${patches}${paths}</g></svg>`;
 maps.set(id,art);
 return art;
}

export function historicalBattleLibrary(completed=[]){
 const cards=campaignLessons.map((lesson,index)=>{
  const h=HISTORICAL_BATTLES.find(b=>b.id===lesson.id);
  const d=historicalBattleDraft(h.id),commander=customRoles(d,'ownTeam').leader;
  const names=team=>team.map(u=>esc(OFFICER_BY_ID[u.id].name)).join('、');
  const units=customParticipants(d).map(u=>({...u,name:OFFICER_BY_ID[u.id].name})),armies=customArmyColumns(d);
  const totals=[customBattleTotals(d,0),customBattleTotals(d,1)],scale=Math.max(...totals.map(v=>v.troops));
  const forces=[h.ownName,h.enemyName].map((name,side)=>{
   const f=totals[side];
   return `<tr class="${side?'opposing':'friendly'}"><th scope="row">${esc(name)}</th><td>${f.troops.toLocaleString()}${capacityLine(f.troops,scale)}</td><td>${f.units}</td><td>${f.reinforcementUnits}</td></tr>`;
  }).join('');
  return `<article class="historical-map-card">
   <header class="history-cover" data-land="${BATTLE_MAPS[h.id].terrain}">
    <div class="history-cover-map battle-atlas" aria-hidden="true">${terrainPreview(h.id)}</div>
    <div class="history-commander" data-art-portrait="${commander}" data-art-scene="portrait" aria-hidden="true"></div>
    <div class="history-title"><time>第 ${index+1} 战 · ${h.year} 年</time><h3>${esc(h.name)}</h3><span>${lesson.skill}${completed.includes(h.id)?' · 已通关':''}</span></div>
   </header>
   <div class="history-ledger">
    <table><thead><tr><th scope="col">军团</th><th scope="col">兵力</th><th scope="col">部队</th><th scope="col">援军</th></tr></thead><tbody>${forces}</tbody></table>
    <details><summary>军团与事件</summary><div class="history-map-detail"><svg viewBox="0 0 ${ENVIRONMENT_WIDTH} ${ENVIRONMENT_HEIGHT}" role="img" aria-label="${esc(BATTLE_MAPS[h.id].name)}地形预览"><use href="#history-terrain-${h.id}"/></svg><b>${esc(BATTLE_MAPS[h.id].name)}</b></div>
     <p><b>${esc(h.ownName)}</b>　${names(d.ownTeam)}</p><p><b>${esc(h.enemyName)}</b>　${names(d.enemyTeam)}</p>
     ${d.reinforcements.map(a=>`<section><b>${esc(a.name)}</b><p>${esc(a.side?h.enemyName:h.ownName)}</p><p>${esc(arrivalLabel(a,units,armies))}</p><p>${names(a.team)}</p></section>`).join('')}
     ${d.events.map(e=>`<p>${esc(battleEventSummary(e))}</p>`).join('')}
    </details>
    <div class="history-course-actions">${d.holdUntil?`<p>守住城门 ${battleDays(d.holdUntil)} 天</p>`:''}<button class="button primary" data-action="begin-lesson" data-lesson="${h.id}" aria-label="进入${esc(h.name)}布阵">进入布阵</button><button class="text-button" data-action="historical-template" data-history="${h.id}" aria-label="调整${esc(h.name)}剧本">调整剧本</button></div>
   </div></article>`;
 }).join('');
 return `<section class="historical-library" aria-label="历史战役地图"><h1>历史战役</h1><div class="historical-map-grid">${cards}</div></section>`;
}
