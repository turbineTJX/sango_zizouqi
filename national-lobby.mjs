import {NATIONAL_MAP_COUNTS,NATIONAL_FACTIONS,NATIONAL_SCENARIOS,nationalScenario,campaignDate,nationalWorld,nationalRoster,registerCustomScenario} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {withOfficerLibrary} from './officer-catalog.mjs';
import {offersScoutLesson} from './opening-scout-lesson.mjs';
import {geographyLabels} from './national-geography.mjs';
import {citySizeName,cityMarkerShape} from './city-classification.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cityCounts=(()=>{const cities=nationalWorld(NATIONAL_SCENARIOS[0].id).cities;return {large:cities.filter(c=>c.citySize==='large').length,small:cities.filter(c=>c.citySize==='small').length};})();
const leader=f=>Object.values(OFFICER_BY_ID).find(u=>u.sourceId===NATIONAL_FACTIONS[f].leaderSourceId)||Object.values(OFFICER_BY_ID).find(u=>u.name===NATIONAL_FACTIONS[f].name);

function map(spec,selected,interactive=true){
 const cities=nationalWorld(spec.id).cities.filter(c=>c.kind==='city');
 const markers=cities.map(c=>{
  const faction=NATIONAL_FACTIONS[c.owner],active=!!selected&&selected===c.owner;
  const action=interactive&&spec.factions.includes(c.owner)?`role="button" tabindex="0" data-action="select-national-faction" data-faction="${c.owner}" aria-label="选择${esc(faction.name)}，${esc(c.name)}，${citySizeName(c)}"`:'';
  const size=c.citySize==='small'?(active?12:8):(active?16:11);
  return `<g ${action} class="selection-place${active?' is-held':''}" opacity="${selected&&!active?'.52':'1'}">
   <g data-selection-city="${c.id}" data-city-size="${c.citySize}" transform="translate(${c.x} ${c.y})">${cityMarkerShape(c,size,`fill="${faction?.color||'#858172'}" stroke="${active?'#fff1c4':'#f0e1be'}" stroke-width="${active?4:2}"`)}</g>
   <text x="${c.x+17}" y="${c.y+5}">${esc(c.name)}</text></g>`;
 }).join('');
 return `<svg class="selection-map" viewBox="0 0 1024 1024" aria-label="${esc(spec.name)}势力据点分布">
  ${geographyLabels()}${markers}</svg>`;
}
const footer=`<footer class="selection-footer"><span>统一目标　占领全部 ${NATIONAL_MAP_COUNTS.city} 座城市</span><button class="text-button" data-action="load">读取存档</button><button class="text-button" data-action="settings">设置</button></footer>`;
export function nationalLobby(resume,draft={},customDocuments=[]){
 const selected=customDocuments.find(d=>registerCustomScenario(d)===draft.scenarioId)||nationalScenario(draft.scenarioId)?.customDocument;
 return selected?withOfficerLibrary(selected.officerLibrary,()=>nationalLobbyInCatalog(resume,draft,customDocuments)):nationalLobbyInCatalog(resume,draft,customDocuments);
}
function scenarioRow(s,current){
 const kind=s.customDocument?'自建':s.kind==='fictional'?'架空':'历史改编';
 return `<button class="scenario-ribbon" data-action="select-national-scenario" data-scenario="${s.id}"${current?' aria-current="true"':''}>
  <time>${s.year} 年</time><strong>${esc(s.name)}</strong><span>${kind}</span>${s.customDocument?.description?`<small>${esc(s.customDocument.description)}</small>`:''}${s.difficulty==='推荐入门'?'<em>推荐入门</em>':''}
 </button>`;
}
export function bindScenarioPreviews(root){
 const list=root.querySelector('.scenario-scroll'),figure=root.querySelector('.scenario-landscape');
 if(!list||!figure)return;
 const preview=event=>{
  const row=event.target.closest('.scenario-ribbon');
  if(!row||figure.dataset.scenarioPreview===row.dataset.scenario)return;
  const spec=nationalScenario(row.dataset.scenario);
  if(!spec)return;
  list.querySelector('[aria-current]')?.removeAttribute('aria-current');
  row.setAttribute('aria-current','true');
  figure.dataset.scenarioPreview=spec.id;
  figure.querySelector('.selection-map').outerHTML=map(spec,null,false);
  figure.querySelector('figcaption strong').textContent=spec.name;
 };
 list.addEventListener('pointerover',preview);
 list.addEventListener('focusin',preview);
}
function nationalLobbyInCatalog(resume,draft={},customDocuments=[]){
 const scenarios=[...NATIONAL_SCENARIOS,...customDocuments.map(d=>nationalScenario(registerCustomScenario(d)))];
 const spec=nationalScenario(draft.scenarioId)||NATIONAL_SCENARIOS[0],forceStep=draft.step==='faction',selected=spec.factions.includes(draft.faction)?draft.faction:null;
 const nav=`<header class="selection-header"><h1>${forceStep?'选择势力':'选择剧本'}</h1>${forceStep?`<div class="selection-context"><b>${esc(spec.name)}</b><time>${spec.year} 年</time></div>`:''}<button class="text-button" data-action="${forceStep?'national-back':'lobby'}">${forceStep?'返回剧本':'返回'}</button>${!forceStep?'<button class="button secondary" data-action="scenario-editor">剧本编辑器</button>':''}</header>`;
 if(!forceStep){
  const counts=[['大城',cityCounts.large],['小城',cityCounts.small],['关隘',NATIONAL_MAP_COUNTS.gate],['港口',NATIONAL_MAP_COUNTS.port]];
  return `<main class="campaign-lobby national-lobby selection-screen">${nav}<section class="scenario-stage"><div class="scenario-scroll">${scenarios.map(s=>scenarioRow(s,s.id===spec.id)).join('')}${resume?`<button class="scenario-continue" data-action="continue-national"><strong>继续征程</strong><b>${esc(nationalScenario(resume.scenarioId)?.name)}</b><small>${esc(NATIONAL_FACTIONS[resume.playerFaction]?.name)}势力</small><time>${esc(resume.progress||campaignDate({campaign:resume}))}</time>${resume.allAI?'<small>全 AI 观战</small>':''}</button>`:''}</div>
   <figure class="scenario-landscape" data-scenario-preview="${spec.id}">${map(spec,null,false)}<figcaption><strong>${esc(spec.name)}</strong><dl>${counts.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></figcaption></figure></section>${footer}</main>`;
 }
 const observer=!!draft.allAI;
 let rosterError='';const world=nationalWorld(spec.id),roster=(()=>{try{return nationalRoster(spec.id,world.cities);}catch(error){rosterError=error.message;return [];}})(),f=selected&&NATIONAL_FACTIONS[selected],u=selected&&leader(selected),owned=world.cities.filter(c=>c.owner===selected),people=roster.filter(o=>o.faction===selected);
 const cities=owned.filter(c=>c.kind==='city');
 const ruler=selected?`<div class="ruler-portrait" data-art-portrait="${u?.id||''}" data-art-scene="portrait"><span>${esc(f.short)}</span></div>`:'';
 const forces=spec.factions.map(id=>`<button data-action="select-national-faction" data-faction="${id}" aria-label="选择${esc(NATIONAL_FACTIONS[id].name)}" aria-pressed="${selected===id}" style="--force-color:${NATIONAL_FACTIONS[id].color}"><i data-art-portrait="${leader(id)?.id||''}"><span>${esc(NATIONAL_FACTIONS[id].short)}</span></i><b>${esc(NATIONAL_FACTIONS[id].name)}</b></button>`).join('');
 const trial=offersScoutLesson(spec.id,selected,observer)?`<label class="opening-scout-choice"><input id="opening-scout-choice" type="checkbox" ${draft.scoutLesson?'checked':''}>首旬目标 · 侦察陈留</label>`:'';
 const status=`${trial}<section class="selection-confirm"><button class="button secondary" data-action="national-control" aria-pressed="${observer}">${observer?'全 AI 观战':'玩家执掌'}</button><button class="button primary" data-action="launch-national" ${selected&&!rosterError?'':'disabled'}>${observer?'开始观战':'开始'}</button></section>`;
 return `<main class="campaign-lobby national-lobby selection-screen">${nav}<section class="force-stage">
  <div class="force-column"><nav class="ruler-strip" aria-label="选择势力">${forces}</nav>
   <section class="force-showcase${selected?' has-ruler':''}">${ruler}<div class="force-summary" aria-live="polite">
    <h2>${f?esc(f.name):(observer?'选择观战势力':'选择君主')}</h2>
    ${selected?`<div class="force-numbers"><span>城池<b>${cities.length}</b></span><span>据点<b>${owned.length}</b></span><span>武将<b>${people.length}</b></span></div>
    <dl class="force-territory"><dt>主要领地</dt><dd>${esc(cities.map(c=>c.name).join('、'))}</dd><dt>麾下武将</dt><dd>${esc(people.slice(0,8).map(o=>OFFICER_BY_ID[o.id]?.name).filter(Boolean).join('、'))}</dd></dl>`:''}
   </div></section>${rosterError?'<p role="alert">武将年代不符</p>':''}${status}</div>
  <figure class="force-map">${map(spec,selected)}<figcaption><span>□ 大城</span><span>○ 小城</span></figcaption></figure></section>${footer}</main>`;
}
