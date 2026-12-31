import {listDetail} from './ui-detail-table.mjs';
import {siteBuildingDurability,DURABLE_BUILDINGS} from './building-durability.mjs';
import {workArtScene} from './officer-art-scenes.mjs';
import {BUILDINGS,ACTIONS,DIRECTIONS} from './domestic-designs.mjs';
import {grainCapacity} from './city-resources.mjs';
import TECHNOLOGIES from './data/design/technologies.mjs';
import {cityVisionRadius} from './city-technology.mjs';
import {TOWN_ART,TOWN_TERRAINS,TOWN_FOUNDATIONS,TOWN_FRAME,townSprite} from './town-art.mjs';
import {townBuildingWidth} from './town-geometry.mjs';
import {townSetting,townStructure,hasSetting} from './town-setting.mjs';
import {approachWorkers} from './town-workers.mjs';
import {townLayout,TOWN_MAP_SCALE} from './town-layout.mjs';
import {prefectureVillageMarkup} from './prefecture-village.mjs';
import {metropolitanCenter,localBuildingLevel,projectSiteId,localBuildingLimit} from './metropolitan-areas.mjs';
import {constructionProjectStatus} from './domestic-feedback.mjs';
import {SETTLEMENT_DETAIL_THRESHOLD} from './map-detail-level.mjs';
import {officerActivities,domesticWorkplace as jobSite} from './officer-activity.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const num=v=>Math.floor(v).toLocaleString('zh-CN');
export const CITY_SCENE_SCALE=TOWN_MAP_SCALE;
export const CITY_DETAIL_THRESHOLD=SETTLEMENT_DETAIL_THRESHOLD;
export const CITY_INTERIOR_SIZE=32;

// Build once for this map paint, from the observer's projected world only.
// A suspended remote project can still have HP without a completed floor.
// Keep its durability separate from the sources of jobs and production.
export function citySceneIndex(s,activities=officerActivities(s,{all:false})){
 const sites=new Map();
 function site(id){
  if(!sites.has(id))sites.set(id,{sources:[],cities:[],jobs:[],people:[]});
  return sites.get(id);
 }
 for(const c of s.cities){
  const locations=new Set([c.id]);
  for(const ids of Object.values(c.domestic?.buildingSites||{}))for(const id of ids)locations.add(id);
  if(c.project)locations.add(projectSiteId(c));
  for(const id of locations)site(id).sources.push(c);
  const durable=new Set();
  for(const records of Object.values(c.buildings||{}))for(const id of Object.keys(records))durable.add(id);
  for(const id of durable)site(id).cities.push(c);
 }
 for(const a of s.campaign?.domestic.assignments||[])if(a.action)site(a.action.siteId||a.cityId).jobs.push(a);
 for(const o of activities.values())site(o.siteId).people.push(o);
 for(const n of s.junctions||[])site(n.id);
 return {activities,sites};
}

