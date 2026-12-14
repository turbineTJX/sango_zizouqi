import {atlasOverviewMarkup} from './ancient-atlas-terrain.mjs';
import {assetCatalog} from './asset-catalog.mjs';
import {NATIONAL_MAP_COUNTS,NATIONAL_FACTIONS,BUILTIN_SCENARIOS,nationalScenario,campaignDate,nationalWorld,nationalRoster,registerCustomScenario,hanOfficerLibrary} from './national-scenarios.mjs';
import {HAN_OPENINGS} from './data/design/han-openings.mjs';
import {OFFICER_BY_ID,withOfficerLibrary} from './officer-catalog.mjs';
import {offersScoutLesson} from './opening-scout-lesson.mjs';
import {icon} from './ui-icons.mjs';
import {sortRows,sortHeader} from './list-sort.mjs';
import {OFFICER_STATS} from './strategic-roster.mjs';
import {geographyLabels} from './national-geography.mjs';
import {citySizeName,cityMarkerShape} from './city-classification.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sizeLabel=c=>c.citySize==='small'?'小城':citySizeName(c);
function scenarioCounts(world){
 const large=world.cities.filter(c=>c.citySize==='large').length;
 return `<dl class="scenario-counts"><div><dt>大城</dt><dd>${large}</dd></div><div><dt>小城</dt><dd>${world.cities.length-large}</dd></div><div><dt>关隘</dt><dd>${NATIONAL_MAP_COUNTS.gate}</dd></div><div><dt>港口</dt><dd>${NATIONAL_MAP_COUNTS.port}</dd></div></dl>`;
}
const leader=f=>OFFICER_BY_ID[NATIONAL_FACTIONS[f].leaderId]||Object.values(OFFICER_BY_ID).find(u=>u.sourceId===NATIONAL_FACTIONS[f].leaderSourceId)||Object.values(OFFICER_BY_ID).find(u=>u.name===NATIONAL_FACTIONS[f].name);
function map(spec,selected,w=nationalWorld(spec.id)){
 // Labels extend east. Draw eastern markers last so nearby names cannot intercept a city click.
 const cities=w.cities.filter(c=>c.kind==='city').sort((a,b)=>a.x-b.x);
 const markers=cities.map(c=>{
  const f=NATIONAL_FACTIONS[c.owner],active=selected===c.owner;
  const enabled=selected!==undefined&&spec.factions.includes(c.owner);
  const action=enabled?`role="button" tabindex="0" data-action="select-national-faction" data-faction="${c.owner}" aria-label="选择${esc(f.name)}，${esc(c.name)}，${sizeLabel(c)}"`:'';
  const radius=c.citySize==='small'?(active?13:9):(active?19:13);
  const shape=cityMarkerShape(c,radius,`fill="${f?.color||'#777061'}" stroke="${active?'#ffe598':'#c6b891'}" stroke-width="3"`);
  return `<g ${action} opacity="${selected&&!active?'.45':'1'}">
   <g data-selection-city="${c.id}" data-city-size="${c.citySize}" transform="translate(${c.x} ${c.y})">${shape}</g>
   <text x="${c.x+23}" y="${c.y+6}" fill="#fff0cc" font-size="18" paint-order="stroke" stroke="#302b24" stroke-width="3">${esc(c.name)}</text>
  </g>`;
 }).join('');
 const spring=assetCatalog.atlasPaint?.spring;
 const landscape=spring?`<image width="1024" height="1024" href="${esc(spring.url)}" pointer-events="none"/>`:'';
 return `<svg class="selection-map" viewBox="0 0 1024 1024" aria-label="${esc(spec.name)}势力分布">${atlasOverviewMarkup('selection-land')}${landscape}${geographyLabels()}${markers}</svg>`;
}
const footer=`<footer class="selection-footer"><span>占领全部 ${NATIONAL_MAP_COUNTS.city} 座城市</span><button class="text-button" data-action="load">读取存档</button><button class="text-button" data-action="settings">设置</button></footer>`;
// Exact imports of the two distributed Han packages are superseded. Keep
// their saved games, editor documents and every modified work addressable.
const hanImports=new Set([
  "custom-play:han-garrisons-v1-guandu-200:91fe8bd1-45dde28f",
  "custom-play:han-regional-v1-guandu-200:182409af-f4046a13",
  "custom-play:han-garrisons-v1-heroes-251:e2f9f63c-23026fb0",
  "custom-play:han-regional-v1-heroes-251:c5e5ff91-dd4956d",
  "custom-play:han-garrisons-v1-coalition-190:de743fe9-904a6483",
  "custom-play:han-regional-v1-coalition-190:adbea805-7384950b",
  "custom-play:han-garrisons-v1-warlords-194:765026ff-9716ebbd",
  "custom-play:han-regional-v1-warlords-194:d4d758f4-3e16c412",
  "custom-play:han-garrisons-v1-red-cliffs-208:cedd90e3-731a65d1",
  "custom-play:han-regional-v1-red-cliffs-208:87971487-71ce65d5",
  "custom-play:han-garrisons-v1-hanzhong-219:f6d837fa-3f5a6362",
  "custom-play:han-regional-v1-hanzhong-219:42738df5-ada1ca03",
  "custom-play:han-garrisons-v1-all-heroes-251:3b5d6419-1985764d",
  "custom-play:han-regional-v1-all-heroes-251:9aed3895-880c109f"
]);
for(const row of Object.values(HAN_OPENINGS))hanImports.add(row.runtimeId);

