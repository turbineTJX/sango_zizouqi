import {factionFlag} from './visual-metrics.mjs';
import {atlasOverviewMarkup} from './ancient-atlas-terrain.mjs';
import {assetCatalog} from './asset-catalog.mjs';
import {NATIONAL_MAP_COUNTS,NATIONAL_FACTIONS,BUILTIN_SCENARIOS,nationalScenario,campaignWorld as nationalWorld,nationalRoster,nationalPersonnel,registerCustomScenario,hanOfficerLibrary} from './national-scenarios.mjs';
import {scenarioDateNumber} from './scenario-date.mjs';
import {HAN_OPENINGS} from './data/design/han-openings.mjs';
import {OFFICER_BY_ID,withOfficerLibrary} from './officer-catalog.mjs';
import {icon} from './ui-icons.mjs';
import {sortRows,sortHeader} from './list-sort.mjs';
import {OFFICER_STATS} from './strategic-roster.mjs';
import {geographyLabels} from './national-geography.mjs';
import {citySizeName,cityMarkerShape} from './city-classification.mjs';
import {FACTION_STRATEGIES,validApproach} from './ai-policy/faction-methods.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sizeLabel=c=>c.citySize==='small'?'府':citySizeName(c);
function scenarioCounts(world){
 const large=world.cities.filter(c=>c.citySize==='large').length;
 return `<dl class="scenario-counts"><div><dt>主城</dt><dd>${large}</dd></div><div><dt>府</dt><dd>${world.cities.length-large}</dd></div><div><dt>关隘</dt><dd>${NATIONAL_MAP_COUNTS.gate}</dd></div><div><dt>港口</dt><dd>${NATIONAL_MAP_COUNTS.port}</dd></div></dl>`;
}
const leader=f=>NATIONAL_FACTIONS[f].leaderId||Object.values(OFFICER_BY_ID).find(u=>u.sourceId===NATIONAL_FACTIONS[f].leaderSourceId)?.id;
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
const footer=`<footer class="selection-footer"><span>占领全部主城</span><button class="text-button" data-action="load">读取存档</button><button class="text-button" data-action="settings">设置</button></footer>`;
// Exact imports of the two distributed Han packages are superseded. Keep
// their saved games, editor documents and every modified work addressable.
const hanImports=new Set([
  "custom-play:han-guandu-200:41c6424a-4faadd3c",
  "custom-play:han-heroes-251:2a393e78-67c1bcd8",
  "custom-play:han-coalition-190:e5738f66-b24e6924",
  "custom-play:han-warlords-194:6b814d94-f6d48130",
  "custom-play:han-red-cliffs-208:2ba2c446-663679e2",
  "custom-play:han-hanzhong-219:cdf741ae-8a0e7fb2",
  "custom-play:han-all-heroes-251:c5a136d5-72b27bcd",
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
// Dates in the other series and in player copies do not belong to the Han timeline.
const chronology=BUILTIN_SCENARIOS.filter(s=>!s.series&&s.kind==='historical');
const groups=[
 ['三国编年 · 历史改编',chronology],
 ['架空集结',BUILTIN_SCENARIOS.filter(s=>!s.series&&s.kind==='fictional')],
 ...Array.from(new Set(BUILTIN_SCENARIOS.map(s=>s.series).filter(Boolean)),series=>['历代 · '+series,BUILTIN_SCENARIOS.filter(s=>s.series===series)])
];

export function nationalLobby(resume,draft={},customDocuments=[]){
 // A previous manual import of the exact same snapshot needs only one row.
 // Edits and copies have different runtime IDs and remain selectable.
 const custom=[];
 for(const doc of customDocuments){
  const id=registerCustomScenario(doc);
  if(!hanImports.has(id)&&!BUILTIN_SCENARIOS.some(s=>s.id===id)&&!custom.some(s=>s.id===id))custom.push(nationalScenario(id));
 }
 const spec=nationalScenario(draft.scenarioId)||nationalScenario('guandu-200');
 const render=()=>nationalLobbyInCatalog(resume,draft,spec,custom);
 return spec.customDocument?withOfficerLibrary(spec.customDocument.officerLibrary,render):render();
}
function scenarioGroup([title,list],current){
 if(!list.length)return '';
 return `<section class="scenario-group${list===chronology?' scenario-timeline':''}" aria-label="${title}"><h2>${title}</h2>
  ${list.map(s=>`<button class="scenario-ribbon" data-action="select-national-scenario" data-scenario="${s.id}"${s.id===current?' aria-current="true"':''}>
   <span>${s.year} 年</span><strong>${esc(s.name)}</strong><small>${s.factions?.length??s.forceCount} 势力</small>
  </button>`).join('')}</section>`;
}
function personnelCounts(spec,world){
 const start=scenarioDateNumber({year:spec.year,month:spec.month??1,day:spec.day??1});
 let serving=0,free=0,future=0;
 let people;
 try{people=nationalPersonnel(spec.id,world.cities);}
 catch{ // Editing a ruler's dates can make the historical opening unplayable.
  return '<p role="alert">武将年代不符</p>';
 }
 for(const person of people){
  if(person.state!=='serving'&&person.state!=='free')continue;
  if(scenarioDateNumber(person.debutDate)>start||(person.state==='free'&&scenarioDateNumber(person.freeDate)>start))future++;
  else if(person.state==='serving')serving++;
  else free++;
 }
 return `<dl class="scenario-counts scenario-people"><div><dt>在仕</dt><dd>${serving}</dd></div><div><dt>在野</dt><dd>${free}</dd></div><div><dt>待登场</dt><dd>${future}</dd></div></dl>`;
}
function scenarioStory(spec,world){
 // A custom document inherits a base map's data, never its historical narrative.
 const description=spec.customDocument?spec.customDocument.description:spec.description;
 const index=chronology.findIndex(s=>s.id===spec.id),previous=chronology[index-1];
 const change=index>=0&&spec.change;
 if(!description&&!change)return '';
 return `<div class="scenario-story">
  ${description?`<p>${esc(description)}</p>`:''}
  ${change?`<p class="scenario-change"><b>${previous?`自 ${previous.year} 年以来`:'天下大势'}</b>${esc(change)}</p>`:''}
  ${index>=0?personnelCounts(spec,world):''}
 </div>`;
}
function scenarioPreview(spec,world){
 return `<div class="scenario-scene">${map(spec,undefined,world)}${portraits(spec)}</div>
  <aside><h2>${esc(spec.name)}<small>${spec.year} 年 · ${spec.factions.length} 家势力</small></h2>
   ${scenarioStory(spec,world)}${scenarioCounts(world)}
  </aside>`;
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
   figure.innerHTML=scenarioPreview(spec,nationalWorld(spec.id));
   decorate?.(figure);
  };
  if(spec.customDocument)withOfficerLibrary(spec.customDocument.officerLibrary,render);
  else render();
  list.querySelector('[aria-current]')?.removeAttribute('aria-current');
  row.setAttribute('aria-current','true');
  figure.dataset.scenarioPreview=spec.id;
 };
 // A scroll to the focused year can move another row under a stationary mouse.
 // Only an actual pointer movement should replace the keyboard preview.
 list.addEventListener('pointermove',event=>{if(event.pointerType!=='touch')preview(event);});
 list.addEventListener('focusin',preview);
}
function nationalLobbyInCatalog(resume,draft,spec,custom){
 const forceStep=draft.step==='faction',selected=spec.factions.includes(draft.faction)?draft.faction:null;
 const nav=`<header class="selection-header"><h1>${forceStep?(draft.allAI?'选择视角':'选择势力'):'选择剧本'}</h1>${forceStep?`<span>${spec.year} 年 · ${esc(spec.name)}</span>`:''}<button class="text-button" data-action="${forceStep?'national-back':'lobby'}">${forceStep?'返回剧本':'返回'}</button>${!forceStep?'<button class="button secondary" data-action="scenario-editor">剧本编辑器</button>':''}</header>`;
 const world=nationalWorld(spec.id);
 if(!forceStep)return `<main class="campaign-lobby national-lobby selection-screen">${nav}
  <section class="scenario-stage"><div class="scenario-scroll">
   ${[...groups,['自建剧本',custom]].map(group=>scenarioGroup(group,spec.id)).join('')}
   ${resume?`<button class="scenario-continue" data-action="continue-national">${resume.allAI?'继续观战':'继续游戏'} · ${esc(nationalScenario(resume.scenarioId)?.name)}<small>${esc(NATIONAL_FACTIONS[resume.playerFaction]?.name)} · 第 ${resume.day} 天</small></button>`:''}
  </div><div class="scenario-landscape" data-scenario-preview="${esc(spec.id)}">${scenarioPreview(spec,world)}</div></section>${footer}</main>`;
 const observer=!!draft.allAI;
 const f=selected&&NATIONAL_FACTIONS[selected];
 let force;
 if(selected)try{force=openingForce(spec,selected,world);}catch{ /* The edited roster may be invalid for this year. */ }
 return `<main class="campaign-lobby national-lobby selection-screen">${nav}
  <section class="force-stage">
   <div class="force-showcase">${selected?`
    <div class="ruler-portrait" data-art-portrait="${esc(leader(selected))}" data-art-scene="detail"><span>${esc(f.short)}</span></div>
    <div class="force-summary"><h2>${factionFlag(f)}${esc(f.name)}</h2>
     ${force?`<div class="force-numbers">${forceTabs(force,(key,label,count)=>`<button class="button secondary" data-action="national-detail" data-tab="${key}" aria-haspopup="dialog" title="${label}" aria-label="${key==='cities'?holdingCount(force.cities):label+' '+count}">${icon(key==='cities'?'city':'people')}<b>${key==='cities'?holdingCount(force.cities):count}</b></button>`)}</div>`:'<p role="alert">武将年代不符</p>'}
    </div>`:`<div class="scenario-scene">${portraits(spec)}</div>${scenarioStory(spec,world)}`}
   </div>
   <div class="force-map">${map(spec,selected,world)}<small>□ 大城　○ 府</small></div>
  </section>
  <nav class="ruler-strip" aria-label="${observer?'选择视角':'选择势力'}">${spec.factions.map(id=>{
   const ruler=NATIONAL_FACTIONS[id];
   return `<button data-action="select-national-faction" data-faction="${id}" aria-label="选择${esc(ruler.name)}" aria-pressed="${selected===id}" style="--force-color:${ruler.color}"><i data-art-portrait="${esc(leader(id))}"><span>${esc(ruler.short)}</span></i><b>${esc(ruler.name)}</b></button>`;
  }).join('')}</nav>
  <section class="selection-confirm">
   <label><input id="national-observer" type="checkbox" ${observer?'checked':''}>观战</label>
   <button class="button secondary" data-action="national-strategies" aria-haspopup="dialog">势力策略</button>
   <button class="button primary" data-action="launch-national" ${force?'':'disabled'}>${observer?'开始观战':'开始游戏'}</button>
  </section>${footer}</main>`;
}