// Derived from live, already saved city data. Viewing a model never starts work.
export function citySceneState(s,c,{activities=officerActivities(s,{all:false}),sites}={}){
 const assignments=s.campaign?.domestic.assignments||[];
 const site=sites?.get(c.id);
 const sources=site?.sources??s.cities.filter(source=>source.id===c.id||Object.values(source.domestic?.buildingSites||{}).some(ids=>ids.includes(c.id))||source.project&&projectSiteId(source)===c.id);
 const people=site?.people??[...activities.values()].filter(o=>o.siteId===c.id);
 const localJobs=site?.jobs??assignments.filter(a=>a.action&&(a.action.siteId||a.cityId)===c.id);
 const turn=Math.floor(((s.campaign?.day||1)-1)/10)+1;
 const projectOwner=sources.find(source=>source.project&&DURABLE_BUILDINGS[source.project.key]&&projectSiteId(source)===c.id);
 const project=projectOwner?.project;
 const details=project?constructionProjectStatus(s,projectOwner):null;
 const progress=details?.progress||0,paused=!!details?.paused;
 const effects=sources.flatMap(source=>(source.domestic?.effects||[]).filter(e=>e.untilTurn>=turn));
 const levels=Object.fromEntries(Object.keys(BUILDINGS).map(k=>[k,sources.reduce((n,source)=>n+localBuildingLevel(source,k,c.id),0)]));
 const center=metropolitanCenter(s,c),resourceCity=c.kind==='junction'?center:c,grain=Number.isFinite(resourceCity.grain)?Math.floor(resourceCity.grain):c.kind==='junction'?null:0;
 const capacity=grainCapacity(resourceCity);
 const gate=siteBuildingDurability(site||s,c.id,'walls'),maxGate=gate.maxHp;
 const host=s.cities.find(t=>t.id===c.id)||center;
 const districts=Object.entries(BUILDINGS).map(([key,b])=>{
  const jobs=localJobs.filter(a=>ACTIONS[a.action.key]?.kind!=='build'&&jobSite(ACTIONS[a.action.key])===key);
  const durability=siteBuildingDurability(site||s,c.id,key);
  const buildingProject=project?.key===key?{...details,mode:project.mode,targetLevel:levels[key]+(project.mode==='build'?1:0),cityId:projectOwner.id,cityName:projectOwner.name}:null;
  const administrators=sources.map(source=>({id:source.id,name:source.name,level:localBuildingLevel(source,key,c.id)})).filter(source=>source.level>0);
  const officers=people.filter(o=>o.buildingKey===key).map(o=>({id:o.id,name:o.name,action:o.action,paused:o.paused,artScene:workArtScene({...o,kind:ACTIONS[assignments.find(a=>a.officerId===o.id)?.action?.key]?.kind})}));
  return {key,...b,...durability,condition:durability.maxHp?durability.hp/durability.maxHp:1,level:levels[key],limit:localBuildingLimit(s,host,key,c.id),administrators,officers,jobs:jobs.map(a=>({name:ACTIONS[a.action.key].name,paused:!!a.action.paused})),project:buildingProject,
   busy:jobs.some(a=>!a.action.paused)||!!buildingProject&&!paused||key==='commerce'&&effects.some(e=>e.key==='gold')||key==='farm'&&effects.some(e=>e.key==='grain')};
 });
 return {id:c.id,name:c.name,kind:c.kind||'city',citySize:c.citySize||'small',layout:townLayout(c),metropolis:{id:center.id,name:center.name},resourceCity:{id:resourceCity.id,name:resourceCity.name},levels,districts,grain,capacity,grainFill:grain===null?0:clamp(grain/capacity,0,1),gateHp:gate.hp,maxGate,gateCondition:maxGate?clamp(gate.hp/maxGate,0,1):1,
  watchtowerPosition:c.domestic?.watchtowerPosition,watchtowerRadius:cityVisionRadius(c,0),watchtower:siteBuildingDurability(site||s,c.id,'watchtower'),research:c.domestic?.research,techs:resourceCity.domestic?.techs||[],effects,project:project?{key:project.key,progress,paused,cityId:projectOwner.id,siteId:c.id}:null};
}


