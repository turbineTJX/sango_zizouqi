import {prepareMapCameraRenderer,mapWheelRatio,wheelCameraFrame} from './map-camera-renderer.mjs';
import {setMapCommandMode} from './map-target-picker.mjs';
import {armySupplyRouteMarkup} from './army-details.mjs';
import {operationMapView} from './strategic-map-camera.mjs';
import {metropolitanProjectBadge} from './metropolitan-map.mjs';
import {projectSiteId} from './metropolitan-areas.mjs';
import {nationalScenario} from './national-scenarios.mjs';
import {playerFaction} from './player-faction.mjs';
import {prepareMapGPU} from './map-gpu-renderer.mjs';
import {assetCatalog} from './asset-catalog.mjs';
import {prepareMapSprites} from './map-sprite-cache.mjs';
import {prepareTerrainTiles} from './map-terrain-tiles.mjs';
import {prepareMapEffects} from './map-effect-cache.mjs';
import {forgetMarkup,patchMarkup} from './strategic-dom.mjs';
import {mapMarkerPosition,metropolisLabelPosition} from './map-label-layout.mjs';
import {layoutOverviewSites,regionalSiteOpacity} from './map-overview-layout.mjs';
import {fogMaskContent,fogMarkup,intelligenceWorld,cityIntelligence} from './strategic-vision.mjs';
import {citySoldierLabel} from './city-budget.mjs';
import {cityStaffBadge} from './domestic-feedback.mjs';
import {clampMapView,centeredMapView,MIN_MAP_SIZE,mapDetailLevel,MAP_DETAIL_NAMES,metropolitanMemberView,metropolitanOverviewView} from './strategic-map-camera.mjs';
import {citySceneIndex,citySceneState,cityBuildingCard,citySceneMarkup,cityCompactMarkup,cityLocationModelMarkup,CITY_DETAIL_THRESHOLD,CITY_INTERIOR_SIZE} from './city-scene.mjs';
import {TOWN_FRAME} from './town-art.mjs';
import {mapDetailBlend,overviewSymbolBlend} from './map-detail-level.mjs';
import {armyMapMarkers,battleMapMarkers,refreshArmyPortraits,ARMY_CARD} from './strategic-army-markers.mjs';
import {prepareMapFigures} from './strategic-map-figures.mjs';
import {MAP_FIGURES,mapFigurePositions} from './map-figure-layout.mjs';
import {renderRoads,renderMarchRoute,roadPoint,renderSupplyRoute} from './strategic-movement.mjs';
import {regionalWatchtowersMarkup} from './regional-watchtower-view.mjs';
import {cityMapDetails,nationalArtMap,nationalTerrain,mapSeasonForDay} from './national-map-view.mjs';
import {art} from './art-assets.mjs';
import {MAP_CITIES,terrainDrawing,cityDrawing} from './strategic-map-art.mjs';
import {armyBattle,roadLength,supplyConnection} from './strategic-campaign.mjs';
import {FACTIONS} from './engine.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const THEATER_VIEW={x:190,y:95,width:570,height:690};
export const NATIONAL_VIEW={x:0,y:0,width:1024,height:1024};
const terrainLayers=new Map();
const geographySources=new WeakMap();
let previewSeason=null,previewGeneration=0;
function prepareTerrain(svg){
 const terrain=svg.querySelector('.ancient-atlas-terrain');if(!terrain)return;
 const season=terrain.dataset.season;
 if(!terrainLayers.has(season)){
  const serialize=node=>new XMLSerializer().serializeToString(node),copy=terrain.cloneNode(true);
  const defs=[...copy.querySelectorAll('defs')].map(serialize).join('');
  const clipped=copy.querySelector('g[clip-path="url(#terrain-land-clip)"]'),foreground=copy.cloneNode(true);
  const baseCount=[...clipped.children].indexOf(copy.querySelector('.terrain-landscape'));
  const foregroundLand=foreground.querySelector('g[clip-path="url(#terrain-land-clip)"]');
  const provinces=copy.querySelector('.atlas-province-labels');provinces.remove();
  foreground.querySelector('.atlas-province-labels').remove();
  // Water and paper remain above the relief, exactly as in the source atlas.
  while(foregroundLand.firstElementChild){const child=foregroundLand.firstElementChild;child.remove();if(child.classList.contains('terrain-relief'))break;}
  for(const child of [...foreground.children]){if(child===foregroundLand)break;if(child.tagName!=='defs')child.remove();}
  const layers=['terrain-landscape','terrain-relief'].map(cls=>{
   const node=copy.querySelector('.'+cls);node.remove();
   return {cls,markup:defs+'<g clip-path="url(#terrain-land-clip)">'+serialize(node)+'</g>'};
  });
  for(const node of [...clipped.children].slice(baseCount))node.remove();
  while(clipped.nextElementSibling)clipped.nextElementSibling.remove();
  layers.unshift({cls:'terrain-base',markup:serialize(copy)});
  layers.push({cls:'terrain-foreground',markup:serialize(foreground)});
  terrainLayers.set(season,{layers:layers.map(({cls,markup})=>({cls,url:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">'+markup+'</svg>')})),provinces:serialize(provinces)});
 }
 const cached=terrainLayers.get(season);
 // Vectors are immutable sources for the texture pyramid. Once decoded, the
 // parent bitmaps stay resident during movement and while the camera rests.
 if(terrain.dataset.isolated!=='true'){
  terrain.innerHTML=cached.layers.map(({cls,url})=>`<g class="${cls}"><image href="${url}" width="1024" height="1024" pointer-events="none"/></g>`).join('')+cached.provinces;
  terrain.dataset.isolated='true';
 }
 const images=[...terrain.querySelectorAll('image')];
 images.forEach(image=>image.dataset.mapTerrainBase='');
 const detailTiles=prepareTerrainTiles(terrain,cached.layers);
 // Keep one season of screen-resolution textures in memory. At a wide view
 // they already exceed the display resolution; retain vectors for close detail.
 if(previewSeason!==season){
  previewSeason=season;previewGeneration++;
  for(const entry of terrainLayers.values())for(const layer of entry.layers){if(layer.preview)URL.revokeObjectURL(layer.preview);delete layer.preview;delete layer.previewTask;delete layer.preload;}
 }
 const generation=previewGeneration;
 for(const layer of cached.layers)layer.previewTask??=(async()=>{
  const img=new Image();img.src=layer.url;await img.decode();
  await new Promise(resolve=>globalThis.requestIdleCallback?requestIdleCallback(resolve,{timeout:100}):setTimeout(resolve,0));
  if(generation!==previewGeneration)return;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=2048;
  canvas.getContext('2d').drawImage(img,0,0,2048,2048);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve));canvas.width=canvas.height=0;
  if(blob&&generation===previewGeneration){layer.preview=URL.createObjectURL(blob);layer.preload=new Image();layer.preload.src=layer.preview;await layer.preload.decode();}
 })().catch(()=>{});
 let moving=false;
 const preview=(active,view,scale)=>{moving=active;images.forEach((image,i)=>{const layer=cached.layers[i],url=layer.preview||layer.url;if(image.getAttribute('href')!==url)image.setAttribute('href',url);});if(view)detailTiles.update(view,scale,active);};
 preview.destroy=()=>detailTiles.destroy();
 Promise.all(cached.layers.map(layer=>layer.previewTask)).then(()=>{if(generation===previewGeneration&&svg.isConnected){terrain.dataset.previewReady=String(cached.layers.every(layer=>layer.preview));preview(moving);}});
 return preview;
}
export function mapAsset(s,ui){const m=art.active&&art.pack.worldMap,url=m?.images?.[ui.mapSeason||'summer'];return url&&!art.failed.has(url)&&s.cities.every(c=>m.cities[c.id])?url:null;}
export function mapArmyPosition(s,a,anchors){
 if(!a.travel)return {...anchors[a.location]};
 const from=anchors[a.travel.from],to=anchors[a.travel.to],t=clamp(a.travel.progress/roadLength(s,a.travel.from,a.travel.to),0,1);
 return roadPoint({...from,id:a.travel.from},{...to,id:a.travel.to},t,a.travel.road||'main');
}
// Project encounters onto roads without changing any rule-space distance.
export function mapBattlePosition(s,r,anchors){
 if(r.kind==='siege'&&anchors[r.cityId])return anchors[r.cityId];
 const participant=r.armies?.find(a=>a.travel);if(participant)return mapArmyPosition(s,participant,anchors);
 let best=null;
 for(const [from,to]of s.roads){const a=s.cities.find(c=>c.id===from),b=s.cities.find(c=>c.id===to),dx=b.x-a.x,dy=b.y-a.y,t=clamp(((r.point.x-a.x)*dx+(r.point.y-a.y)*dy)/(dx*dx+dy*dy),0,1),distance=Math.hypot(r.point.x-a.x-t*dx,r.point.y-a.y-t*dy);
  if(!best||distance<best.distance){const p=anchors[from],q=anchors[to];best={distance,x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};}
 }return best||anchors[r.cityId]||{x:512,y:512};
}
export function strategicArtMap(s,ui,army,options){
 s=intelligenceWorld(s);
 if(s.campaign?.scenarioId)return nationalArtMap(s,ui,army,options);
 if(!s.cities.every(c=>MAP_CITIES[c.id]))return null;
 const anchors=MAP_CITIES,v=ui.strategicMapView||THEATER_VIEW,connection=army?supplyConnection(s,army):null;
 const line=(a,b,cls)=>`<path d="M${a.x} ${a.y}L${b.x} ${b.y}" class="${cls}"/>`;
 const supply=renderSupplyRoute(s,army,connection,anchors);
 const previous=ui.armyArtPositions||{};ui.armyArtPositions={};
 return `<div class="national-map-tools"><div><b>山河舆图 · 中原</b></div><div><button type="button" data-map-view="national">全国</button><button type="button" data-map-view="theater">中原</button></div></div>
 <svg class="strategy-world strategy-world-art strategy-world-drawn" data-art-ready="true" viewBox="${v.x} ${v.y} ${v.width} ${v.height}" tabindex="0" role="group" aria-label="全国地图，中原九城可交互；方向键平移，加减键缩放"><title>山河舆图 · 中原战区</title>
 <g class="national-map-terrain">${terrainDrawing(ui.mapSeason)}</g>
 ${renderRoads(s,anchors)}
 ${renderMarchRoute(s,army,anchors)}${supply}
 ${s.cities.map(c=>{const p=anchors[c.id];return `<g data-city="${c.id}" tabindex="0" role="button" aria-label="${esc(c.name)}，${esc(FACTIONS[c.owner].name)}" class="strategy-city ${c.owner} ${ui.city===c.id?'selected':''}" transform="translate(${p.x} ${p.y}) scale(.88)">${citySoldierLabel(s,c,-40)}<circle class="city-halo" r="37"/>${cityDrawing(c.id==='baima'||c.id==='guandu')}<rect class="city-nameplate" x="-37" y="32" width="74" height="28" rx="4"/><text y="53">${esc(c.name)}</text><g transform="translate(0 18)">${cityStaffBadge(s,c)}</g><title>${esc(c.name)} · ${cityIntelligence(s,c.id).visible?'粮草 '+Math.round(c.grain).toLocaleString('zh-CN'):'无当前视野'}</title></g>`;}).join('')}
 ${armyMapMarkers(s,ui,a=>mapArmyPosition(s,a,anchors))}
 ${battleMapMarkers(s,r=>mapBattlePosition(s,r,anchors))}${fogMarkup(s,'theater-fog',o=>mapArmyPosition(s,o,anchors))}</svg>`;
}
const mapControllers=new WeakMap();
export function detachStrategicMap(root){mapControllers.get(root)?.destroy();mapControllers.delete(root);}
export function canReuseMap(root,day,override){
 const controller=mapControllers.get(root);
 return !!controller?.ready()&&(day===undefined||controller.season===mapSeasonForDay(day,override));
}
export function updateMapView(root,world,ui,options){mapControllers.get(root).present(world,ui,options);}
export function refreshMapStaff(root,s,city){return mapControllers.get(root)?.refreshStaff(s,city)??false;}
export function attachStrategicMap(root,ui,onFailure){
 detachStrategicMap(root);
 const bindings=new AbortController();
 const listen=(node,event,handler,options={})=>node?.addEventListener(event,handler,{...options,signal:bindings.signal});
 const svg=root.querySelector('.strategy-world-art');if(!svg)return;
 prepareMapFigures(svg);
 const national=svg.dataset.national==='true';
 const season=svg.querySelector('.ancient-atlas-terrain')?.dataset.season||ui.mapSeason||'summer';
 const deferResources=national&&art.catalogPending;
 if(deferResources)svg.classList.add('map-resource-pending');else svg.classList.remove('map-resource-pending');
 // Group the SVG once before the first layout read shared by camera and GPU.
 const camera=national?prepareMapCameraRenderer(svg):null;
 const gpu=national&&svg.dataset.mapGPUDisabled!=='true'?prepareMapGPU(root,svg,{season,withPlaces:(read,changed)=>{
  // Include culled places when projecting the text layer, even on a cold
  // start in a single city. Restore culling before the next paint.
  const detached=[];
  for(const [node,slot] of cullSlots)if(!node.parentNode&&(!changed||changed.has(node))){slot.after(node);detached.push(node);}
  try{return read();}finally{for(const node of detached)node.remove();}
 },onFailure:error=>{
  console.warn('GPU map fallback:',error.message);svg.dataset.mapGPUDisabled='true';
  // Let the owner restore its route editor and current camera with the fallback.
  if(onFailure){onFailure();return;}
  detachStrategicMap(root);const v=ui.strategicMapView;if(v)svg.setAttribute('viewBox',[v.x,v.y,v.width,v.height].join(' '));attachStrategicMap(root,ui);
 }}):null;
 if(national&&!gpu&&!deferResources&&svg.dataset.gpuMarkup==='true'){
  const terrain=svg.querySelector('.national-map-terrain');if(terrain?.querySelector('[data-gpu-terrain]'))terrain.innerHTML=nationalTerrain(season);
  for(const place of svg.querySelectorAll('.node-city,.node-metropolitan-site')){const source=place.querySelector('[data-city-model],[data-city-public-model]'),compact=place.querySelector('.map-city-model');if(source&&compact){const model=JSON.parse(source.textContent);compact.outerHTML=source.matches('[data-city-public-model]')?cityLocationModelMarkup(model):cityCompactMarkup(model,{season});}place.querySelector('[data-city-scene]')?.replaceChildren();}
  delete svg.dataset.gpuMarkup;
 }
 if(gpu){svg.classList.add('map-resource-pending');svg.classList.remove('map-camera-moving');}
 const terrainPreview=gpu?((active,view)=>gpu.apply(view,active)):national&&!deferResources?prepareTerrain(svg):null;
 const restoreEffects=national&&!gpu&&!deferResources?prepareMapEffects(svg):null;
 let buildingCard=null;
 const closeBuilding=()=>{buildingCard?.remove();buildingCard=null;};
 const [x,y,width,height]=svg.getAttribute('viewBox').split(/\s+/).map(Number);
 let view={x,y,width,height},drag=null,frame=0,restoreFrame=0,animation=null,previewTimer=0,flight=0;
 let wheel=null;
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 const stopFlight=()=>{
  if(!flight)return;
  cancelAnimationFrame(flight);flight=0;delete svg.dataset.mapFlight;
 };
 const sprites=gpu||(national&&!deferResources?prepareMapSprites(svg):null);
 let layoutForces,screenGlyphs=[],layoutScale=1,focusedCity=null,focusedLabelOffset=0,focusedLabelX=0;
 let commandMap=!!svg.closest('.map-command-screen'),workspace=svg.closest('.strategy-map-first');
 const detailLabel=root.querySelector('[data-map-detail-label]');
 const detailButtons=[...root.querySelectorAll('[data-map-view="metropolis"],[data-map-view="settlements"],[data-map-view="city"]')];
 // The map is replaced when game state changes; camera movement reuses its nodes.
 const places=[...svg.querySelectorAll('.node-city,.node-metropolitan-site')].map(node=>({node,x:+node.dataset.x,y:+node.dataset.y,source:node.querySelector('[data-city-model]'),scene:node.querySelector('[data-city-scene]'),compact:node.querySelector('.map-city-model'),sites:[],interactive:false}));
 for(const place of places){
  place.id=place.node.dataset.city||place.node.dataset.commandCity||place.node.dataset.junction;
  place.kind=place.node.classList.contains('node-junction')?'junction':null;
  place.primary=place.node.classList.contains('node-city')&&place.node.dataset.citySize==='large';
  place.metropolisId=place.node.dataset.metropolis||place.id;
  place.targetSelected=place.node.dataset.mapTarget==='selected';
  const layout=place.source?JSON.parse(place.source.textContent).layout:null;
  place.modelScale=layout?.mapScale??+(place.compact?.dataset.modelScale||0);
  // The streets between roofs belong to the same place. Keep this behind
  // the buildings so the modifier shortcut still has a precise target.
  if(place.modelScale&&!place.node.querySelector('.map-town-hit')){
   const hit=document.createElementNS(svg.namespaceURI,'ellipse');
   hit.setAttribute('class','map-town-hit');
   hit.setAttribute('rx',TOWN_FRAME.width*.4*place.modelScale);
   hit.setAttribute('ry',TOWN_FRAME.height*.4*place.modelScale);
   place.node.prepend(hit);
  }
  place.labelOffset=(layout?.kind==='gate'?165:layout?.kind==='port'?185:197)*place.modelScale;
  const overview=place.node.querySelector('[data-overview-bounds]');
  const [x,y,w,h]=(overview?.dataset.overviewBounds||'-5 -5 10 10').split(' ').map(Number);
  place.overviewBounds={x,y,w,h};
  const [ax,ay,aw,ah]=(overview?.dataset.overviewArtBounds||'-5 -5 10 10').split(' ').map(Number);
  place.overviewArtBounds={x:ax,y:ay,w:aw,h:ah};
 }
 const placeByNode=new Map(places.map(place=>[place.node,place]));
 const registerSprite=(place,node,kind)=>sprites?.register(node,kind+'|'+season,()=>{
  place.sites=[...place.node.querySelectorAll('[data-city-building]')];
  for(const site of place.sites){site.setAttribute('tabindex',place.interactive?'0':'-1');site.setAttribute('role',place.interactive?'button':'presentation');}
 });
 for(const place of places){
  if(place.compact)registerSprite(place,place.compact,'compact');
  // Closing a map card can preserve the populated SVG while rebuilding the
  // renderer. Its hit regions and the new GPU scene must be rebound together.
  const retained=place.scene?.querySelector('.city-scene');
  if(retained){
   place.sites=[...retained.querySelectorAll('[data-city-building]')];
   registerSprite(place,retained,'interior');
  }
 }
 const routeOrigin=node=>commandMap&&!!ui.commandRoute&&node.dataset.commandCity===ui.commandRoute[0];
 const priority=node=>Number(node.dataset.mapTarget==='selected')*16+(node.classList.contains('selected')||routeOrigin(node))*8+Number(node.dataset.mapTarget==='eligible')*4+node.classList.contains('node-city')*2+(node.dataset.citySize==='large');
 const nodes=[...svg.querySelectorAll('.national-node,.node-metropolitan-site')].map((node,index)=>({node,index,x:+node.dataset.x,y:+node.dataset.y,selected:node.dataset.mapTarget==='selected'||node.classList.contains('selected'),city:node.classList.contains('node-city'),staff:!!node.querySelector('.map-staff-status'),name:node.querySelector('.national-place-name,.junction-name')?.textContent||'',labels:[...node.querySelectorAll('.map-city-banner,.national-place-name,.map-city-soldiers,.map-city-gold,.map-city-grain,.map-staff-status,.junction-name')]}));
 const byPriority=(a,b)=>priority(b.node)-priority(a.node)||a.index-b.index;
 nodes.sort(byPriority);
 for(const item of nodes){
  const {node,labels}=item;
  const glyph=node.querySelector('[data-map-glyph]');
  item.legend=glyph?.querySelector('.town-legend');
  item.garrison=glyph?.querySelector('.map-city-soldiers');
  item.seal=item.legend?.querySelector('.town-seal,.atlas-gate-outline');
  // The text is painted in screen space. Its invisible hit rectangle must
  // follow the same offset when neighbouring place names are moved apart.
  const nameHit=node.classList.contains('node-junction')&&glyph?.querySelector('.junction-hit');
  if(nameHit)labels.push(nameHit);
  if(glyph&&!glyph.querySelector('.command-target-hit')){const hit=document.createElementNS('http://www.w3.org/2000/svg','circle');hit.setAttribute('class','command-target-hit');hit.setAttribute('r','20');glyph.prepend(hit);}
  item.hit=glyph?.querySelector('.command-target-hit');
 }

 const cullSlots=new Map(nodes.map(item=>{const slot=document.createComment('map-place');item.node.before(slot);return [item.node,slot];}));
 const showNode=(item,show)=>{
  const slot=cullSlots.get(item.node);
  if(show){if(item.node.parentNode!==slot.parentNode)slot.after(item.node);if(item.node.style.display)item.node.style.display='';}
  else if(item.node.parentNode)item.node.remove();
 };
 const glyphs=[...svg.querySelectorAll('[data-map-glyph]')].filter(node=>!node.closest('[data-metropolis-focus],.bandit-map-marker')).map(node=>({node,place:node.closest('.node-city,.node-metropolitan-site')}));
 const banners=[...svg.querySelectorAll('.map-city-banner')];
 const overviewGlyphs=[...svg.querySelectorAll('[data-map-overview-glyph]')].map(node=>({node,label:node.querySelector('.overview-place-name'),place:placeByNode.get(node.closest('.node-city,.node-metropolitan-site'))}));
 const geography=[...svg.querySelectorAll('.geography-labels text')].map(node=>{
  const size=+(node.getAttribute('font-size')||node.parentElement.getAttribute('font-size')||13);
  node.style.fontSize=(size*1.25)+'px';node.style.letterSpacing='2px';node.style.strokeWidth='1.4px';
  if(!geographySources.has(node))geographySources.set(node,node.getAttribute('transform')||'');
  const transform=geographySources.get(node),anchor=transform.match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/);
  return {node,x:+node.getAttribute('x'),y:+node.getAttribute('y'),anchorX:anchor?+anchor[1]:+node.getAttribute('x'),anchorY:anchor?+anchor[2]:+node.getAttribute('y'),transform};
 });
 const metropolises=[...svg.querySelectorAll('[data-metropolis-focus]')].map((node,index)=>({node,index,glyph:node.querySelector('[data-map-glyph]'),x:+node.dataset.x,y:+node.dataset.y,badge:node.querySelector('[data-metropolis-projects]'),width:+node.querySelector('.metropolis-label').getAttribute('width'),hidden:false})).sort(byPriority);
 const regions=[...svg.querySelectorAll('[data-map-region],[data-metropolis-region]')];
 const readMarkers=()=>[...svg.querySelectorAll('[data-map-army-anchor]')].sort((a,b)=>Number(b.classList.contains('selected'))-Number(a.classList.contains('selected'))).map((node,index)=>{
  const card=node.querySelector('[data-map-army-card]'),slot=node.querySelector('[data-figure-slot]'),company=slot.querySelector('[data-map-figure]');
  return {node,index,x:+node.dataset.x,y:+node.dataset.y,glyph:node.querySelector('[data-map-army-glyph]'),card,height:+card.dataset.cardHeight||ARMY_CARD.height,
   slot,figure:MAP_FIGURES[company.dataset.mapFigure],facing:company.transform.baseVal.getItem(0).matrix.a,
   key:node.dataset.campaignArmy||node.dataset.scoutTask||node.dataset.transportOfficer||String(index),
   link:node.querySelector('.army-ground-link'),line:node.querySelector('.army-location-line')};
 });
 const readEncounters=()=>[...svg.querySelectorAll('[data-map-battle-anchor]')].map(node=>({x:+node.dataset.x,y:+node.dataset.y,battle:true,width:112,height:24,glyph:node.querySelector('[data-map-battle-glyph]'),card:node.querySelector('.encounter-card')}));
 let markers=readMarkers(),encounters=readEncounters();
 const bandits=[...svg.querySelectorAll('.bandit-map-marker')].map(node=>({x:+node.dataset.x,y:+node.dataset.y,width:Math.max(44,[...node.querySelector('text').textContent].length*11),height:50,glyph:node.querySelector('[data-map-glyph]'),line:node.querySelector('[data-bandit-location]')}));
 // Opacity is not inherited. Set it on each visual layer instead of changing
 // root custom properties, which restyle every mountain, building and road.
 const opacityLayers=national?[
  ['.map-metropolises',(b,d)=>b.metropolis*(1-d)],
  ['.metropolis-footprints',b=>b.metropolis],
  ['.national-node>[data-map-glyph],.strategy-junction>[data-map-glyph]',b=>b.settlements],
  ['.atlas-province-labels',b=>.3*(1-b.interior)],
  ['.terrain-relief',b=>1-b.interior*.22],
  ['.terrain-landscape',b=>1-b.interior*.12],
  ['.map-road',b=>.55+b.settlements*.45]
 ].map(([selector,value])=>({nodes:[...svg.querySelectorAll(selector)],value,last:null})):[];
 const attr=(node,key,value)=>{value=String(value);if(node.getAttribute(key)!==value)node.setAttribute(key,value);};
 // The camp badge is offset from its road node. Keep its hit area and
 // leader line together between collision passes, including wheel frames.
 const positionCamp=({glyph,line,dx,dy},scale)=>{
  const x=dx*scale,y=dy*scale;
  attr(glyph,'transform',`translate(${x} ${y}) scale(${scale})`);
  attr(line,'x2',x);attr(line,'y2',y);
 };
 const detailStatus=level=>{
  if(national&&svg.dataset.mapDetail!==level)svg.dataset.mapDetail=level;
  const text=MAP_DETAIL_NAMES[level];if(detailLabel&&detailLabel.textContent!==text)detailLabel.textContent=text;
  for(const button of detailButtons)attr(button,'aria-pressed',({metropolis:'metropolis',settlements:'settlements',city:'interior'})[button.dataset.mapView]===level);
 };
 const visible=(p,margin)=>p.x>=view.x-margin&&p.x<=view.x+view.width+margin&&p.y>=view.y-margin&&p.y<=view.y+view.height+margin;
 const point=(surface,e)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(surface.getScreenCTM().inverse());
 const apply=(manual=true,animate=false,continuous=false)=>{
  if(!continuous){wheel=null;stopFlight();}
  if(frame){cancelAnimationFrame(frame);frame=0;}
  // Camera transforms and screen-sized overlays are independent of entity
  // resource construction and the slower label collision pass.
  if(continuous&&national){
   view=clampMapView(view);if(manual)ui.mapCameraManual=true;ui.strategicMapView={...view};
   detailStatus(mapDetailLevel(view));
   animation?.remove();animation=null;camera.apply(view);
   const pixelScale=(Math.min(view.width,view.height)>=720?1.05:Math.min(1.45,Math.max(1.05,bounds.height/720)))/camera.scale(view);
   // Avoid remounting entire towns on every wheel reversal. Keep their
   // hit shapes inaccessible until visible, then prune on the settled pass.
   const reuse=gpu&&svg.dataset.mapGPUReady==='true',margin=Math.max(40,100*pixelScale);
   for(const item of nodes){
    const show=placeByNode.get(item.node)?.renderable!==false&&visible(item,margin);
    if(reuse&&!show&&item.node.parentNode){if(!item.node.style.display)item.node.style.display='none';}
    else showNode(item,show);
   }
   for(const item of screenGlyphs)if(item.node.isConnected&&item.node.style.display!=='none'&&!item.node.closest('.is-marker-hidden'))attr(item.node,'transform',`scale(${pixelScale/layoutScale}) ${item.transform}`);
   for(const glyph of glyphs)if(glyph.node.isConnected&&glyph.place?.style.display!=='none'&&glyph.node.style.display!=='none')attr(glyph.node,'transform',`${glyph.place===focusedCity?`translate(${focusedLabelX} ${focusedLabelOffset}) `:''}scale(${pixelScale})`);
   for(const marker of bandits)positionCamp(marker,pixelScale);
   for(const {node,x,y,transform}of geography)if(node.style.display!=='none')attr(node,'transform',`${transform} translate(${x} ${y}) scale(${pixelScale}) translate(${-x} ${-y})`);
   sprites?.pause();
   if(gpu)attr(svg,'data-map-camera-moving','true');else svg.classList.add('map-camera-moving');
   terrainPreview?.(true,view,camera.scale(view)*(globalThis.devicePixelRatio||1));return;
  }
  // Read layout before changing styles, classes, viewBox or city geometry.
  const screenWidth=svg.clientWidth,screenHeight=svg.clientHeight;
  const labelLimit=Math.max(6,Math.min(28,Math.floor(screenWidth*screenHeight/26000)));
  const screenBox=svg.getBoundingClientRect(),occluders=workspace?[...workspace.querySelectorAll('.sovereign-hud,.world-toolbar,.faction-navigation,.world-turn,.world-commands,.opening-plan,.turn-plan-badge,.map-information,.map-search[open] .national-search,.national-legend[open]>div,.strategy-notice,.national-map-tools,.encounter-callout,.map-workspace-actions,.map-quick-directory')].map(node=>node.getBoundingClientRect()).filter(r=>r.width&&r.height):[];
  const previous=animate?svg.viewBox.animVal:null,from=previous?{x:previous.x,y:previous.y,width:previous.width,height:previous.height}:null;
  if(!continuous){clearTimeout(previewTimer);cancelAnimationFrame(restoreFrame);restoreFrame=0;}
  if(gpu)svg.dataset.mapCameraMoving=String(continuous);else svg.classList.toggle('map-camera-moving',continuous);
  const terrainPixels=Math.min(screenWidth/view.width,screenHeight/view.height)*(globalThis.devicePixelRatio||1);
  if(!gpu)terrainPreview?.(continuous,view,terrainPixels);
  animation?.remove();animation=null;
  if(national)view=clampMapView(view);else {view.x=clamp(view.x,0,1024-view.width);view.y=clamp(view.y,0,1024-view.height);}
  if(manual)ui.mapCameraManual=true;
  ui.strategicMapView={...view};
  if(camera)camera.apply(view);else svg.setAttribute('viewBox',`${view.x} ${view.y} ${view.width} ${view.height}`);svg.classList.toggle('map-detail',Math.min(view.width,view.height)<=420);svg.classList.toggle('map-overview',Math.min(view.width,view.height)>=720);
  const level=mapDetailLevel(view),blend=mapDetailBlend(view),distant=national?overviewSymbolBlend(view):0,overview=Math.min(view.width,view.height)>=720,close=national&&level==='interior';
  svg.classList.toggle('map-distant-symbols',distant>0);svg.dataset.distantBlend=String(distant);
  for(const layer of opacityLayers){const value=layer.value(blend,distant);if(value!==layer.last){for(const node of layer.nodes){node.style.setProperty('opacity',value,'important');node.style.display=value?'':'none';}layer.last=value;}}
  if(national)for(const key of Object.keys(MAP_DETAIL_NAMES))svg.classList.toggle('map-layer-'+key,key===level);
  detailStatus(level);
  svg.classList.toggle('map-close',close);svg.classList.toggle('map-interior',close&&Math.min(view.width,view.height)<=90);
  workspace?.classList.toggle('city-view',close);
  if(!close&&buildingCard?.dataset.compact!=='true')closeBuilding();
  const center={x:view.x+view.width/2,y:view.y+view.height/2},nearby=places.filter(p=>p.source&&visible(p,40));
  const sceneFocus=blend.interior>0?nearby.reduce((best,p)=>!best||Math.hypot(p.x-center.x,p.y-center.y)<Math.hypot(best.x-center.x,best.y-center.y)?p:best,null)?.node:null;
  const cityFocus=close&&!commandMap?sceneFocus:null;
  const unit=Math.min(screenWidth/view.width,screenHeight/view.height)||1,left=screenBox.x+(screenWidth-view.width*unit)/2,top=screenBox.y+(screenHeight-view.height*unit)/2;
  const pixelScale=(overview?1.05:Math.min(1.45,Math.max(1.05,screenHeight/720)))/unit;
  const uiBlocks=occluders.map(r=>({x:view.x+(r.x-left)/unit,y:view.y+(r.y-top)/unit,w:r.width/unit,h:r.height/unit}));
  const site=places.find(p=>p.node===cityFocus);
  // The opening plan occupies the bottom centre even on wide screens.
  // Check the whole caption, including the last row of staffing information.
  const below=site&&site.y+site.labelOffset;
  const side=site&&screenWidth>screenHeight*1.45&&(below+68*pixelScale>view.y+view.height||
   uiBlocks.some(r=>site.x+42*pixelScale>r.x&&site.x-42*pixelScale<r.x+r.w&&below+68*pixelScale>r.y&&below<r.y+r.h));
  const focusLabelOffset=side?-12/unit:site?.labelOffset||0;
  focusedCity=cityFocus;focusedLabelOffset=focusLabelOffset;
  focusedLabelX=side?Math.min(view.width*.41,site.modelScale*264+62/unit):0;
  const focusMetropolis=places.find(p=>p.id===ui.city)?.metropolisId;
  const overviewSites=layoutOverviewSites(places,{view,scale:pixelScale,selectedId:ui.city,limit:labelLimit,occluders:uiBlocks});
  if(buildingCard&&buildingCard.dataset.compact!=='true'&&buildingCard.dataset.cityId!==(cityFocus?.dataset.city||cityFocus?.dataset.commandCity||cityFocus?.dataset.junction))closeBuilding();
  if(buildingCard?.dataset.compact==='true'&&!nearby.some(p=>(p.node.dataset.city||p.node.dataset.commandCity||p.node.dataset.junction)===buildingCard.dataset.cityId))closeBuilding();
  for(const place of places){
   const {node,scene,source,compact}=place;
   const density=regionalSiteOpacity(place,{size:Math.min(view.width,view.height),settlements:blend.settlements,selectedId:ui.city,focusMetropolis});
   place.renderable=density>0&&(distant<1||overviewSites.has(place.id));
   place.density=density;
   node.style.display=place.renderable?'':'none';
   node.classList.toggle('is-town-focused',node===cityFocus);
   // Neighbours retain their complete compact building models. Only the
   // nearest settlement needs the panorama, staff and interactive districts.
   const show=blend.interior>0&&source&&node===sceneFocus;
   // Only the far national view uses symbols. Buildings return at their fixed
   // world coordinates when zooming into the operation area.
   if(compact){const opacity=String((show?1-blend.interior:1)*(1-distant)*density);if(compact.style.opacity!==opacity)compact.style.opacity=opacity;compact.style.display=distant===1?'none':'';compact.dataset.densityOpacity=String(density);}
   if(scene){
    const display=show?'':'none';if(scene.style.display!==display)scene.style.display=display;
    const opacity=String(blend.interior);if(scene.style.opacity!==opacity)scene.style.opacity=opacity;
    let created=false;
    if(show&&!scene.childElementCount){scene.innerHTML=citySceneMarkup(JSON.parse(source.textContent),{season,gpu:!!gpu});art.decorate(scene);place.sites=[...scene.querySelectorAll('[data-city-building]')];registerSprite(place,scene.querySelector('.city-scene'),'interior');created=true;}
    const interactive=node===cityFocus&&!commandMap;
    if(created||interactive!==place.interactive){for(const site of place.sites){attr(site,'tabindex',interactive?'0':'-1');attr(site,'role',interactive?'button':'presentation');}place.interactive=interactive;}
   }
   attr(node,'tabindex',!place.renderable||commandMap&&level==='metropolis'&&distant<.5?'-1':'0');
  }
  for(const {node,label,place} of overviewGlyphs){const layout=place&&overviewSites.get(place.id),show=distant>0&&layout;attr(node,'transform',`scale(${pixelScale})`);node.style.opacity=String(distant);node.style.display=show?'inline':'none';if(label){label.style.display=layout?.labelVisible?'':'none';if(layout)attr(label,'y',layout.labelY);}}
  for(const banner of banners)attr(banner,'height',overview?'18':'38');for(const glyph of glyphs)attr(glyph.node,'transform',`${glyph.place&&glyph.place===cityFocus?`translate(${focusedLabelX} ${focusLabelOffset}) `:''}scale(${pixelScale})`);
  const overlaps=(a,b)=>a.x<b.x+b.w+3*pixelScale&&a.x+a.w+3*pixelScale>b.x&&a.y<b.y+b.h+3*pixelScale&&a.y+a.h+3*pixelScale>b.y;
  // The route editor is mounted after this layout. Reserve the node centres
  // and draggable midpoint of each leg before placing any selectable names.
  const routeBlocks=[];
  // Reserve selectable centers even before there is a route to draw.
  if(commandMap){
   const targets=nodes.filter(item=>visible(item,100*pixelScale)&&placeByNode.get(item.node)?.renderable!==false);
   for(const {node,x,y,hit} of targets){
    let radius=20*pixelScale;
    for(const other of targets){
     if(node===other.node||Math.abs(other.x-x)>2*radius||Math.abs(other.y-y)>2*radius)continue;
     radius=Math.min(radius,Math.hypot(other.x-x,other.y-y)/2);
    }
    if(hit)attr(hit,'transform',`scale(${radius/(20*pixelScale)})`);
    if(node.dataset.mapTarget==='unavailable')continue;
    const r=Math.min(radius,12*pixelScale);
    routeBlocks.push({node,x:x-r,y:y-r,w:2*r,h:2*r});
   }
  }
  if(commandMap&&ui.commandRoute){
   const route=ui.commandRoute.map(id=>places.find(p=>p.id===id));
   const reserve=(x,y,r,node)=>routeBlocks.push({x:x-r,y:y-r,w:2*r,h:2*r,node});
   for(const [i,p] of route.entries()){
    if(!p)continue;
    reserve(p.x,p.y,20*pixelScale,p.node);
    const a=route[i-1];
    if(a)reserve((a.x+p.x)/2,(a.y+p.y)/2,Math.min(18/unit,Math.hypot(p.x-a.x,p.y-a.y)*.3));
   }
  }
  // Scale shaped text instead of changing its font and laying it out per frame.
  const forceScale=pixelScale*.95,zoom=1+clamp((500-Math.min(view.width,view.height))/530,0,.8);
  const initialMarkers=markers,initialBodies=mapFigurePositions(markers,forceScale,zoom);
  const forceBlocks=initialBodies.filter((_,i)=>visible(markers[i],50*pixelScale));
  const labels=[],badgeBlocks=[],visibleGarrisons=[];
  for(const item of nodes){
   const {node,staff,selected,city}=item,show=placeByNode.get(node)?.renderable!==false&&visible(item,Math.max(40,100*pixelScale));
   showNode(item,show);
   if(!show||!blend.settlements)continue;
   const labelWidth=city?(staff?78:54):Math.max(24,[...item.name].length*13),port=node.classList.contains('node-port');
   // Move the seal, name and hit shape together, leaving garrison counts
   // above the walls. Reserve the displaced rectangle in the collision pass.
   const gate=node.classList.contains('node-gate');
   const underModel=item.legend&&!commandMap&&node!==cityFocus;
   const drop=underModel?Math.max(0,placeByNode.get(node).labelOffset*.88+(gate?5:-10)*pixelScale):0;
   const shift=gate&&!commandMap?-(labelWidth+9)/2:0;
   if(item.legend&&(!commandMap||!city))attr(item.legend,'transform',`translate(${shift} ${drop/pixelScale})`);
   const x=item.x+(node===cityFocus?focusedLabelX:0)+(city?-(staff?39:36):port?-labelWidth/2:9+shift)*pixelScale;
   const y=item.y+(node===cityFocus?focusLabelOffset:drop)+(city?12:port?9:-9)*pixelScale;
   const w=(labelWidth+(city&&!staff?9:0))*pixelScale,h=(city?(commandMap?20:staff?55:overview?18:38):18)*pixelScale;
   const required=selected||routeOrigin(node),overLimit=labels.length>=labelLimit&&node.dataset.mapTarget!=='eligible'&&!required;
   const clear=([dx,dy])=>{
    const box={x:x+dx*pixelScale,y:y+dy*pixelScale,w,h};
    return ![...uiBlocks,...labels].some(r=>box.x<r.x+r.w+10*pixelScale&&box.x+w+10*pixelScale>r.x&&box.y<r.y+r.h+8*pixelScale&&box.y+h+8*pixelScale>r.y)&&
     !routeBlocks.some(r=>r.node!==node&&overlaps(box,r))&&(required||commandMap||!forceBlocks.some(r=>overlaps(box,r)));
   };
   // A short leg often ends between two close prefectures. Let their
   // captions flank the road while their selection circles stay on the map.
   const offsets=!commandMap?[[0,0]]:routeBlocks.length&&node.classList.contains('node-junction')?
    [[0,0],[-50,0],[14,0],[0,-46],[0,24],[0,-70],[0,48]]:[[0,0],[0,-46],[0,24],[0,-70],[-56,0],[56,0],[0,48]];
   const offset=overLimit?null:offsets.find(clear),hidden=!required&&!offset,[dx,dy]=offset||[0,0];
   // A displaced seal belongs to its caption, not to an adjacent town.
   if(item.seal){
    const opacity=hidden&&!commandMap?'0':'';
    if(item.seal.style.opacity!==opacity)item.seal.style.opacity=opacity;
   }
   if(commandMap)for(const el of city&&item.legend?[item.legend]:item.labels)attr(el,'transform',`translate(${dx} ${dy})`);
   if(item.hidden!==hidden){for(const el of item.labels)el.style.visibility=hidden?'hidden':'';item.hidden=hidden;}
   if(!hidden&&(!overview||city||required))labels.push({x:x+dx*pixelScale,y:y+dy*pixelScale,w,h});
   // A selected prefecture has a frame wider than the text. On the main
   // map the garrison is displayed above the model, outside its nameplate.
   if(commandMap&&selected&&node.classList.contains('node-junction'))badgeBlocks.push({x:item.x+(dx-9)*pixelScale,y:item.y+(dy-11)*pixelScale,w:54*pixelScale,h:24*pixelScale});
   if(!commandMap&&item.garrison){
    const badge={x:item.x-45*pixelScale,y:item.y-(node.dataset.citySize==='small'?32:40)*pixelScale,w:90*pixelScale,h:15*pixelScale};
    // Keep the city's troop count above the standard, also on hover. The
    // town close-up already has its own off-centre information block.
    const original=badge.y;
    if(node!==cityFocus){
     for(const body of forceBlocks)if(overlaps(body,badge))badge.y=body.y-badge.h-4*pixelScale;
    }
    attr(item.garrison,'transform',`translate(0 ${(badge.y-original)/pixelScale})`);
    badgeBlocks.push(badge);
    if(selected&&node!==cityFocus)visibleGarrisons.push(badge);
   }
   node.classList.toggle('is-map-name-hidden',hidden);
  }
  // Labels must leave actual city and prefecture footprints unobscured, even
  // when their fixed screen size covers several nearby places on small screens.
  const footprints=places.filter(p=>p.compact&&p.renderable).map(p=>({x:p.x+TOWN_FRAME.x*p.modelScale*(1-distant)+p.overviewBounds.x*pixelScale*distant,y:p.y+TOWN_FRAME.y*p.modelScale*(1-distant)+p.overviewBounds.y*pixelScale*distant,w:TOWN_FRAME.width*p.modelScale*(1-distant)+p.overviewBounds.w*pixelScale*distant,h:TOWN_FRAME.height*p.modelScale*(1-distant)+p.overviewBounds.h*pixelScale*distant}));
  const metroLabels=[];
  for(const item of metropolises){
   const {node,glyph,x:mx,y:my}=item;
   const position=metroLabels.length+labels.length>=labelLimit&&!node.classList.contains('selected')?null:metropolisLabelPosition({x:mx,y:my},pixelScale,view,{footprints,labels:[...uiBlocks,...labels,...metroLabels,...forceBlocks],width:item.width});
   const {dx,dy}=position||{dx:0,dy:-40};
   attr(glyph,'transform',`translate(${dx*pixelScale} ${(dy+58)*pixelScale}) scale(${pixelScale})`);
   const line=node.querySelector('.metropolis-location-line');
   if(line){const nearX=clamp(0,(dx-item.width/2)*pixelScale,(dx+item.width/2)*pixelScale),nearY=clamp(0,dy,dy+24)*pixelScale;attr(line,'d',`M0 0L${nearX} ${nearY}`);line.style.display=position?'':'none';}
   item.hidden=!position;node.classList.toggle('is-label-hidden',item.hidden);node.classList.toggle('is-marker-hidden',item.hidden);attr(node,'aria-hidden',item.hidden);
   if(position)metroLabels.push(position);
  }
  // Scenery names share the same free space as settlement names. Keep only a
  // few useful river/mountain labels instead of filling every gap with text.
  const sceneryLabels=[],occupied=[...forceBlocks,...(distant>.5?overviewSites.values():[...labels,...metroLabels])],sceneryLimit=Math.max(2,Math.floor(labelLimit/3));
  const placedBandits=[];
  for(const marker of bandits){
   const pos=mapMarkerPosition(marker,pixelScale,view,{labels:[...occupied,...uiBlocks,...routeBlocks,...badgeBlocks],footprints});
   marker.dx=pos.dx;marker.dy=pos.dy;positionCamp(marker,pixelScale);
   placedBandits.push(pos);occupied.push(pos);
  }
  for(const {node,x,y,anchorX,anchorY,transform} of geography){
   attr(node,'transform',`${transform} translate(${x} ${y}) scale(${pixelScale}) translate(${-x} ${-y})`);
   const minor=!['黄河','长江'].includes(node.textContent),size=Math.max(18,[...node.textContent].length*13)*pixelScale;
   const r={x:anchorX-size/2,y:anchorY-size/2,w:size,h:size};
   const show=!(minor&&distant===1)&&sceneryLabels.length<sceneryLimit&&visible({x:anchorX,y:anchorY},0)&&![...uiBlocks,...occupied,...sceneryLabels].some(p=>overlaps(r,p));
   node.style.opacity=String(minor?1-distant:1);node.style.display=show?'':'none';if(show)sceneryLabels.push(r);
  }

  // A normal day moves units, while the camera and place labels stay put.
  // Reuse this collision layout until the next camera or interface change.
  layoutForces=()=>{
   // Keep crossed swords on the battlefield. Move both force counts as a
   // single clickable card and reserve the final position for marching units.
   const placed=encounters.map(p=>({x:p.x-26*pixelScale,y:p.y-27*pixelScale,w:52*pixelScale,h:41*pixelScale}));
   placed.push(...placedBandits);
   for(const battle of encounters){
    const pos=mapMarkerPosition(battle,pixelScale,view,{labels:[...labels,...metroLabels,...uiBlocks,...routeBlocks,...badgeBlocks,...placed],footprints});
    attr(battle.glyph,'transform',`scale(${pixelScale})`);
    attr(battle.card,'transform',`translate(${pos.dx-battle.width/2} ${pos.dy-battle.height/2})`);
    placed.push(pos);
   }
   const scale=forceScale,onScreen=r=>r.x>=view.x+4*pixelScale&&r.x+r.w<=view.x+view.width-4*pixelScale&&r.y>=view.y+4*pixelScale&&r.y+r.h<=view.y+view.height-4*pixelScale;
   const bodies=markers===initialMarkers?initialBodies:mapFigurePositions(markers,scale,zoom);
   const captions=[...labels,...metroLabels,...visibleGarrisons];
   for(const [i,marker] of markers.entries()){
    const body=bodies[i];
    attr(marker.glyph,'transform',`scale(${scale})`);
    attr(marker.slot,'transform',`translate(${body.dx} ${body.dy}) scale(${body.size})`);
    attr(marker.link,'x2',body.dx);attr(marker.link,'y2',body.dy);
   }
   placed.push(...bodies);
   for(const [i,marker] of markers.entries()){
    const {dx:ox,dy:oy}=bodies[i],scout=marker.node.classList.contains('scout-map-marker'),width=+marker.card.dataset.cardWidth||ARMY_CARD.width;
    const above=-bodies[i].top-marker.height-5,below=bodies[i].bottom+6,cardTop=scout?below:above;
    const choices=[above,below,above-marker.height-10,below+marker.height+10,-marker.height/2].flatMap(dy=>
     [0,width+10,-width-10,2*width+20,-2*width-20].map(dx=>({dx:dx+ox,dy:dy+oy,x:marker.x+(ox+dx-width/2)*scale,y:marker.y+(oy+dy)*scale,w:width*scale,h:marker.height*scale,distance:Math.hypot(dx,dy-cardTop)}))
    ).sort((a,b)=>a.distance-b.distance);
    const clear=r=>onScreen(r)&&![...placed,...uiBlocks].some(p=>overlaps(r,p));
    const choice=choices.find(r=>clear(r)&&!captions.some(p=>overlaps(r,p)))||choices.find(clear)||choices.find(onScreen)||choices[0];
    placed.push(choice);
    attr(marker.card,'transform',`translate(${choice.dx-width/2} ${choice.dy})`);
    attr(marker.line,'x1',ox);attr(marker.line,'y1',oy);
    attr(marker.line,'x2',choice.dx);attr(marker.line,'y2',choice.dy+(choice.dy<oy?marker.height:0));
   }
   layoutScale=pixelScale;screenGlyphs=[...overviewGlyphs.map(i=>i.node),...metropolises.map(i=>i.glyph),...markers.map(i=>i.glyph),...encounters.map(i=>i.glyph)].filter(Boolean).map(node=>({node,transform:node.getAttribute('transform')||''}));
  };
  layoutForces();
  if(commandMap){const target=places.find(p=>p.targetSelected)?.node;if(target?.parentNode&&target.parentNode.lastChild!==target)target.parentNode.append(target);}
  for(const {node,hidden} of metropolises)attr(node,'tabindex',level==='metropolis'&&!hidden?'0':'-1');
  if(gpu)gpu.update(view,screenBox);else sprites?.update(view,terrainPixels,continuous);
  // SVG animation keeps the saved/base view synchronized with the final camera.
  if(animate&&!national&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   animation=document.createElementNS('http://www.w3.org/2000/svg','animate');
   for(const [key,value]of Object.entries({attributeName:'viewBox',from:Object.values(from).join(' '),to:Object.values(view).join(' '),dur:'220ms',begin:'indefinite',calcMode:'spline',keyTimes:'0;1',keySplines:'.2 .7 .3 1','data-camera-animation':''}))animation.setAttribute(key,value);
   svg.append(animation);animation.beginElement();
  }
 };
 // Travel through actual world coordinates so terrain, labels and input
 // use one camera. Interpolate distance logarithmically for a steady zoom.
 const travel=destination=>{
  wheel=null;stopFlight();
  const start={...view},end=clampMapView(destination);
  const zoom=Math.log(end.height/start.height),ratio=end.height/start.height;
  const motion=reducedMotion;
  if(!gpu||motion.matches||commandMap||Math.abs(zoom)<.025){
   view=end;apply(true,true);return;
  }
  clearTimeout(previewTimer);cancelAnimationFrame(restoreFrame);restoreFrame=0;
  const duration=Math.min(510,260+Math.abs(zoom)*78),begin=performance.now();
  const draw=now=>{
   if(!svg.isConnected||bindings.signal.aborted){stopFlight();return;}
   const t=clamp((now-begin)/duration,0,1);
   if(t===1||motion.matches){stopFlight();view=end;apply();return;}
   const k=t*t*(3-2*t),q=(Math.exp(zoom*k)-1)/(ratio-1);
   view={x:start.x+(end.x-start.x)*q,y:start.y+(end.y-start.y)*q,
    width:start.width+(end.width-start.width)*q,height:start.height+(end.height-start.height)*q};
   apply(true,false,true);
   flight=requestAnimationFrame(draw);
  };
  svg.dataset.mapFlight='true';draw(begin);
 };
 const scheduleApply=(smooth=null)=>{
  wheel=smooth;
  stopFlight();
  if(national)view=clampMapView(view);
  ui.mapCameraManual=true;ui.strategicMapView={...view};
  const restore=()=>{if(!svg.isConnected)return;if(drag||frame){previewTimer=setTimeout(restore,180);return;}apply(true,false,false);};
  clearTimeout(previewTimer);cancelAnimationFrame(restoreFrame);restoreFrame=0;
  if(!frame)frame=requestAnimationFrame(function draw(now){
   frame=0;if(!svg.isConnected)return;
   if(wheel){
    view=reducedMotion.matches?wheel.to:wheelCameraFrame(wheel.from,wheel.to,now-wheel.start);
    if(view===wheel.to)wheel=null;
   }
   apply(true,false,true);
   if(wheel){frame=requestAnimationFrame(draw);return;}
   // Start the quiet period after the movement frame has been presented.
   // Otherwise a slow first paint consumes the timer and restores vectors
   // before the next wheel input, repeating that expensive paint each step.
   restoreFrame=requestAnimationFrame(()=>{restoreFrame=0;previewTimer=setTimeout(restore,180);});
  });
 };
 let bounds=svg.getBoundingClientRect();
 const fitTheater=()=>{const aspect=bounds.width/bounds.height,height=Math.min(1024,view.height,1024/aspect);view=centeredMapView({x:view.x+view.width/2,y:view.y+view.height/2},height*aspect,height);};
 // Resizing a command window crops at a readable zoom instead of squeezing
 // all of its fixed-size city labels and hit targets into the smaller map.
 const fitCommandViewport=()=>{
  if(!national||!commandMap||!bounds.width||!bounds.height)return;
  const previous=ui.commandMapViewport;
  if(view.width<1024||view.height<1024){
   const scale=previous?Math.min(previous.width/view.width,previous.height/view.height):Math.max(600,bounds.height)/view.height;
   view=centeredMapView({x:view.x+view.width/2,y:view.y+view.height/2},bounds.width/scale,bounds.height/scale);
  }
  ui.commandMapViewport={width:bounds.width,height:bounds.height};
 };
 if(!national)fitTheater();
 if(commandMap)fitCommandViewport();
 else if(national&&view.width<1024&&bounds.width>bounds.height*1.1&&Math.abs(view.width-view.height*bounds.width/bounds.height)>1e-8){const center={x:view.x+view.width/2,y:view.y+view.height/2};view=centeredMapView(center,Math.min(1024,view.height*bounds.width/bounds.height),view.height);}
 const zoomTarget=(base,factor,anchor)=>{
  const min=national?MIN_MAP_SIZE:150;
  const ratio=clamp(factor,Math.max(min/base.width,min/base.height),Math.min(1024/base.width,1024/base.height));
  if(ratio===1)return base;
  return {x:anchor.x-(anchor.x-base.x)*ratio,y:anchor.y-(anchor.y-base.y)*ratio,width:base.width*ratio,height:base.height*ratio};
 };
 const zoom=(factor,anchor={x:view.x+view.width/2,y:view.y+view.height/2},continuous=false)=>{
  view=zoomTarget(view,factor,anchor);
  if(continuous)scheduleApply();else apply(true,true);
 };
 const focus=()=>{
  if(national&&commandMap){view=centeredMapView({x:+svg.dataset.focusX,y:+svg.dataset.focusY},360,360);delete ui.commandMapViewport;fitCommandViewport();}
  else if(national)view=metropolitanOverviewView({x:+svg.dataset.focusX,y:+svg.dataset.focusY},bounds.width/bounds.height);
  else {view={...THEATER_VIEW};fitTheater();}ui.mapCameraManual=false;apply(false);
 };
 const nearestPlace=()=>{
  const sites=places.map(p=>p.node),cx=view.x+view.width/2,cy=view.y+view.height/2;
  return sites.sort((a,b)=>Math.hypot(+a.dataset.x-cx,+a.dataset.y-cy)-Math.hypot(+b.dataset.x-cx,+b.dataset.y-cy))[0];
 };
 const placeId=node=>node?.dataset.city||node?.dataset.commandCity||node?.dataset.junction;
 const selectedPlace=()=>{
  const site=places.find(p=>placeId(p.node)===ui.city)?.node;
  return site&&+site.dataset.x>=view.x&&+site.dataset.x<=view.x+view.width&&+site.dataset.y>=view.y&&+site.dataset.y<=view.y+view.height?site:nearestPlace();
 };
 const expandMetropolis=id=>{
  const node=[...svg.querySelectorAll('[data-metropolis-focus]')].find(n=>n.dataset.metropolisFocus===id);if(!node)return;
  travel(metropolitanMemberView(JSON.parse(node.querySelector('[data-metropolis-members]').textContent),bounds.width/bounds.height));
 };
 const metropolisForSelection=()=>{
  const site=selectedPlace();return [...svg.querySelectorAll('[data-metropolis-focus]')].find(n=>n.dataset.metropolisFocus===(site?.dataset.metropolis||placeId(site)));
 };
 // A click opens a card. A double click promotes that selection to the
 // town itself, without a second render detaching the camera mid-flight.
 const dismissMapCard=()=>{
  ui.mapObject=null;ui.mapSupplyArmy=null;
  root.querySelector('.map-object-menu')?.remove();
  root.querySelector('.army-supply-route')?.remove();forgetMarkup(root);
 };
 const inspectCity=id=>{
  if(!national||svg.closest('.map-command-screen'))return;
  const sites=places.map(p=>p.node);
  const node=sites.find(n=>placeId(n)===id)||nearestPlace();
  if(!node)return;
  if(ui.mapObject)dismissMapCard();
  const ratio=bounds.width/bounds.height,scale=placeByNode.get(node)?.modelScale;
  // Frame the actual walls including the approach road and the nameplate.
  const height=scale?Math.max(530*scale,640*scale/ratio,MIN_MAP_SIZE,MIN_MAP_SIZE/ratio):CITY_INTERIOR_SIZE*Math.max(1,1/ratio);
  travel(centeredMapView({x:+node.dataset.x,y:+node.dataset.y},height*ratio,height));
 };
 listen(svg,'map-inspect-city',event=>inspectCity(event.detail?.id));
 for(const b of root.querySelectorAll('[data-map-view]'))listen(b,'click',()=>{
  const key=b.dataset.mapView;if(key==='in'||key==='out')zoom(key==='in'?.8:1.25);
  else if(key==='city')inspectCity(placeId(selectedPlace()));
  else if(key==='settlements'){const metro=metropolisForSelection();if(metro)expandMetropolis(metro.dataset.metropolisFocus);}
  else if(key==='metropolis'){const metro=metropolisForSelection();if(metro){view=metropolitanOverviewView({x:+metro.dataset.x,y:+metro.dataset.y},bounds.width/bounds.height);apply();}}
  else if(key==='territory'){
   if(svg.classList.contains('map-camera-moving')||svg.dataset.mapCameraMoving==='true')apply(true,false,false);
   svg.classList.toggle('hide-territory');ui.mapTerritoryHidden=svg.classList.contains('hide-territory');b.setAttribute('aria-pressed',String(!ui.mapTerritoryHidden));
   gpu?.update(view);
  }else if(key==='selected')focus();else if(key==='national'&&national)travel(NATIONAL_VIEW);else {view={...THEATER_VIEW};apply();}
 });
 for(const [selector,key] of [['.map-search','mapSearchOpen'],['.national-legend','mapLegendOpen']])listen(root.querySelector(selector),'toggle',e=>{ui[key]=e.target.open;scheduleApply();});
 listen(root.querySelector('#national-city-search'),'change',e=>{const node=nodes.find(p=>[p.node.dataset.city,p.node.dataset.commandCity,p.node.dataset.junction].includes(e.target.value))?.node;if(!node)return;ui.mapSearchOpen=false;const search=root.querySelector('.map-search');if(search)search.open=false;view=centeredMapView({x:+node.dataset.x,y:+node.dataset.y},360*bounds.width/bounds.height,360);apply();node.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
 const inspectMetropolis=e=>{const node=e.target.closest?.('[data-metropolis-focus]');if(!node||svg.dataset.mapDetail!=='metropolis')return;e.preventDefault();e.stopPropagation();closeBuilding();expandMetropolis(node.dataset.metropolisFocus);};
 // Selecting a place can recenter the camera between the two clicks.
 // Keep the first target and never activate whatever moved under the pointer.
 let firstPlace=null;
 listen(svg,'click',e=>{
  if(commandMap||!national||e.shiftKey){firstPlace=null;return;}
  if(e.detail===1)firstPlace=e.target.closest('[data-city-building],[data-action]')?null:placeId(e.target.closest('.node-city,.node-metropolitan-site'));
  if(e.detail===2&&firstPlace){e.preventDefault();e.stopImmediatePropagation();}
 },{capture:true});
 listen(svg,'dblclick',e=>{
  if(!firstPlace||commandMap||e.shiftKey)return;
  e.preventDefault();inspectCity(firstPlace);firstPlace=null;
 });
 listen(svg,'click',inspectMetropolis);
 listen(svg,'wheel',e=>{
  e.preventDefault();if(!e.deltaY)return;
  if(camera){
   const factor=mapWheelRatio(e.deltaY,e.deltaMode,bounds.height);
   // Fine trackpad movement already supplies intermediate positions.
   // Accumulate notches against the destination but always start from
   // the last painted camera. Never queue animations behind one another.
   const base=wheel?.to||view,next=zoomTarget(base,factor,camera.point(e,base));
   if(next===base)return;
   if(!gpu||drag||reducedMotion.matches||Math.abs(Math.log(factor))<.06){
    view=next;scheduleApply();
   }else scheduleApply({from:view,to:clampMapView(next),start:performance.now()});
   return;
  }
  const p=point(svg,e),displayed=svg.viewBox.animVal;
  // Several inputs can arrive before painting. Map the cursor onto the
  // pending camera as well, so a moving zoom anchor does not drift.
  const anchor={x:view.x+(p.x-displayed.x)/displayed.width*view.width,y:view.y+(p.y-displayed.y)/displayed.height*view.height};
  zoom(e.deltaY<0?.88:1.14,anchor,true);
 },{passive:false});
 const inspectBuilding=e=>{
  if(commandMap)return;
  // A normal click on a miniature roof belongs to the city or junction.
  const site=e.target.closest('.is-town-focused .map-city-scene [data-city-building]')||
   (e.shiftKey&&e.target.closest('[data-map-building]'));
  if(!site)return;
  e.preventDefault();e.stopPropagation();closeBuilding();
  if(ui.mapObject)dismissMapCard();
  const node=site.closest('.node-city,.node-metropolitan-site'),model=JSON.parse(node.querySelector('script[data-city-model]').textContent);
  buildingCard=document.createElement('section');buildingCard.className='city-building-card';buildingCard.setAttribute('role','region');buildingCard.setAttribute('aria-label',model.name+'建筑详情');buildingCard.innerHTML=cityBuildingCard(model,site.dataset.mapBuilding||site.dataset.cityBuilding);
  buildingCard.dataset.cityId=model.id;
  buildingCard.dataset.compact=String(!!site.dataset.mapBuilding);
  (workspace||root.querySelector('.national-map-stage')).append(buildingCard);art.decorate(buildingCard);
  listen(buildingCard.querySelector('[data-city-card-close]'),'click',()=>{closeBuilding();(site.dataset.mapBuilding?node:site).focus({preventScroll:true});});
 };
 listen(svg,'click',inspectBuilding);
 listen(svg,'keydown',e=>{if(e.key==='Escape'){closeBuilding();return;}if(['Enter',' '].includes(e.key)){inspectMetropolis(e);inspectBuilding(e);}});
 listen(root,'keydown',e=>{if(e.key==='Escape')closeBuilding();});
 listen(svg,'contextmenu',e=>e.preventDefault());
 listen(svg,'pointerdown',()=>{if(wheel)scheduleApply();if(flight)apply();},{capture:true});
 listen(svg,'pointerdown',e=>{if(![0,2].includes(e.button)||(e.button===0&&e.target.closest('[data-road-from],[data-junction],[data-city],[data-command-city],[data-campaign-army],[data-transport-officer],[data-action],[data-metropolis-focus]')))return;closeBuilding();dismissMapCard();const m=camera?{a:camera.scale(view),d:camera.scale(view)}:svg.getScreenCTM();drag={x:e.clientX,y:e.clientY,view:{...view},scaleX:m.a,scaleY:m.d};svg.setPointerCapture(e.pointerId);});
 listen(svg,'pointermove',e=>{if(!drag)return;view={...drag.view,x:drag.view.x-(e.clientX-drag.x)/drag.scaleX,y:drag.view.y-(e.clientY-drag.y)/drag.scaleY};scheduleApply();});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])listen(svg,event,()=>{drag=null;});
 const keyboard=e=>{
  if(e.target!==svg)return;
  if(e.key==='Home'){e.preventDefault();focus();}
  else if(['+','=','-'].includes(e.key)){e.preventDefault();zoom(e.key==='-'?1.25:.8,undefined,e.repeat);}
  else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();view.x+=e.key==='ArrowLeft'?-view.width*.1:e.key==='ArrowRight'?view.width*.1:0;view.y+=e.key==='ArrowUp'?-view.height*.1:e.key==='ArrowDown'?view.height*.1:0;apply();}
 };
 listen(svg,'keydown',keyboard);
 listen(document,'sango-art-ready',event=>{
  if(event.detail==='pack'||event.detail==='officers')refreshArmyPortraits(svg);
  if(event.detail==='map-catalog'||event.detail==='catalog')prepareMapFigures(svg);
  if(event.detail==='officers'){art.decorate(root);return;}
  if(['map-catalog','catalog'].includes(event.detail)&&!gpu&&(deferResources||assetCatalog.mapGPU)&&svg.dataset.mapGPUDisabled!=='true'){attachStrategicMap(root,ui,onFailure);return;}
  if(gpu&&['map-catalog','catalog'].includes(event.detail))return;
  for(const place of places){
   if(!place.source||!place.compact)continue;
   place.compact.outerHTML=cityCompactMarkup(JSON.parse(place.source.textContent),{season});
   place.compact=place.node.querySelector('.map-city-model');place.scene?.replaceChildren();
   registerSprite(place,place.compact,'compact');
   place.sites=[];place.interactive=null;
  }
  apply(false);
 });
 apply(false);
 const sizeObserver=new ResizeObserver(()=>{
  if(!svg.isConnected){sizeObserver.disconnect();detachStrategicMap(root);return;}
  const next=svg.getBoundingClientRect();
  // The initial observer notification may follow an explicit "inspect"
  // command on the same turn. It is not a resize of the flight viewport.
  if(bounds.width===next.width&&bounds.height===next.height&&bounds.x===next.x&&bounds.y===next.y)return;
  bounds=next;camera?.resize();
  if(!national)fitTheater();else if(commandMap)fitCommandViewport();
  apply(false);
 });
 sizeObserver.observe(svg);
 function refreshStaff(s,city){
  const item=nodes.find(item=>item.node.dataset.city===city.id);
  // The label layout retains the original badge even when the GPU has
  // replaced its visible counterpart with a screen-space copy.
  const badge=item?.labels.find(el=>el.classList.contains('map-staff-status'));
  if(!badge||!national||commandMap||!svg.isConnected)return false;
  const holder=document.createElementNS(svg.namespaceURI,'g');
  holder.innerHTML=cityStaffBadge(s,city);
  const next=holder.firstElementChild;if(!next)return false;
  badge.setAttribute('class',next.getAttribute('class'));
  badge.setAttribute('aria-label',next.getAttribute('aria-label'));
  badge.replaceChildren(...next.childNodes);
  gpu?.refreshPlaces(new Set([item.node]));gpu?.update(view);
  return true;
 }
 // Only presentation state is reused. All routes and selected objects are
 // derived from the caller's current intelligence projection.
 const ready=()=>national&&svg.isConnected&&(!gpu||svg.dataset.mapGPUDisabled!=='true')&&!deferResources;
 const content=svg.querySelector('.national-map-content');
 const metroByPlace=new Map();
 for(const item of metropolises)for(const member of JSON.parse(item.node.querySelector('[data-metropolis-members]').textContent))metroByPlace.set(member.id,item);
 const homeTransforms=new Map(nodes.flatMap(item=>item.labels.map(el=>[el,el.getAttribute('transform')])));
 // The GPU keeps the original label elements offscreen. Update those sources
 // and only re-read the glyphs whose contents changed.
 function refreshDay(world){
  let geometryChanged=false;
  const locations=new Map([...world.cities,...world.junctions].map(c=>[c.id,c]));
  const sceneIndex=citySceneIndex(world),changed=new Set();
  const holder=document.createElementNS(svg.namespaceURI,'g');
  for(const item of nodes){
   const place=placeByNode.get(item.node);
   if(!place?.source)continue;
   const c=locations.get(place.id),model=citySceneState(world,c,sceneIndex);
   const json=JSON.stringify(model).replaceAll('<','\\u003c');
   if(place.source.textContent!==json){
    const previous=JSON.parse(place.source.textContent),options={season,gpu:true};
    place.source.textContent=json;
    const compact=cityCompactMarkup(model,options);
    if(compact!==cityCompactMarkup(previous,options)){
     geometryChanged=true;holder.innerHTML=compact;
     const next=holder.firstElementChild;
     place.compact.replaceWith(next);place.compact=next;registerSprite(place,next,'compact');
    }
    if(place.scene?.childElementCount){
     geometryChanged=true;place.scene.innerHTML=citySceneMarkup(model,options);
     art.decorate(place.scene);place.sites=[...place.scene.querySelectorAll('[data-city-building]')];
     place.interactive=null;registerSprite(place,place.scene.querySelector('.city-scene'),'interior');
    }
   }
   if(!item.city)continue;
   const details=cityMapDetails(world,c);
   attr(item.node,'aria-label',details.aria);
   const title=item.node.querySelector(':scope>title');
   if(title.textContent!==details.title)title.textContent=details.title;
   for(const el of item.labels){
    const text=el.matches('.map-city-gold')?details.gold+'金':el.matches('.map-city-grain')?details.grain:null;
    if(text!==null){
     if(el.textContent!==text)el.textContent=text;
     continue;
    }
    const markup=el.matches('.map-staff-status')?details.staff:el.matches('.map-city-soldiers')?details.soldiers:null;
    if(!markup)continue;
    holder.innerHTML=markup;
    const next=holder.firstElementChild;
    if(el.textContent===next.textContent&&el.getAttribute('class')===next.getAttribute('class'))continue;
    attr(el,'aria-label',next.getAttribute('aria-label'));
    if(el.getAttribute('class')!==next.getAttribute('class')){
     attr(el,'class',next.getAttribute('class'));changed.add(item.node);
    }
    const values=next.querySelectorAll('title,text');
    el.querySelectorAll('title,text').forEach((child,i)=>{child.textContent=values[i].textContent;});
   }
  }
  // The GPU detaches the glyph's children. Patch the saved source and
  // reproject only the circles whose count changed in this player's view.
  const projects=new Map();
  for(const c of world.cities)if(c.project){
   const metro=metroByPlace.get(projectSiteId(c));
   if(metro)projects.set(metro,(projects.get(metro)||0)+1);
  }
  for(const metro of metropolises){
   const count=projects.get(metro)||0;
   if(Number(metro.badge.dataset.metropolisProjects)===count)continue;
   metro.badge.dataset.metropolisProjects=count;
   metro.badge.innerHTML=metropolitanProjectBadge(metro.width,count);
   changed.add(metro.node);
  }
  gpu.refreshPlaces(changed);
  gpu.refreshText();
  content.querySelector('.region-watchtowers').outerHTML=regionalWatchtowersMarkup(world);
  patchMarkup(content.querySelector('[data-map-forces]'),armyMapMarkers(world,ui));
  patchMarkup(content.querySelector('[data-map-encounters]'),battleMapMarkers(world));
  markers=readMarkers();encounters=readEncounters();prepareMapFigures(svg);
  const mask=content.querySelector('#world-fog-mask');
  if(mask&&patchMarkup(mask,fogMaskContent(world)))gpu.refreshFog();
  const caption=workspace.querySelector('.strategy-map-panel>.strategy-map-caption:last-child b');
  if(caption)caption.textContent=world.armies.filter(a=>a.route.length&&!armyBattle(world,a.id)).length+' 支军团行军中';
  return !geometryChanged&&!changed.size;
 }
 function present(world,nextUI,{targets=null,army,onMapFailure,advanceDay=false}={}){
  const switching=!!targets!==commandMap;
  ui=nextUI;onFailure=onMapFailure;workspace=svg.closest('.strategy-map-first');
  commandMap=!!targets;closeBuilding();
  const reuseLayout=advanceDay&&refreshDay(world)&&!ui.paused&&!switching&&layoutForces;
  if(!commandMap)army=world.armies.find(a=>a.id===ui.army)||world.armies.find(a=>a.faction===playerFaction(world));
  if(army&&army.faction!==playerFaction(world))army=world.armies.find(a=>a.id===army.id);
  const cameraState=operationMapView(world,ui,army),{focus}=cameraState;
  // Smaller theater maps use the SVG viewBox directly and have no national controls or route layer.
  if(!national){
   view=cameraState.view;
   bounds=svg.getBoundingClientRect();
   fitTheater();apply(false);
   return;
  }
  const changed=new Set(),allowed=new Set(targets?.ids);
  const select=(node,selected)=>{
   if(node.classList.contains('selected')!==selected){node.classList.toggle('selected',selected);changed.add(node);}
  };
  if(switching){
   setMapCommandMode(svg,places,commandMap);
   if(!commandMap)for(const [el,original] of homeTransforms){
    if(original===null)el.removeAttribute('transform');else attr(el,'transform',original);
   }
   for(const place of places)place.interactive=null;
  }
  for(const item of nodes){
   const {node}=item,place=placeByNode.get(node);
   if(!place)continue;
   const selected=place.id===ui.city,wasTarget=place.targetSelected;
   place.targetSelected=place.id===targets?.selected;
   item.selected=selected||place.targetSelected;select(node,selected);
   if(wasTarget!==place.targetSelected)changed.add(node);
   if(commandMap){
    attr(node,'data-map-target',place.targetSelected?'selected':allowed.has(place.id)?'eligible':'unavailable');
    attr(node,'aria-disabled',!place.targetSelected&&!allowed.has(place.id));
   }
   if(commandMap||!item.city)attr(node,'aria-pressed',commandMap?place.targetSelected:selected);
   if(wasTarget&&!place.targetSelected&&node.parentNode)cullSlots.get(node).after(node);
  }
  const center=metroByPlace.get(ui.city);
  for(const item of metropolises)select(item.node,item===center);
  for(const node of regions)select(node,node.dataset.mapRegion?node.dataset.mapRegion===ui.city:node.dataset.metropolisRegion===center?.node.dataset.metropolisFocus);
  for(const {node} of markers){
   const id=node.dataset.campaignArmy||node.dataset.commandArmy;
   if(id){select(node,id===ui.army);attr(node,'aria-pressed',id===ui.army);}
  }
  nodes.sort(byPriority);metropolises.sort(byPriority);markers.sort(byPriority);
  gpu?.refreshPlaces(changed);
  attr(svg,'data-focus-x',focus.x);attr(svg,'data-focus-y',focus.y);
  const heading=root.querySelector('.national-map-tools b'),title=svg.querySelector('[data-map-camera-scene]>title');
  if(heading)heading.textContent='周边舆图 · '+focus.name;
  if(title)title.textContent=nationalScenario(world.campaign.scenarioId).name+' · '+focus.name+'周边';
  root.querySelector('#national-city-search').value='';
  for(const [selector,key] of [['.map-search','mapSearchOpen'],['.national-legend','mapLegendOpen']]){
   const details=root.querySelector(selector);if(details&&details.open!==!!ui[key])details.open=!!ui[key];
  }
  svg.classList.toggle('hide-territory',!!ui.mapTerritoryHidden);
  root.querySelector('[data-map-view="territory"]')?.setAttribute('aria-pressed',String(!ui.mapTerritoryHidden));
  for(const node of content.querySelectorAll('.strategy-order-path,.army-supply-route'))node.remove();
  const march=renderMarchRoute(world,army),supply=armySupplyRouteMarkup(world,ui);
  if(march)content.querySelector('.prefecture-regions').insertAdjacentHTML('afterend',march);
  if(supply)content.insertAdjacentHTML('beforeend',supply);
  if(reuseLayout&&!changed.size&&['x','y','width','height'].every(k=>view[k]===cameraState.view[k])){
   layoutForces();return;
  }
  view=cameraState.view;
  bounds=svg.getBoundingClientRect();camera.resize();
  if(commandMap)fitCommandViewport();
  apply(false);
 }
 mapControllers.set(root,{season,ready,present,refreshStaff,destroy(){stopFlight();bindings.abort();sizeObserver.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(restoreFrame);clearTimeout(previewTimer);animation?.remove();sprites?.destroy();terrainPreview?.destroy?.();for(const [node,slot]of cullSlots){slot.after(node);slot.remove();}camera?.destroy();restoreEffects?.();closeBuilding();}});
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)svg.querySelectorAll('animateTransform').forEach(n=>n.remove());
}