// Filter again on launch. The player can switch sides after editing the draft.
export function nationalStrategies(draft,mode='current'){
 const ids=Object.keys(FACTION_STRATEGIES);
 const factions=nationalScenario(draft.scenarioId).factions.filter(f=>draft.allAI||f!==draft.faction);
 return Object.fromEntries(factions.map((f,i)=>{
  const id=draft.strategies?.[f]||'balanced';
  if(mode==='mix')return [f,ids[i%ids.length]];
  if(mode==='rotate')return [f,ids[(ids.indexOf(id)+1)%ids.length]];
  return [f,validApproach(mode)?mode:id];
 }));
}
export function nationalStrategyMarkup(draft,choices){
 const policies=Object.entries(FACTION_STRATEGIES);
 const options=current=>policies.map(([id,p])=>`<option value="${id}" ${id===current?'selected':''}>${p.name}</option>`).join('');
 const player=draft.allAI?null:draft.faction;
 return `<section class="faction-strategies">
  <p>${player?esc(NATIONAL_FACTIONS[player].name)+'由你指挥。':draft.allAI?'观战时所有势力由电脑指挥。':'选定势力后，你将亲自指挥该势力。'}各方共用视野、兵粮和下令规则。开局后策略固定。</p>
  <div class="faction-approaches">${policies.map(([,p])=>`<div><b>${p.name}</b> ${p.summary}</div>`).join('')}</div>
  <div class="faction-batch">
   <label>统一设置 <select data-strategy-all><option value="">选择策略</option>${options()}</select></label>
   <button class="button secondary" data-action="strategy-distribute" data-mode="mix">交替分配</button>
   <button class="button secondary" data-action="strategy-distribute" data-mode="rotate">轮换策略</button>
  </div>
  <div class="faction-choices">${Object.entries(choices).map(([f,id])=>`<label>${esc(NATIONAL_FACTIONS[f].name)}<select data-faction-strategy="${esc(f)}">${options(id)}</select></label>`).join('')}</div>
 </section>`;
}

function portraits(spec){
 return `<div class="scenario-portraits" aria-hidden="true">${spec.factions.slice(0,3).map(id=>`<div data-art-portrait="${esc(leader(id))}" data-art-scene="portrait"><span>${esc(NATIONAL_FACTIONS[id].name)}</span></div>`).join('')}</div>`;
}

function openingForce(spec,faction,world){
 const officers=nationalRoster(spec.id,world.cities).filter(o=>o.faction===faction);
 return {cities:world.cities.filter(c=>c.owner===faction),officers};
}

function holdingCount(cities){
 const posts=cities.filter(c=>c.citySize==='small').length;
 return '主城 '+(cities.length-posts)+' · 府 '+posts;
}
const forceTabs=(force,button)=>[['cities','据点'],['officers','武将']].map(([key,label])=>button(key,label,force[key].length)).join('');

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
 const columns=cities?[['name','据点'],['province','地域'],['size','规模'],['count','驻将']]:[['name','姓名'],['place','驻地'],...OFFICER_STATS];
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