function towerMarkup(model){
 if(model.watchtowerPosition||!model.watchtower.maxHp)return '';
 return `<g class="city-watchtower ${model.watchtower.hp<model.watchtower.maxHp*.7?'town-damaged':''}" data-city-watchtower="${esc(model.id)}" data-watchtower-radius="${model.watchtowerRadius}" transform="translate(-172 -60)" pointer-events="none"><title>瞭望塔 · 耐久${model.watchtower.hp}/${model.watchtower.maxHp} · 视野半径${model.watchtowerRadius}</title><ellipse cy="6" rx="20" ry="8" fill="#182329" opacity=".5"/><path d="M-10 0V-37H10V0L0 6Z" fill="#b7986b" stroke="#584732" stroke-width="2"/><path d="M0-37H10V0L0 6Z" fill="#927548"/><path d="M-16-38V-48L0-56L16-48V-38Z" fill="#775332" stroke="#392e27" stroke-width="2"/><path d="M-20-47L0-60L20-47L0-51Z" fill="#35463e"/><path d="M-7-40V-46M6-40V-46M0-13V-22" stroke="#242d29" stroke-width="4"/><circle cy="-58" r="3" fill="${model.watchtowerRadius>=38?'#e4bd66':'#d38541'}"/></g>`;
}
function townFoundation(model,compact=false){
 if(model.layout.kind==='prefecture')return prefectureVillageMarkup(model.layout);
 const {kind,flip}=model.layout;
 const id='foundation-'+model.id.replace(/[^a-zA-Z0-9_-]/g,'_')+(compact?'-map':'-interior');
 return '<g transform="scale('+(flip?-1:1)+' 1)" pointer-events="none">'+townStructure(kind,TOWN_FOUNDATIONS[kind],id,model.gateCondition<.7)+'</g>';
}
function townGround(model,compact=false){
 const frame=TOWN_FRAME,prefix='ground-'+model.id.replace(/[^a-zA-Z0-9_-]/g,'_')+(compact?'-map':'-interior');
 if(hasSetting(model.layout.kind))return '<g class="town-ground" transform="scale('+(model.layout.flip?-1:1)+' 1)">'+townSetting(model.layout,TOWN_TERRAINS[model.layout.region]||TOWN_TERRAINS.mountain,prefix)+'</g>';
 const extent=compact?1.4:1.96,width=frame.width*extent,height=frame.height*extent,x=-width/2,y=-height*.53;
 return `<g class="town-ground" pointer-events="none"><defs><radialGradient id="${prefix}-fade" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="white" stop-opacity=".85"/><stop offset=".58" stop-color="white" stop-opacity=".92"/><stop offset=".86" stop-color="white" stop-opacity=".74"/><stop offset="1" stop-color="black"/></radialGradient><mask id="${prefix}-mask" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${width}" height="${height}"><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="url(#${prefix}-fade)"/></mask></defs><image class="town-background" href="${TOWN_TERRAINS[model.layout.region]}" x="${x}" y="${y}" width="${width}" height="${height}" transform="${model.layout.flip?'scale(-1 1)':''}" mask="url(#${prefix}-mask)" preserveAspectRatio="none"/></g>`;
}
// Known settlement geography without any observed facilities or live city data.
export function cityLocationMarkup(c,{gpu=false}={}){
 const model={id:c.id,kind:c.kind,citySize:c.citySize,layout:townLayout(c),gateCondition:1,districts:[]};
 return cityLocationModelMarkup(model,{gpu});
}
export function cityLocationModelMarkup(model,{gpu=false}={}){
 return `<g class="map-city-model city-location-model" data-model-scale="${model.layout.mapScale}" transform="scale(${model.layout.mapScale})" aria-hidden="true" pointer-events="none">${gpu?'<script type="application/json" data-city-public-model>'+JSON.stringify(model).replaceAll('<','\\u003c')+'</script>':townGround(model,true)+townFoundation(model,true)}</g>`;
}
export const sceneDistricts=model=>model.districts.filter(d=>model.layout.kind==='prefecture'&&d.key==='walls'?false:d.limit>0||d.level>0||d.project||d.officers?.length);
function constructionMarkup(project,width,compact,gpu=false){
 const progress=project.paused?'停工':num(project.completed)+'/'+num(project.required);
 return '<g class="'+(compact?'city-compact-scaffold':'city-scaffold')+' '+(project.paused?'is-paused':'')+'">'+(gpu?'':'<image href="'+TOWN_ART.construction+'" x="'+(-width*.45)+'" y="'+(-width*.76)+'" width="'+width*.9+'" height="'+width*.9+'" pointer-events="none"/>')+(compact?'':'<g class="city-construction-label" transform="translate(0 -17)"><rect x="-36" y="-7" width="72" height="15" rx="2"/><text y="3">'+progress+' · '+project.targetLevel+'级</text></g>')+'</g>';
}
function districtMarkup(d,model,compact=false,gpu=false){
 const site=model.layout.sites[d.key],width=townBuildingWidth(site,d.level),level=d.level,id=model.id+(compact?'-compact':'');
 const status=d.project?(d.project.paused?'停工':d.project.mode==='repair'?'修复中':'施工中'):level?(d.hp===0?'已损毁':d.hp<d.maxHp?'受损':level+'级'):'未建';
 const durabilityText=d.maxHp?num(d.hp)+'/'+num(d.maxHp):'0/'+num(d.durability);
 let art='';
 // An annex is added at levels 3 and 5; expansion follows real completed levels.
 if(!gpu&&level>=3)art+=townSprite(d.key,{id:id+'-'+d.key+'-annex-3',x:-width*.32,y:-width*.13,width:width*.53,extraClass:compact?'town-compact-annex':'town-annex'});
 if(!gpu&&level>=5)art+=townSprite(d.key,{id:id+'-'+d.key+'-annex-5',x:width*.29,y:-width*.15,width:width*.45,extraClass:compact?'town-compact-annex':'town-annex'});
 if(!gpu&&level)art+=townSprite(d.key,{id:id+'-'+d.key,width,extraClass:d.condition<.7?'town-damaged':''});
 if(!level&&!d.project&&!compact)art='<ellipse class="town-empty-site" cy="-9" rx="'+width*.31+'" ry="'+width*.13+'"/><path class="town-empty-mark" d="M-4-9h8m-4-4v8"/>';
 if(d.key==='granary'&&level)art+='<g class="city-grain-stacks">'+Array.from({length:Math.ceil(model.grainFill*8)},(_,i)=>'<ellipse cx="'+(width*.24+i%3*2.8)+'" cy="'+(i<3?-2:i<6?-5:-8)+'" rx="3.8" ry="2.7" fill="#c4a669" stroke="#786443" stroke-width=".5"/>').join('')+'</g>';
 if(d.key==='walls'&&model.gateCondition<.7)art+='<g class="city-gate-crack" aria-label="城防受损"><path d="M-13-18l4 6-3 4 5 5M19-15l-4 5 3 4-6 5" fill="none" stroke="#352d25" stroke-width="1.3"/><path d="M-30 2l5-3 4 3-5 2Zm55-4 5-3 3 5-4 1Z" fill="#746954"/></g>';
 if(d.busy&&(level||d.project))art+='<g class="town-activity" transform="translate('+width*.31+' -12)"><circle r="3"/><circle r="5" class="activity-ring"/></g>';
 if(d.project)art+=constructionMarkup(d.project,width*.85,compact,gpu);
 if(compact){
  const visible=level>0||!!d.project,state=d.project?(d.project.paused?'paused':'construction'):d.hp===0?'destroyed':d.hp<d.maxHp?'damaged':'built';
  const hit=visible?'<title>'+esc(model.name+' · '+d.name+' · '+status+' · '+durabilityText+'（Shift + 单击查看设施）')+'</title><path class="map-building-hit" d="M'+(-width*.4)+' -'+width*.67+'H'+width*.4+'V'+width*.15+'H'+(-width*.4)+'Z"/>':'';
  return '<g class="town-compact-district '+(visible?'map-building':'')+'" data-model-building="'+d.key+'" data-level="'+level+'" '+(visible?'data-map-building="'+d.key+'" data-building-state="'+state+'" data-building-progress="'+(d.project?d.project.progress:1)+'"':'')+' transform="translate('+site.x+' '+site.y+')">'+hit+art+'</g>';
 }
 return '<g class="city-district district-'+d.key+' '+(d.project?'under-construction':'')+' '+(d.busy?'district-busy':'')+'" data-city-building="'+d.key+'" data-level="'+level+'" tabindex="0" role="button" aria-label="'+esc(d.name)+'，'+esc(status+' · '+durabilityText)+'" transform="translate('+site.x+' '+site.y+')"><title>'+esc(d.name)+' · '+status+' · '+durabilityText+'</title><path class="city-district-hit" d="M'+(-width*.4)+' -'+width*.67+'H'+width*.4+'V'+width*.15+'H'+(-width*.4)+'Z"/>'+art+'</g>';
}
function siteLabels(model){
 return '<g class="city-site-labels" pointer-events="none">'+sceneDistricts(model).map(d=>{const {x,y}=model.layout.sites[d.key],status=d.project?(d.project.paused?'停工':d.project.percent+'%'):d.maxHp?num(d.hp)+'/'+num(d.maxHp):'未建';return '<g class="city-site-label" data-building-label="'+d.key+'" transform="translate('+x+' '+(y+(d.officers?.length?39:14))+')"><rect x="-40" y="-10" width="80" height="19" rx="2"/><text y="2">'+esc(d.name)+' <tspan>'+status+'</tspan></text></g>';}).join('')+'</g>';
}
function siteOfficers(model){
 return '<g class="city-officers">'+sceneDistricts(model).map(d=>{
  const officers=d.officers||[],shown=officers.slice(0,3),{x,y}=model.layout.sites[d.key];
  return '<g data-site-anchor="'+d.key+'" transform="translate('+x+' '+(y-5)+')">'+shown.map((o,i)=>`<foreignObject x="${i*23-shown.length*11.5}" y="0" width="23" height="30"><button xmlns="http://www.w3.org/1999/xhtml" type="button" class="town-officer ${o.paused?'is-paused':''}" data-city-officer="${esc(o.id)}" data-action="campaign-info-detail" data-kind="officer" data-page="当前动态" data-id="${esc(o.id)}" title="${esc(o.name+' · '+o.action)}" aria-label="查看${esc(o.name)}的当前动态"><span class="town-officer-face" data-art-portrait="${esc(o.id)}"><span>${esc(o.name.slice(-1))}</span></span><b>${esc(o.name)}</b></button></foreignObject>`).join('')+(officers.length>3?`<g class="town-officer-overflow" transform="translate(${shown.length*11.5+5} 11)" pointer-events="none"><circle r="7"/><text y="2">+${officers.length-3}</text><title>另有 ${officers.length-3} 人</title></g>`:'')+'</g>';
 }).join('')+'</g>';
}
// Ambient figures are anonymous residents on public streets. Working staff
// and construction still come exclusively from sceneDistricts and siteOfficers.
function townLife({layout,gateCondition,districts}){
 const {kind,flip}=layout,mirror=flip?-1:1;
 const streets={
  large:[[-144,15,286,0],[-103,-39,209,0],[-37,95,0,-174],[37,-78,0,170],[-123,91,206,0],[-4,203,3,-46]],
  small:[[-95,11,180,0],[-22,95,0,-163],[51,-61,0,118]],
  prefecture:[[-84,5,168,0],[2,93,0,-86]]
 }[kind]||[];
 const colors=['#a24a33','#38555a','#596936','#875434','#304158','#c08948'];
 const people=hasSetting(kind)?approachWorkers(layout,districts):streets.map(([x,y,dx,dy],i)=>`<g transform="translate(${x} ${y})"><g class="street-walk" style="--walk-x:${dx}px;--walk-y:${dy}px;--pace:${Math.round(Math.hypot(dx,dy)/13)}s;--phase:-${i*4+3}s">
 <ellipse cx="2.4" cy=".45" rx="3.7" ry="1.3" fill="#1c190e" opacity=".42"/>
 <path class="street-stride" d="M-1 0l.8-4 1.4 4" stroke="#30231a" stroke-width="1.2" fill="none"/>
 <g class="street-body"><path d="M-1.6-6.5Q0-8 1.6-6.5L2-1.7H-2Z" fill="${colors[i]}" stroke="#412f21" stroke-width=".45"/><path d="M-1.7-4H1.6M-1.2-6.4L.4-5" stroke="#d9b583" stroke-width=".6"/>
 <circle cy="-7.8" r="1.45" fill="#a5704a"/><path d="M-2.4-8Q-1.3-11 .9-10L2.5-8Q1-7-2.4-8" fill="${i%2?'#d2ab68':'#332923'}" stroke="#59442a" stroke-width=".45"/></g></g></g>`).join('');
 const flag=(x,y,i)=>`<g transform="translate(${x} ${y})"><path d="M0 0V-27" stroke="#4a3020" stroke-width="1.35"/><circle cy="-27" r="1.3" fill="#e2af54"/><g transform="translate(0 -25)"><path class="gate-banner" style="animation-delay:-${i*.38}s" d="M0 0Q6-2 10 0T20-1L16 4L20 8Q14 11 9 9T0 10Z" fill="var(--force-color,#a33527)" stroke="#deb367" stroke-width=".85"/><path d="M4 2l2 2-2 2-2-2Z" fill="#ffe4a3"/></g></g>`;
 const sentries=kind==='large'?[[-89,-150],[89,-150],[-234,-43],[234,-43]]:kind==='small'?[[-52,-109],[52,-109]]:[];
 const smoke=kind==='large'?[[-122,-88],[150,-30],[-174,20],[97,-93]]:kind==='small'?[[-123,-40],[122,11]]:[];
 const plumes=smoke.map(([x,y],i)=>`<g transform="translate(${x} ${y})"><path class="town-smoke" d="M0 0C-6-13 11-9 4-24S18-45 16-56" opacity=".25" fill="none" stroke="#fff3d9" stroke-width="5" stroke-linecap="round" style="animation-delay:-${i*1.8}s"/></g>`).join('');
 const lamps=districts.filter(d=>d.level>0&&d.condition>0&&['commerce','hall','workshop','walls'].includes(d.key)).map(d=>{
  const {x,y,width}=layout.sites[d.key];
  return `<g data-site-anchor="${d.key}" transform="translate(${x} ${y-width*.21})">${[-1,1].map(side=>`<g transform="translate(${width*.18*side} 0)"><circle class="town-light" r="9" fill="#ff9a25" opacity=".23"/><circle r="1.6" fill="#ffdc77"/></g>`).join('')}</g>`;
 }).join('');
 return `<g class="town-life" aria-hidden="true" pointer-events="none"><g transform="scale(${mirror} 1)">${people}${plumes}${gateCondition>.25?sentries.map(([x,y],i)=>flag(x,y,i)).join(''):''}</g>${lamps}</g>`;
}

