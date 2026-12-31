import {canFormArmyAt} from './city-units.mjs';
import {raidAccessError} from './campaign-armies.mjs';
import {metricLabel} from './visual-metrics.mjs';
import {attributeValue,columnFace} from './page-visuals.mjs';
import {banditIntelligence,knownBanditCamps} from './bandit-state.mjs';
import {mapNode} from './map-node-data.mjs';
import {playerFaction,isPlayerControlled} from './player-faction.mjs';
import {findCampaignRoute,isPlanning} from './strategic-campaign.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {roadCost} from './road-metrics.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function banditMapMarkup(s){return knownBanditCamps(s).filter(c=>c.clearedDay===null).map(c=>{
 const n=mapNode(s,c.nodeId);
 return `<g class="bandit-map-marker" data-action="bandit-open" data-bandit-node="${esc(c.nodeId)}" data-camp="${esc(c.id)}" data-x="${n.x}" data-y="${n.y}" tabindex="0" role="button" aria-label="${esc(c.name)}，查看贼寨" transform="translate(${n.x} ${n.y})"><line data-bandit-location stroke="#73503b" stroke-width=".8" pointer-events="none"/><g data-map-glyph><rect x="-15" y="-25" width="36" height="38" fill="transparent"/><path d="M-10 7V-5L0-11 10-5V7Z" fill="#73503b" stroke="#ead8b0"/><path d="M-12-4L0-13 12-4M-4 7V0H4V7" fill="none" stroke="#ead8b0"/><path d="M8-8V-22L17-19 8-16" stroke="#692a26" fill="#a84431"/><text y="20" text-anchor="middle" fill="#f5e8c9" stroke="#463526" paint-order="stroke" stroke-width="2" font-size="10" pointer-events="none">${esc(c.name)}</text><title>${esc(c.name)} · ${c.units.length}将 · ${c.units.reduce((n,u)=>n+u.troops,0)}人</title></g></g>`;
 }).join('');}
export function banditMarkup(s,id){
 const intel=banditIntelligence(s,id);if(!intel)return {title:'贼寨',body:'<p>尚未获得此处情报。</p>'};
 const c=intel.data,view=intelligenceWorld(s),own=playerFaction(s),sources=view.cities.filter(n=>n.owner===own).map(n=>{const route=findCampaignRoute(view,n.id,c.nodeId,own);let from=n.id,cost=0;for(const to of route||[]){cost+=roadCost(view,from,to);from=to;}return {n,route,cost};}).filter(x=>x.route).sort((a,b)=>a.cost-b.cost||a.n.id.localeCompare(b.n.id)).map(x=>x.n);
 const units=c.units.map(u=>`<details><summary><span class="bandit-officer-heading"><span class="workbench-portrait" data-art-portrait="${esc(u.id)}"><span>${esc(u.name.slice(-1))}</span></span><span>${esc(u.name)} · ${u.level}级 · ${TROOP_DESIGNS[u.type].name} ${u.troops}人</span></span></summary><p>字${esc(u.courtesy)} · ${u.sex===1?'女':'男'}</p><dl class="info-fields">${[['leadership','统率'],['force','武力'],['intellect','智力'],['politics','政治'],['charm','魅力']].map(([k,label])=>`<div><dt>${columnFace(label)}</dt><dd>${attributeValue(u[k])}</dd></div>`).join('')}</dl></details>`).join('');
 const access=raidAccessError(view,c.nodeId,own);
 const sourceButton=n=>{
  const blocked=access||(!canFormArmyAt(s,n.id,own)?'正被围攻，暂不能出击':'');
  return `<button class="button secondary" ${blocked?'disabled':''} data-action="campaign-pick" data-task="expedition" data-town="${esc(n.id)}" data-bandit-target="${esc(c.nodeId)}"><b>${esc(n.name)}${n.id===c.nodeId?' · 本地出击':''}</b><small>${blocked||'驻城部队 '+n.units.filter(u=>!u.mission&&!u.scouting&&u.troops>0).length+' 队'}</small></button>`;
 };
 const commands=c.clearedDay===null&&isPlanning(s)&&isPlayerControlled(s,own)?`<h3>选择出兵地</h3><div class="command-choices">${sources.slice(0,4).map(sourceButton).join('')||'<p>没有可达的己方城市。</p>'}</div>${sources.length>4?`<details><summary>其它城市</summary><div class="command-choices">${sources.slice(4).map(sourceButton).join('')}</div></details>`:''}`:'';
 const stock=c.clearedDay===null?`<p>寨库 ${metricLabel('金')} ${c.gold}　${metricLabel('粮')} ${c.grain} · 战后缴获余量</p><p class="muted">${c.engaged?'已交战，守军与寨库不再增长。':'贼众可能聚兵招将，战乱附近尤甚。首次交战后停止扩编。'}${intel.day<s.campaign.day?' 这是旧报，可再派斥候查探。':''}</p>`:'';
 return {title:c.name,body:`<p>${campaignDate(s,{day:intel.day})}情报 · ${c.clearedDay===null?`${c.units.length}将，${c.units.reduce((n,u)=>n+u.troops,0)}人${c.reserves?` · 含后备 ${c.reserves} 队`:''}`:'已平定'}</p>${stock}${units}${commands}${c.clearedDay===null&&!isPlanning(s)&&isPlayerControlled(s,own)?'<p class="muted">执行中</p>':''}`};
}