export function nationalLobby(resume,draft={},customDocuments=[]){
 // A previous manual import of the exact same snapshot needs only one row.
 // Edits and copies have different runtime IDs and remain selectable.
 const scenarios=[...BUILTIN_SCENARIOS];
 for(const doc of customDocuments){
  const id=registerCustomScenario(doc);
  if(!hanImports.has(id)&&!scenarios.some(s=>s.id===id))scenarios.push(nationalScenario(id));
 }
 const selected=nationalScenario(draft.scenarioId)?.customDocument;
 const render=()=>nationalLobbyInCatalog(resume,draft,scenarios);
 return selected?withOfficerLibrary(selected.officerLibrary,render):render();
}
function scenarioRow(s,current){
 const kind=s.series?'历代':s.customDocument?'自建':s.kind==='fictional'?'架空':'历史改编';
 return `<button class="scenario-ribbon" data-action="select-national-scenario" data-scenario="${s.id}"${current?' aria-current="true"':''}><span>${kind}</span><strong>${s.year} 年　${esc(s.name)}</strong></button>`;
}
export function bindScenarioPreviews(root,decorate){
 const list=root.querySelector('.scenario-scroll'),figure=root.querySelector('.scenario-landscape');
 if(!list||!figure)return;
 const current=list.querySelector('[aria-current]');
 if(current)current.scrollIntoView({block:'nearest'});
 const preview=event=>{
  const row=event.target.closest('.scenario-ribbon');
  if(!row||figure.dataset.scenarioPreview===row.dataset.scenario)return;
  const spec=nationalScenario(row.dataset.scenario);
  if(!spec)return;
  const render=()=>{
   const world=nationalWorld(spec.id);
   figure.querySelector('.selection-map').outerHTML=map(spec,undefined,world);
   figure.querySelector('.scenario-counts').outerHTML=scenarioCounts(world);
   figure.querySelector('.scenario-portraits').outerHTML=portraits(spec);
   decorate?.(figure);
  };
  if(spec.customDocument)withOfficerLibrary(spec.customDocument.officerLibrary,render);
  else render();
  list.querySelector('[aria-current]')?.removeAttribute('aria-current');
  row.setAttribute('aria-current','true');
  figure.dataset.scenarioPreview=spec.id;
 };
 list.addEventListener('pointerover',preview);
 list.addEventListener('focusin',preview);
}
function nationalLobbyInCatalog(resume,draft,scenarios){
 const spec=nationalScenario(draft.scenarioId)||BUILTIN_SCENARIOS[0],forceStep=draft.step==='faction',selected=spec.factions.includes(draft.faction)?draft.faction:null;
 const nav=`<header class="selection-header"><h1>${forceStep?(draft.allAI?'选择视角':'选择势力'):'选择剧本'}</h1>${forceStep?`<span>${spec.year} 年 · ${esc(spec.name)}</span>`:''}<button class="text-button" data-action="${forceStep?'national-back':'lobby'}">${forceStep?'返回剧本':'返回'}</button>${!forceStep?'<button class="button secondary" data-action="scenario-editor">剧本编辑器</button>':''}</header>`;
 const world=nationalWorld(spec.id);
 if(!forceStep)return `<main class="campaign-lobby national-lobby selection-screen">${nav}
  <section class="scenario-stage"><div class="scenario-scroll">
   ${scenarios.map(s=>scenarioRow(s,s.id===draft.scenarioId)).join('')}
   ${resume?`<button class="scenario-continue" data-action="continue-national">${resume.allAI?'继续观战':'继续游戏'} · ${esc(nationalScenario(resume.scenarioId)?.name)}<small>${esc(NATIONAL_FACTIONS[resume.playerFaction]?.name)} · 第 ${resume.day} 天</small></button>`:''}
  </div><div class="scenario-landscape" data-scenario-preview="${esc(spec.id)}">${map(spec,undefined,world)}${portraits(spec)}
   <aside>${scenarioCounts(world)}</aside>
  </div></section>${footer}</main>`;
 const observer=!!draft.allAI;
 const f=selected&&NATIONAL_FACTIONS[selected];
 let force;
 if(selected)try{force=openingForce(spec,selected,world);}catch{ /* The edited roster may be invalid for this year. */ }
 return `<main class="campaign-lobby national-lobby selection-screen">${nav}
  <section class="force-stage">
   <div class="force-showcase">${selected?`
    <div class="ruler-portrait" data-art-portrait="${esc(leader(selected)?.id)}" data-art-scene="detail"><span>${esc(f.short)}</span></div>
    <div class="force-summary"><h2>${esc(f.name)}</h2>
     ${force?`<div class="force-numbers">${forceTabs(force,(key,label,count)=>`<button class="button secondary" data-action="national-detail" data-tab="${key}" aria-haspopup="dialog">${label}<b>${count}</b>${icon('chevron')}</button>`)}</div>`:'<p role="alert">武将年代不符</p>'}
    </div>`:portraits(spec)}
   </div>
   <div class="force-map">${map(spec,selected,world)}<small>□ 大城　○ 小城</small></div>
  </section>
  <nav class="ruler-strip" aria-label="${observer?'选择视角':'选择势力'}">${spec.factions.map(id=>{
   const ruler=NATIONAL_FACTIONS[id];
   return `<button data-action="select-national-faction" data-faction="${id}" aria-label="选择${esc(ruler.name)}" aria-pressed="${selected===id}" style="--force-color:${ruler.color}"><i data-art-portrait="${esc(leader(id)?.id)}"><span>${esc(ruler.short)}</span></i><b>${esc(ruler.name)}</b></button>`;
  }).join('')}</nav>
  <section class="selection-confirm">
   <label><input id="national-observer" type="checkbox" ${observer?'checked':''}>观战</label>
   <button class="button primary" data-action="launch-national" ${force?'':'disabled'}>${observer?'开始观战':'开始游戏'}</button>
  </section>${footer}</main>`;
}