export function citySceneMarkup(model,{season='summer',gpu=false}={}){
 const districts=sceneDistricts(model).sort((a,b)=>model.layout.sites[a.key].y-model.layout.sites[b.key].y);
 return '<g class="city-scene town-panorama town-season-'+esc(season)+' town-region-'+model.layout.region+'" data-scene-city="'+esc(model.id)+'" data-grain-fill="'+model.grainFill.toFixed(2)+'" data-gate-condition="'+model.gateCondition.toFixed(2)+'">'+(gpu?'':townGround(model)+townFoundation(model))+districts.map(d=>districtMarkup(d,model,false,gpu)).join('')+towerMarkup(model)+townLife(model)+siteOfficers(model)+siteLabels(model)+'</g>';
}
export function cityCompactMarkup(model,{season='summer',gpu=false}={}){
 const districts=sceneDistricts(model).sort((a,b)=>model.layout.sites[a.key].y-model.layout.sites[b.key].y);
 return '<g class="map-city-model town-season-'+esc(season)+'" data-model-size="'+model.citySize+'" transform="scale('+model.layout.mapScale+')" pointer-events="none">'+(gpu?'':townGround(model,true)+townFoundation(model,true))+districts.map(d=>districtMarkup(d,model,true,gpu)).join('')+towerMarkup(model)+'</g>';
}

