import {HISTORICAL_BATTLES} from './data/design/historical-battles.mjs';
import {BATTLE_MAPS} from './data/design/battle-maps.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {arrivalLabel,customArmyColumns} from './reinforcement-arrival.mjs';
import {armyRoster,armyStrengthMarkup,battleEventList,forceTotalsMarkup,sideFlag} from './battle-briefing.mjs';
import {validateCustomBattle,customBattleTotals,customParticipants} from './custom-battle.mjs';
export {HISTORICAL_BATTLES};
export function historicalBattleDraft(id){const b=HISTORICAL_BATTLES.find(b=>b.id===id);if(!b)throw Error('未知历史战役');return validateCustomBattle(structuredClone(b.draft));}
import {battleAtlasPreview} from './battle-environment-art.mjs';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function historicalBattleLibrary(){
 return '<section class="historical-library" aria-label="历史战役地图"><h2>历史战役地图</h2><div class="historical-map-grid">'+HISTORICAL_BATTLES.map(h=>{
  const m=BATTLE_MAPS[h.id],d=historicalBattleDraft(h.id),units=customParticipants(d).map(u=>({...u,name:OFFICER_BY_ID[u.id].name})),armies=customArmyColumns(d);
  const commander=id=>`<i data-art-portrait="${esc(id)}" aria-hidden="true"><span>${esc(OFFICER_BY_ID[id]?.name||'')}</span></i>`;
  const map=`<figure class="battle-atlas">${commander(d.ownTeamRoles.leader)}${battleAtlasPreview(m)}${commander(d.enemyTeamRoles.leader)}</figure>`;
  const names=[h.ownName,h.enemyName];
  const forces=names.map((name,side)=>forceTotalsMarkup(side,customBattleTotals(d,side),name)).join('');
  const groups=names.map((name,side)=>{
   const main=armies[side];
   const arrivals=d.reinforcements.filter(a=>a.side===side).map(a=>`
    <section class="historical-relief">
     <h5 class="briefing-army-heading">${esc(a.name)}<small class="army-arrival">${esc(arrivalLabel(a,units,armies))}</small></h5>
     ${armyRoster(a.team,a.name)}
    </section>`).join('');
   return `<section class="historical-force">
    <h4 class="briefing-army-heading">${sideFlag(side,name)}<span>先遣</span>${armyStrengthMarkup(main.team)}</h4>
    ${armyRoster(main.team,name+'先遣')}${arrivals}
   </section>`;
  }).join('');
  return `<article class="historical-map-card">${map}<div>
   <small class="battle-period"><span>公元${h.year}年</span><span>${d.battleKind==='defense'?'守城':'野战'}</span></small>
   <h3>${esc(h.name)}</h3>${forces}
   <details><summary>军团与事件</summary>
    ${battleEventList(d.events,names)}${groups}
   </details>
   <button class="button primary" data-action="historical-template" data-history="${esc(h.id)}">载入</button>
  </div></article>`;
 }).join('')+'</div></section>';
}