function portraits(spec){
 return `<div class="scenario-portraits" aria-hidden="true">${spec.factions.slice(0,3).map(id=>`<div data-art-portrait="${esc(leader(id)?.id)}" data-art-scene="portrait"><span>${esc(NATIONAL_FACTIONS[id].name)}</span></div>`).join('')}</div>`;
}

function openingForce(spec,faction,world){
 const officers=nationalRoster(spec.id,world.cities).filter(o=>o.faction===faction);
 return {cities:world.cities.filter(c=>c.owner===faction),officers};
}

const forceTabs=(force,button)=>[['cities','城池'],['officers','武将']].map(([key,label])=>button(key,label,force[key].length)).join('');

// Keep this preview separate from the active campaign, including its officer library.
export function nationalDetail({scenarioId,faction},tab){
 const spec=nationalScenario(scenarioId);
 if(!spec?.factions.includes(faction)||!['cities','officers'].includes(tab))return null;
 function preview(){
  const {cities,officers}=openingForce(spec,faction,nationalWorld(scenarioId));
  const places=new Map(cities.map(c=>[c.id,{name:c.name,province:c.province,size:sizeLabel(c),count:0}]));
  const rows=officers.map(o=>{
   const city=places.get(o.cityId),u=OFFICER_BY_ID[o.id];
   if(city)city.count++;
   return {name:u.name,place:city?.name,...Object.fromEntries(OFFICER_STATS.map(([key])=>[key,u[key]]))};
  });
  return {name:NATIONAL_FACTIONS[faction].name,cities:[...places.values()],officers:rows,tab};
 }
 return withOfficerLibrary(spec.customDocument?.officerLibrary??hanOfficerLibrary(),preview);
}

export function nationalDetailMarkup(detail){
 const {tab,query='',direction='desc'}=detail,cities=tab==='cities';
 const columns=cities?[['name','城池'],['province','地域'],['size','规模'],['count','驻将']]:[['name','姓名'],['place','驻地'],...OFFICER_STATS];
 const sort=detail.sort||(cities?'count':'leadership'),placeholder=cities?'城名或地域':'姓名或驻地';
 const keyword=query.trim();
 const rows=detail[tab].filter(r=>[r.name,cities?r.province:r.place].some(v=>v?.includes(keyword)));
 const tabs=forceTabs(detail,(key,label,count)=>`<button data-action="national-detail" data-tab="${key}" aria-pressed="${tab===key}">${label} ${count}</button>`);
 return `<section class="opening-directory">
  <div class="opening-filters"><nav class="directory-tabs" aria-label="势力详情">${tabs}</nav>
   <input id="national-query" type="search" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(query)}">
  </div>
  <div class="personnel-table-wrap"><table class="personnel-table"><thead><tr>${columns.map(([key,label])=>sortHeader('national',key,label,sort,direction)).join('')}</tr></thead>
   <tbody>${sortRows(rows,sort,direction,(row,key)=>row[key]).map(row=>`<tr>${columns.map(([key])=>`<td>${esc(row[key]??'—')}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${columns.length}">无匹配结果</td></tr>`}</tbody>
  </table></div>
 </section>`;
}