import {WAR_RECOVERY_RULES as WAR} from './data/design/domestic-actions.mjs';
export function cityBuildingInfo(model,key){
 const d=model.districts.find(d=>d.key===key);if(!d)return null;
 const rows=[['等级',d.level+' / '+d.limit],['方向',DIRECTIONS[d.direction]],['地点',model.name],['都市圈',model.metropolis.name]];
 if(d.administrators.length)rows.push(['所属',d.administrators.map(source=>[source.name,source.level+'级'])]);
 if(d.technology){const tech=TECHNOLOGIES.records.find(t=>t.id===d.technology);rows.push(['解锁技术',tech.name+(model.techs.includes(d.technology)?' · 已掌握':' · 尚未掌握')]);}
 if(d.project)rows.push(['工程',`${d.project.label} · ${num(d.project.completed)} / ${num(d.project.required)} · ${d.project.percent}% · ${d.project.mode==='repair'?'修复后':'建成后'}${d.project.targetLevel}级`]);
 if(d.project)rows.push(['建设城市',d.project.cityName]);
 if(d.project?.terms)rows.push(['工期与费用',d.project.terms]);
 if(d.project?.next)rows.push(['续工',d.project.next]);
 if(model.layout.kind==='prefecture'&&!d.project&&key!=='granary')rows.push(['建设城市',model.metropolis.name]);
 if(key==='granary')rows.push([model.kind==='junction'?model.resourceCity.name+'库存':'库存',model.grain===null?'未知':`${num(model.grain)} / ${num(model.capacity)}`]);
 rows.push(['耐久',`${num(d.hp)} / ${num(d.maxHp||d.durability)}`]);
 if(WAR.economic.includes(key)&&d.level&&d.hp<d.level*d.durability)rows.push(['可用产能',Math.floor(100*d.hp/(d.level*d.durability))+'% · 随耐久恢复，归零时多级设施损失一级']);
 if(key==='walls'&&model.watchtower.maxHp)rows.push(['瞭望塔耐久',num(model.watchtower.hp)+' / '+num(model.watchtower.maxHp)]);
 if(key==='walls'&&model.watchtowerRadius)rows.push(['瞭望塔','持续获取周围视野 · 半径'+model.watchtowerRadius]);
 if(key==='workshop'&&model.research){const tech=TECHNOLOGIES.records.find(t=>t.id===model.research.type);rows.push(['研究',`${tech?.name||model.research.type} · ${num(model.research.progress)} / ${tech?.parameters.requiredProgress||'—'}`]);}
 if(d.jobs.length)rows.push(['事务',d.jobs.map(j=>[j.name,j.paused?'暂停':'办理中'])]);
 if(key==='commerce'&&model.effects.some(e=>e.key==='gold'))rows.push(['市况','商贸增益生效中']);
 if(key==='farm'&&model.effects.some(e=>e.key==='grain'))rows.push(['农事','增产措施生效中']);
 return {name:d.name,description:d.description,rows,officers:d.officers||[]};
}
export function cityBuildingCard(model,key){
 const info=cityBuildingInfo(model,key);if(!info)return '';
 const staff=info.officers.length?`<div class="city-building-staff"><h4>在此办事 · ${info.officers.length}人</h4>${info.officers.map(o=>`<button type="button" data-action="campaign-info-detail" data-kind="officer" data-page="当前动态" data-id="${esc(o.id)}"><span class="town-officer-face" data-art-portrait="${esc(o.id)}" data-art-scene="${o.artScene||'domestic'}"><span>${esc(o.name.slice(-1))}</span></span><span><b>${esc(o.name)}</b><small>${esc(o.action)}</small></span></button>`).join('')}</div>`:'';
 return `<header><div><small>${esc(model.name)} · ${model.layout.kind==='prefecture'?'府内':'城内'}设施</small><h3>${esc(info.name)}</h3></div><button type="button" data-city-card-close aria-label="关闭建筑详情">×</button></header><p>${esc(info.description)}</p><dl>${info.rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${Array.isArray(v)?listDetail(info.name+' · '+k,k==='事务'?['事务','状态']:['城市','等级'],v,k==='事务'?'项':'城'):esc(v)}</dd></div>`).join('')}</dl>${staff}`;
}
