import {WebGLRenderer,Container,Sprite,Texture,Rectangle,Graphics,RenderTexture,Matrix} from './vendor/pixi/pixi.mjs';
import {Strategic3D,loadMapModels} from './map-3d-renderer.mjs';
import {assetCatalog,ATLAS_SEASONS} from './asset-catalog.mjs';
import {validateMapGPUManifest,mapBudgetedTileLevel,mapVisibleTiles,MAP_GPU_PROFILE} from './map-gpu-assets.mjs';
import {MapGPUResources} from './map-gpu-resources.mjs';
import {mapCityDrawCommands,townBearing,alignTownOverlay} from './map-gpu-city.mjs';
import {townBasis} from './town-geometry.mjs';
import {townLayout} from './town-layout.mjs';
import {hasSetting} from './town-setting.mjs';
import {mapDetailBlend,mapLandscapeBlend} from './map-detail-level.mjs';
import {prepareMapScreenLabels} from './map-screen-labels.mjs';
import {mapGPUGeometry} from './map-gpu-geometry.mjs';
const pools=new WeakMap(),manifests=new Map(),disabledRoots=new WeakSet();
const loadManifest=url=>{if(!manifests.has(url))manifests.set(url,fetch(url).then(r=>{if(!r.ok)throw Error('Map manifest HTTP '+r.status);return r.json();}).then(validateMapGPUManifest).catch(e=>{manifests.delete(url);throw e;}));return manifests.get(url);};
const number=(node,key,fallback=1)=>node?.style[key]===''?fallback:Number(node?.style[key]??fallback);
function releaseChildren(node){for(const child of node.removeChildren())child.destroy({children:true});}
async function context(root,url,layout){
 let pool=pools.get(root);clearTimeout(pool?.timer);
 const paintKey=JSON.stringify(assetCatalog.atlasPaint);
 if(pool?.url===url&&pool.modelsURL===assetCatalog.mapModels&&pool.paintKey===paintKey&&!pool.faulted){await pool.promise;return pool;}
 pool?.scene?.destroy();pool?.resources?.destroy();pool?.renderer?.destroy();
 pool={url,modelsURL:assetCatalog.mapModels,paintKey};pools.set(root,pool);
 pool.promise=(async()=>{
  const [manifest,library]=await Promise.all([loadManifest(url),loadMapModels(pool.modelsURL)]);pool.manifest=manifest;const renderer=pool.renderer=new WebGLRenderer();
  // Give fine eaves and parapets more than one sample on a 1x display.
  // Keep the existing native scale on large canvases and high-DPI screens.
  const native=devicePixelRatio||1;
  const resolution=library&&native===1&&innerWidth*innerHeight<=2100000?1.125:Math.min(native,2);
  pool.resolution=resolution;
  await renderer.init({width:1,height:1,backgroundAlpha:0,antialias:false,resolution,powerPreference:'high-performance',hello:false});
  const extension=renderer.gl.getExtension('WEBGL_debug_renderer_info');pool.driver=extension?renderer.gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):renderer.gl.getParameter(renderer.gl.RENDERER);
  if(renderer.gl.createVertexArray&&renderer.gl.getContextAttributes()?.depth&&manifest.terrain['summer/wide']){
   try{pool.scene=await Strategic3D.create(renderer,library,layout);}catch(e){console.warn('3D map unavailable',e);}
  }
  renderer.canvas.className='map-gpu-canvas';renderer.canvas.setAttribute('aria-hidden','true');
  if(pool.scene&&assetCatalog.atlasPaint&&renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE)>=3072){
   pool.paint=assetCatalog.atlasPaint;
   const plates=Object.fromEntries(Object.values(pool.paint).map(p=>[p.url,p]));
   // Keep the immutable, shared tile manifest intact across theme changes.
   pool.manifest={...manifest,files:{...manifest.files,...plates}};
  }
  pool.resources=new MapGPUResources(renderer,pool.manifest,()=>pool.wake?.(),pool.scene?.country?.bytes);
 })();try{await pool.promise;}catch(e){if(pools.get(root)===pool)pools.delete(root);pool.renderer?.destroy();throw e;}return pool;
}
// GPU bulk artwork + a sparse SVG interaction/label layer. One world camera is shared.
export function prepareMapGPU(root,svg,{season='summer',onFailure,withPlaces=read=>read()}={}){
 if(!assetCatalog.mapGPU)return null;
 if(disabledRoots.has(root)){svg.dataset.mapGPUDisabled='true';return null;}
 if(!ATLAS_SEASONS.includes(season))season='summer';
 const roads=[...svg.querySelectorAll('[data-road-from]')];
 const geometry=mapGPUGeometry(roads.map(p=>[p.dataset.roadFrom,p.dataset.roadTo,p.getAttribute('d')]));
 const neighbors=new Map(),places=new Map(),bearings=new Map();
 for(const el of svg.querySelectorAll('.node-city[data-x],.node-metropolitan-site[data-x]')){
  const d=el.dataset,id=d.city||d.commandCity||d.junction;
  const kind=el.classList.contains('node-junction')?'junction':el.classList.contains('node-gate')?'gate':el.classList.contains('node-port')?'port':'city';
  if(id)places.set(id,{id,x:+d.x,y:+d.y,kind,citySize:d.citySize});
 }
 for(const path of roads){
  if(path.classList.contains('road-water')||path.classList.contains('strategy-side-road'))continue;
  const {roadFrom:a,roadTo:b}=path.dataset;
  if(!places.has(a)||!places.has(b))continue;
  for(const [id,other] of [[a,b],[b,a]]){
   if(!neighbors.has(id))neighbors.set(id,new Set());
   neighbors.get(id).add(places.get(other));
  }
 }
 let pool,disposed=false,active=false,frame=0,currentView={...svg.viewBox.baseVal},bounds=svg.getBoundingClientRect(),dirty=true,moving=false;
 // SVGRect properties are not enumerable in every browser.
 currentView={x:svg.viewBox.baseVal.x,y:svg.viewBox.baseVal.y,width:svg.viewBox.baseVal.width,height:svg.viewBox.baseVal.height};
 const states=new Map(),restores=[],stage=new Container(),world=new Container(),terrainLayer=new Container(),territoryLayer=new Container(),footprintLayer=new Container(),roadLayer=new Container(),groundLayer=new Container(),cityLayer=new Container(),fogLayer=new Container();
 const surfaceLayer=new Container();
 stage.addChild(world);world.enableRenderGroup();world.addChild(terrainLayer,surfaceLayer,territoryLayer,footprintLayer,groundLayer,roadLayer,cityLayer,fogLayer);
 const sceneTextures=new Set(),tileDisplays=new Map();let layerNames=[season+'/base',season+'/landscape',season+'/relief',season+'/foreground','roads'];
 let terrainOriginal,territoryOriginal,fogOriginal,territoryMask,fogTexture,territoryTexture,footprintTexture,territoryGraphic,screenLabels,labelCompact,failed=false;
 const labelBindings=new AbortController();
 const maskBytes=t=>t?t.width*t.height*4*(t.source.autoGenerateMipmaps?4/3:1):0;
 const stats=()=>{if(pool){svg.dataset.mapGPUStats=JSON.stringify({...pool.resources.stats,...pool.scene?.stats,backend:'webgl',revision:pool.manifest.revision,driver:pool.driver,effectBytes:maskBytes(fogTexture)+maskBytes(territoryTexture)+maskBytes(footprintTexture),cities:states.size,tiles:[...tileDisplays.values()].filter(c=>c.visible).reduce((n,x)=>n+x.children.length,0)});svg.dataset.mapSpritePending=String(pool.resources.busy?1:0);}};
 const activeLayers=(painting)=>{
  if(!pool.manifest.terrain[season+'/wide'])return layerNames;
  // The ink painting supplies the contours at every distance. Only the
  // local relief texture is streamed in under it as the camera approaches.
  if(painting)return [season+(mapLandscapeBlend(currentView).detail>0?'/close':'/wide'),'roads'];
  const blend=mapDetailBlend(currentView).interior;
  return blend<=0?[season+'/wide','roads']:blend>=1&&pool.resources.get(pool.manifest.terrain[season+'/close'][0][0])?[season+'/close','roads']:layerNames;
 };
 const wake=()=>{if(!disposed&&!frame)frame=requestAnimationFrame(tick);};
 const textureFrame=(source,rect)=>{const t=new Texture({source:source.source,frame:new Rectangle(...rect)});sceneTextures.add(t);return t;};
 const atlas=(id,lod='low',priority=-25)=>{
  const f=pool.manifest.frames[lod][id];if(!f)throw Error('Missing map art ID: '+id);
  pool.resources.request(f.url,priority);const page=pool.resources.get(f.url);if(!page)return null;
  pool.resources.pin(f.url);return {page,frame:f};
 };
 const spriteFrame=(sprite,entry)=>{
  const key=entry.page.uid+':'+entry.frame.x+':'+entry.frame.y+':'+entry.frame.width;
  if(sprite._mapFrame===key)return;sprite.texture!==Texture.EMPTY&&sceneTextures.delete(sprite.texture)&&sprite.texture.destroy();
  sprite.texture=textureFrame(entry.page,[entry.frame.x,entry.frame.y,entry.frame.width,entry.frame.height]);sprite._mapFrame=key;
  return true;
 };
 function buildCities(){
  for(const state of states.values()){
   if(state.container)continue;const c=state.container=new Container();c.position.set(state.x,state.y);c.scale.set(state.model.layout.mapScale);cityLayer.addChild(c);
   const ground=state.ground=new Container();ground.position.copyFrom(c.position);ground.scale.copyFrom(c.scale);groundLayer.addChild(ground);
   const {id,model:{layout}}=state;
   if(pool.scene?.library&&neighbors.has(id)){
    if(!bearings.has(id))bearings.set(id,townBearing(places.get(id),layout,neighbors.get(id)));
    layout.angle=bearings.get(id);
    state.meshKey+=':'+layout.angle;
   }
   if(pool.scene?.country){
    state.sprites=[];
    // The national layout still owns the hit box and typography. Fit the
    // real town inside its reserved bounds instead of drawing a second icon.
    const art=state.glyph?.querySelector('.overview-architecture');
    if(art){
     const old=art.style.opacity;art.style.opacity='0';restores.push(()=>{art.style.opacity=old;});
    }
    continue;
   }
   state.sprites=state.commands.map(command=>{const sprite=new Sprite(Texture.EMPTY);sprite.position.set(command.flip<0?-command.x:command.x,command.y);sprite.alpha=command.alpha;
    if(command.id.startsWith('building/')){
     const shade=sprite._cast=new Sprite(Texture.EMPTY);shade.tint=0x201b11;shade.alpha=.24;
     shade.position.set(sprite.x+command.width*.016,sprite.y+command.height*.024);c.addChild(shade);
    }
    (command.id.startsWith('ground/')?ground:c).addChild(sprite);return sprite;});
  }
 }
 // The low pages stay pinned for this season. Resolve repeated roof and
 // wall frames once instead of looking up each sprite on every wheel tick.
 let baseURLs;
 const lowFrames=new Map();
 function planCities(){
  buildCities();const r=pool.resources,scale=Math.min(bounds.width/currentView.width,bounds.height/currentView.height)*pool.renderer.resolution;
  const solid=!!pool.scene?.country;
  baseURLs??=solid?new Set():new Set(Object.entries(pool.manifest.frames.low).filter(([id])=>!id.startsWith('ground/')||id.startsWith('ground/'+season+'/')).map(([,f])=>f.url));
  for(const url of baseURLs){r.request(url,-25);r.pin(url);}
  let lowReady=[...baseURLs].every(url=>r.get(url));
  const plate=pool.paint?.[season];
  const harbourDetail=plate&&r.get(plate.url)?mapLandscapeBlend(currentView).detail:0;
  // A fast wheel gesture can bring dozens of distant towns into range
  // together. Keep their sprites until a mesh is ready or the camera rests.
  let newDistantMeshes=0;
  const distant=solid?Number(svg.dataset.distantBlend)||0:0;
  for(const state of states.values()){
   const node=state.node,parent=state.interior?node.parentElement:node;
   // A fixed world margin requests offscreen high-resolution atlases on
   // tight zooms. Cull against the actual footprint, including its apron.
   const size=state.model.layout.mapScale,dx=Math.abs(state.x-(currentView.x+currentView.width/2))-currentView.width/2,dy=Math.abs(state.y-(currentView.y+currentView.height/2))-currentView.height/2;
   // A solid town beyond the mesh footprint cannot contribute even
   // when an overview glyph is enabled. Preserve overlay alignment for
   // any visible apron and re-evaluate normally as it enters the view.
   if(solid&&(dx>=size*530||dy>=size*375||!node.isConnected)){
    state.ground.visible=state.container.visible=false;state.lod=-1;
    continue;
   }
   state.container.alpha=number(parent,'opacity');
   const symbol=distant&&state.glyph?.style.display==='inline'?distant:0;
   state.siteScale=size;
   if(symbol){
    const target=state.symbolWidth*1.05*pool.renderer.resolution/(scale*458);
    state.siteScale=size+(target-size)*symbol;
    state.container.alpha=Math.min(1,state.container.alpha+symbol);
   }
   const visible=node.isConnected&&(symbol||parent?.style.display!=='none')&&state.container.alpha>0&&dx<size*530&&dy<size*375;
   state.ground.visible=visible&&!solid;state.container.visible=visible&&dx<size*315&&dy<size*225;
   const footprint=scale*state.model.layout.mapScale*520/pool.renderer.resolution;
   state.pixels=footprint;
   state.lod=pool.scene?.library&&state.container.visible&&(solid||footprint>=44)?(footprint>=480?2:footprint>=180?1:0):-1;
   // Until the camera comes to rest, reuse a small mesh for newly
   // arriving distant sites. Already-visible districts keep their geometry.
   if(solid&&moving){
    // A large wheel step can skip a whole detail level. Keep the best
    // cached mesh, and defer uncached roof trim to the settled camera.
    while(state.lod>0&&!pool.scene.hasMesh(state,season,state.lod))state.lod--;
   }
   state.silhouette=solid&&moving&&state.lod===0&&footprint<136&&!pool.scene.hasMesh(state,season,0);
   if(!solid&&moving&&state.lod===0&&!pool.scene.hasMesh(state,season,0)&&newDistantMeshes++>0)state.lod=-1;
   if(state.lod>=0)state.container.visible=false;
   const layout=state.model.layout;
   if(visible&&layout.angle&&!!state.aligned!==(state.lod>=0)){
    if(!state.stripped)state.original??=node.cloneNode(true);
    state.aligned=state.lod>=0;
    state.restoreOverlay?.();
    state.restoreOverlay=state.aligned?alignTownOverlay(node,layout):null;
    if(layout.kind==='gate'){
     const {a,b,c,d}=townBasis(state.aligned?layout.angle:0);
     state.ground.setFromMatrix(new Matrix(a*size,b*size,c*size,d*size,state.x,state.y));
    }
   }
   if(solid)continue;
   const apron=hasSetting(layout.kind)?.7+.3*Math.min(1,footprint/220):.24+.76*Math.min(1,Math.max(0,(footprint-45)/270));
   // Let the local inlet show through the apron as it resolves. Retain the
   // original contact shadows when only the wharf sprite supplies the water.
   const coverage=layout.kind==='port'?.78-.44*harbourDetail:hasSetting(layout.kind)?.78:.67;
   state.ground.alpha=state.container.alpha*apron*(pool.scene?coverage:1);
   if(!visible)continue;
   for(let i=0;i<state.commands.length;i++){
    const command=state.commands[i],sprite=state.sprites[i];
    if(!state.container.visible&&!command.id.startsWith('ground/'))continue;
    let low=lowFrames.get(command.id);
    if(!low){
     low=atlas(command.id);
     if(low)lowFrames.set(command.id,low);
    }
    if(!low){lowReady=false;continue;}
    const wantsHigh=scale*state.model.layout.mapScale*Math.max(command.width,command.height)>160;
    // Keep an already loaded fine page, but do not evict one for a town
    // which is only passing through the viewport on a wheel gesture.
    const high=wantsHigh&&(!moving||r.get(pool.manifest.frames.high[command.id].url))?atlas(command.id,'high',12):null;
    if(!spriteFrame(sprite,high||low))continue;
    sprite.width=command.width;sprite.height=command.height;sprite.scale.x=Math.abs(sprite.scale.x)*command.flip;
    if(sprite._cast){sprite._cast.texture=sprite.texture;sprite._cast.scale.copyFrom(sprite.scale);}
   }
  }
  return lowReady;
 }
 function terrainPlan(){
  const r=pool.resources,scale=Math.min(bounds.width/currentView.width,bounds.height/currentView.height)*pool.renderer.resolution;
  const wide=season+'/wide',plate=pool.paint?.[season];
  const usePlate=plate&&!r.failed(plate.url);
  const keys=activeLayers(usePlate);
  const budget=MAP_GPU_PROFILE.terrainBudget-(usePlate?plate.width*plate.height*4:0);
  const level=mapBudgetedTileLevel(currentView,scale,keys.length-(usePlate&&keys.includes(wide)?1:0),pool.manifest.profile.maxLevel,budget);
  return {keys,r,scale,level,tiles:mapVisibleTiles(currentView,level,12/Math.max(.01,scale)),plate,wide};
 }
 function planTerrain(){
  if(pool.scene?.country){
   const plate=pool.paint?.[season],r=pool.resources;
   // Draw the bare topography while the single optional painting decodes.
   // Never block an offline map on an illustration.
   if(plate){r.request(plate.url,0);r.pin(plate.url);}
   return true;
  }
  const {keys,r,level,tiles,plate,wide}=terrainPlan();
  // Both near/far parents stay resident, including when the browser goes offline
  // before the player first opens a city interior.
  for(const key of layerNames){r.request(pool.manifest.terrain[key][0][0],-30);r.pin(pool.manifest.terrain[key][0][0]);}
  // Optional art uses the same worker, SHA check and accounting as every
  // tile. Retain the ordinary parent until a valid plate is resident.
  if(plate){r.request(plate.url,0);r.pin(plate.url);}
  for(const key of keys){
   if(key===wide&&plate&&!r.failed(plate.url))continue;
   const levels=pool.manifest.terrain[key];r.request(levels[0][0],-30);r.pin(levels[0][0]);
   if(level>0)for(const tile of tiles){const url=levels[level][tile.index];r.request(url,15+level);if(r.get(url))r.pin(url);}
  }
  return layerNames.every(key=>r.get(pool.manifest.terrain[key][0][0]));
 }
 // At close range a texel of national relief can be many screen pixels.
 // Interleave fine world-anchored texture under the settlement margins.
 // The seamless frame shares a pinned utility page, including offline.
 function drawSurface(scale){
  surfaceLayer.visible=scale>12&&!!pool.manifest.frames.low['terrain/grain'];
  if(!surfaceLayer.visible)return;
  const grain=atlas('terrain/grain');
  if(!grain)return;
  const span=18,{x,y,width,height}=currentView;
  surfaceLayer.alpha=.36*Math.min(1,(scale-12)/32);
  let i=0;
  for(let row=Math.floor(y/span);row*span<y+height;row++)for(let col=Math.floor(x/span);col*span<x+width;col++){
   const sprite=surfaceLayer.children[i++]||surfaceLayer.addChild(new Sprite(Texture.EMPTY));
   spriteFrame(sprite,grain);sprite.visible=true;sprite.width=sprite.height=span;sprite.position.set(col*span,row*span);
  }
  for(;i<surfaceLayer.children.length;i++)surfaceLayer.children[i].visible=false;
 }
 let illustration;
 function drawTerrain(){
  if(pool.scene?.country){
   const plate=pool.paint?.[season],picture=plate&&pool.resources.get(plate.url);
   illustration=picture?{source:picture.source,registered:plate.url.includes('/d4531c68fb438071/')}:null;
   svg.dataset.mapLandscape=picture?'ink':'mesh';svg.dataset.mapSeason=season;
   svg.dataset.mapPainting=picture?season:'';return;
  }
  const {keys,r,scale,level,tiles,plate,wide}=terrainPlan(),blend=mapDetailBlend(currentView);
  const picture=plate&&r.get(plate.url),wash=mapLandscapeBlend(currentView);
  svg.dataset.mapPainting=picture?season:'';
  drawSurface(scale/pool.renderer.resolution);
  for(const [key,c]of tileDisplays)c.visible=keys.includes(key);
  for(const key of keys){
   let c=tileDisplays.get(key);
   if(!c){
    c=new Container();tileDisplays.set(key,c);
    // A save can open inside a city before the wide layer has ever loaded.
    if(key===wide)terrainLayer.addChildAt(c,0);
    else (key==='roads'?roadLayer:terrainLayer).addChild(c);
   }
   const close=key.endsWith('/close');
   c.visible=true;
   c.alpha=1;
   if(key==='roads')c.alpha=wash.roads;
   else if(close&&!picture&&keys.includes(wide))c.alpha=blend.interior;
   else if(key.endsWith('/relief'))c.alpha=1-blend.interior*.22;
   else if(key.endsWith('/landscape'))c.alpha=1-blend.interior*.12;
   c.paintSource=picture&&key!=='roads'?picture.source:null;
   c.detail=c.paintSource&&close?wash.detail:0;
   c.registerPlate=!!c.paintSource&&plate.url.includes('/d4531c68fb438071/');
   const descriptors=tiles.map(tile=>{
    if(c.paintSource&&key===wide){
     const size=plate.width/(2**level);
     return {url:plate.url,t:picture,tile,rect:[tile.x*size,tile.y*size,size,size]};
    }
    let l=level,x=tile.x,y=tile.y,url=pool.manifest.terrain[key][l][y*2**l+x],t=r.get(url);
    while(!t&&l>0){l--;x>>=1;y>>=1;url=pool.manifest.terrain[key][l][y*2**l+x];t=r.get(url);}
    if(!t)return null;r.pin(url);const factor=2**(level-l),size=512/factor,g=pool.manifest.profile.gutter;
    return {url,t,tile,rect:[g+(tile.x-x*factor)*size,g+(tile.y-y*factor)*size,size,size]};
   }).filter(Boolean);
   const signature=descriptors.map(d=>[d.url,d.t.uid,d.tile.x,d.tile.y,...d.rect].join(':')).join('|');
   if(c._mapSignature===signature)continue;
   for(const s of c.children){sceneTextures.delete(s.texture);s.texture.destroy();}releaseChildren(c);
   for(const d of descriptors){const s=new Sprite(textureFrame(d.t,d.rect));s.position.set(d.tile.x*d.tile.span,d.tile.y*d.tile.span);s.width=s.height=d.tile.span;c.addChild(s);}
   c._mapSignature=signature;
  }
 }
 const footprints=svg.querySelector('.metropolis-footprints'),footprintGroups=[...footprints?.children||[]];
 let footprintsDirty=true,fogDirty=true;
 // A 1536-square mask with its smaller levels uses at most 12 MiB. Keep
 // the original flat texture on the Pixi-only fallback.
 function renderMask(container,target){
  const size=pool.scene?1536:2048,k=size/1024;
  target??=RenderTexture.create({width:size,height:size,resolution:1,autoGenerateMipmaps:!!pool.scene});
  target.source.autoGarbageCollect=false;
  pool.renderer.render({container,target,clear:true,transform:new Matrix(k,0,0,k,0,0)});
  target.source.updateMipmaps();
  return target;
 }
 function buildEffects(){
  const land=atlas('territory/land'),edge=atlas('fog/edge');if(!land||!edge)return false;
  if(!territoryGraphic){
   const node=svg.querySelector('.map-territories'),territoryScene=new Container();territoryGraphic=new Graphics();
   for(const p of node?.querySelectorAll('polygon')||[]){const points=p.getAttribute('points').trim().split(/[ ,]+/).map(Number);territoryGraphic.poly(points).fill(p.getAttribute('fill'));}
   territoryScene.addChild(territoryGraphic);territoryMask=new Sprite();spriteFrame(territoryMask,land);territoryMask.width=territoryMask.height=1024;territoryScene.addChild(territoryMask);territoryGraphic.mask=territoryMask;
   // Resolve the mask once in bounded world space. A live world-sized SpriteMask
   // would allocate a camera-scaled framebuffer (32K pixels when zoomed in).
   territoryTexture=renderMask(territoryScene);
   sceneTextures.delete(territoryMask.texture);territoryMask.texture.destroy();territoryScene.destroy({children:true});
   if(!pool.scene){const plate=new Sprite(territoryTexture);plate.width=plate.height=1024;territoryLayer.addChild(plate);}
  }
  if(fogDirty){
   fogDirty=false;
   const fog=svg.querySelector('.war-fog');if(fog){
    const maskId=fog.querySelector('[mask]')?.getAttribute('mask')?.match(/#([^)]*)/)?.[1],source=maskId&&svg.querySelector('[id="'+maskId+'"]'),fogScene=new Container(),bg=new Graphics().rect(0,0,1024,1024).fill('#162c34');fogScene.addChild(bg);
    for(const circle of source?.querySelectorAll('circle')||[]){const s=new Sprite();spriteFrame(s,edge);const radius=+circle.getAttribute('r');s.position.set(+circle.getAttribute('cx')-radius,+circle.getAttribute('cy')-radius);s.width=s.height=radius*2;s.blendMode='erase';fogScene.addChild(s);}
    for(const polygon of source?.querySelectorAll('polygon')||[]){const g=new Graphics().poly(polygon.getAttribute('points').trim().split(/[ ,]+/).map(Number)).fill('#ffffff');g.blendMode='erase';fogScene.addChild(g);}
    fogTexture=renderMask(fogScene,fogTexture);
    if(!pool.scene&&!fogLayer.children.length){
     const sprite=new Sprite(fogTexture);sprite.width=sprite.height=1024;sprite.alpha=.24;fogLayer.addChild(sprite);
    }
    for(const s of fogScene.children)if(s instanceof Sprite&&s.texture!==Texture.EMPTY){sceneTextures.delete(s.texture);s.texture.destroy();}fogScene.destroy({children:true});
   }
  }
  if(footprints&&footprintsDirty){
   // A new selection changes the highlighted region, not the terrain or fog.
   if(active)footprints.append(...footprintGroups);
   const scene=new Container(),content=new Container();
   for(const group of footprintGroups){
    const graphics=new Graphics(),alpha=group.classList.contains('selected')?1:.12;
    for(const path of group.querySelectorAll('path')){
     const style=getComputedStyle(path);
     graphics.svg(`<svg><path d="${path.getAttribute('d')}" fill="${style.fill}" fill-opacity="${Number(style.fillOpacity)*alpha}" stroke="${style.stroke}" stroke-opacity="${Number(style.strokeOpacity)*alpha}" stroke-width=".4"/></svg>`);
    }
    content.addChild(graphics);
   }
   if(active)footprints.replaceChildren();
   const mask=new Sprite();spriteFrame(mask,land);mask.width=mask.height=1024;scene.addChild(content,mask);content.mask=mask;
   if(!footprintTexture){
    footprintTexture=RenderTexture.create({width:1024,height:1024,resolution:1});footprintTexture.source.autoGarbageCollect=false;
    const sprite=new Sprite(footprintTexture);sprite.width=sprite.height=1024;footprintLayer.addChild(sprite);
   }
   pool.renderer.render({container:scene,target:footprintTexture,clear:true});sceneTextures.delete(mask.texture);mask.texture.destroy();scene.destroy({children:true});footprintsDirty=false;
  }
  territoryLayer.visible=!svg.classList.contains('hide-territory');territoryLayer.alpha=mapLandscapeBlend(currentView).territory;
  footprintLayer.alpha=mapDetailBlend(currentView).metropolis;
  return true;
 }
 function strip(state){
  if(state.stripped)return;state.original??=state.node.cloneNode(true);state.stripped=true;
  for(const n of state.node.querySelectorAll('.town-ground,.town-foundation,.prefecture-village,.town-building-sprite,.city-scaffold image,.city-compact-scaffold image'))n.remove();state.onChange?.();
 }
 function activate(){
  active=true;svg.dataset.mapGPUReady='true';svg.dataset.mapRenderer='webgl';svg.classList.remove('map-resource-pending');svg.classList.add('map-gpu-active');
  const terrain=svg.querySelector('.ancient-atlas-terrain');if(terrain){terrainOriginal=terrain.cloneNode(true);for(const n of [...terrain.children])if(!n.classList.contains('atlas-province-labels'))n.remove();terrain.dataset.previewReady='true';terrain.dataset.tilePending='0';}
  const territory=svg.querySelector('.map-territories');if(territory){territoryOriginal=territory.style.display;territory.style.display='none';}
  const fog=svg.querySelector('.war-fog');if(fog){fogOriginal=fog.style.display;fog.style.display='none';}
  if(footprints){const children=[...footprints.childNodes];footprints.replaceChildren();restores.push(()=>footprints.replaceChildren(...children));}
  for(const road of svg.querySelectorAll('.map-road')){
   const original=road.cloneNode(true);restores.push(()=>road.replaceChildren(...original.childNodes));for(const child of [...road.children])if(!child.hasAttribute('data-road-from'))child.remove();road.classList.add('map-gpu-road-hit');restores.push(()=>road.classList.remove('map-gpu-road-hit'));
  }
  for(const state of states.values())strip(state);
  screenLabels=withPlaces(()=>prepareMapScreenLabels(svg));labelCompact=bounds.width<=700;screenLabels.refresh();screenLabels.apply(currentView,bounds);
  const hover=event=>screenLabels?.hover(event.type==='pointerleave'?null:event.target.closest?.('[data-city],[data-junction]'));
  for(const event of ['pointermove','pointerleave','focusin'])svg.addEventListener(event,hover,{signal:labelBindings.signal});
  pool.renderer.canvas.style.visibility='visible';
 }
 function fail(error){if(disposed||failed)return;failed=true;disabledRoots.add(root);svg.dataset.mapGPUError=error.message;api.destroy();onFailure?.(error);}
 function paint(){
  const {renderer,scene}=pool;
  if(!scene){renderer.render({container:stage});return;}
  terrainLayer.visible=false;
  scene.terrain(terrainLayer.children,world,bounds,currentView,season,mapLandscapeBlend(currentView).roads,illustration,moving);
  if(territoryLayer.visible)scene.overlay(territoryTexture.source,territoryLayer.alpha,false);
  renderer.render({container:stage,clear:false});
  if(scene.library)scene.cities(states.values(),season);
  if(fogTexture)scene.overlay(fogTexture.source,.24,true);
 }
 function tick(upload=true){
  frame=0;if(disposed||!pool||failed)return;
  try{
   const r=pool.resources;
   // While travelling, apply() renders the latest camera immediately. A
   // decoder notification between two wheel events only needs to upload.
   // The next camera frame (or the final settled view) binds the new page.
   if(upload&&moving&&active){
    if(r.drain())dirty=true;
    stats();if(r.busy)wake();
    return;
   }
   r.beginFrame();const terrainReady=planTerrain(),citiesReady=planCities(),effectsReady=buildEffects();r.endFrame();
   // One page/tile upload per animation frame; decoding is capped at two jobs.
   const uploaded=upload?r.drain():false;if(uploaded)dirty=true;
   if(terrainReady&&citiesReady&&effectsReady&&!active)activate();
   if(active&&(dirty||uploaded)){drawTerrain();for(const state of states.values())if(!state.stripped)strip(state);paint();dirty=false;}
   // planCities binds the atlas *before* drain uploads the next page. Give
   // the last upload a binding pass too, even when the camera has stopped.
   if(uploaded)dirty=true;
   stats();if(r.busy||uploaded)wake();
  }catch(e){fail(e);}
 }
 const onContextLost=event=>{event.preventDefault();if(pool)pool.faulted=true;fail(Error('Map graphics context lost'));};
 const api={
  refreshFog(){fogDirty=true;dirty=true;wake();},
  refreshText(){screenLabels?.refreshText();},
  refreshPlaces(changed){
   if(!changed.size)return;
   if(screenLabels)withPlaces(()=>screenLabels.refreshPlaces(changed),changed);
   if(footprintGroups.some(group=>changed.has(group)))footprintsDirty=true;
  },
  register(node,kind,onChange){
   if(!node||states.has(node))return;const place=node.closest('[data-x][data-y]');if(!place)return;
   const source=place.querySelector('[data-city-model],[data-city-public-model]'),id=place.dataset.city||place.dataset.commandCity||place.dataset.junction;
   const interior=kind.startsWith('interior');
   for(const [oldNode,state]of states)if(state.id===id&&state.interior===interior){
    for(const sprite of state.sprites||[])if(sprite.texture!==Texture.EMPTY){sceneTextures.delete(sprite.texture);sprite.texture.destroy();}state.ground?.destroy({children:true});state.container?.destroy({children:true});states.delete(oldNode);
   }
   const model=source?JSON.parse(source.textContent):{kind:place.classList.contains('node-junction')?'junction':'city',layout:townLayout({id,kind:'city',citySize:place.dataset.citySize,x:+place.dataset.x,y:+place.dataset.y}),gateCondition:1,districts:[]};
   const meshKey=JSON.stringify([id,model.layout.kind,model.layout.flip,model.gateCondition<.7,model.districts?.map(d=>[d.key,d.level,d.condition<.7,d.project?.progress,d.project?.paused])]);
   const glyph=interior?null:place.querySelector('[data-map-overview-glyph]');
   const symbolWidth=Number(glyph?.dataset.overviewArtBounds?.split(' ')[2])||30;
   states.set(node,{id,node,glyph,symbolWidth,model,meshKey,x:+place.dataset.x,y:+place.dataset.y,commands:mapCityDrawCommands(model,season),interior,onChange});dirty=true;wake();
  },
  apply(view,continuous=false,viewport){
   currentView={...view};moving=continuous;
   if(!continuous)bounds=viewport||svg.getBoundingClientRect();
   const scale=Math.min(bounds.width/view.width,bounds.height/view.height);
   world.scale.set(scale);
   world.position.set((bounds.width-view.width*scale)/2-view.x*scale,(bounds.height-view.height*scale)/2-view.y*scale);
   if(pool){
    // Cap fill work while the camera is in motion. Only the backing
    // buffer changes. World units, labels and hit areas stay in CSS
    // pixels, and the settled frame restores full eave/foliage detail.
    const {renderer,resolution}=pool,w=Math.max(1,bounds.width),h=Math.max(1,bounds.height);
    const ratio=continuous&&pool.scene?.country?Math.min(resolution,Math.max(.75,Math.sqrt(950000/(w*h)))):resolution;
    if(renderer.resolution!==ratio||renderer.width!==Math.round(w*ratio)||renderer.height!==Math.round(h*ratio)){
     renderer.resize(w,h,ratio);
    }
   }
   screenLabels?.apply(view,bounds);dirty=true;
   if(continuous&&active){cancelAnimationFrame(frame);frame=0;tick(false);}else wake();
  },
  update(view,viewport){screenLabels?.refresh();api.apply(view,false,viewport);if(active){if(labelCompact!==(bounds.width<=700)){screenLabels.destroy();screenLabels=withPlaces(()=>prepareMapScreenLabels(svg));labelCompact=bounds.width<=700;screenLabels.refresh();screenLabels.apply(view,bounds);}cancelAnimationFrame(frame);frame=0;tick(false);}},pause(){},
  destroy(){
   if(disposed)return;disposed=true;cancelAnimationFrame(frame);labelBindings.abort();pool?.renderer.canvas.removeEventListener('webglcontextlost',onContextLost);screenLabels?.destroy();for(const restore of restores)restore();
   for(const state of states.values())if(state.original)state.node.replaceChildren(...state.original.childNodes);
   const terrain=svg.querySelector('.ancient-atlas-terrain');if(terrainOriginal&&terrain)terrain.replaceChildren(...terrainOriginal.childNodes);
   const territory=svg.querySelector('.map-territories');if(territory&&territoryOriginal!==undefined)territory.style.display=territoryOriginal;
   const fog=svg.querySelector('.war-fog');if(fog&&fogOriginal!==undefined)fog.style.display=fogOriginal;
   stage.destroy({children:true});for(const t of sceneTextures)t.destroy();fogTexture?.destroy(true);territoryTexture?.destroy(true);footprintTexture?.destroy(true);
   svg.classList.remove('map-gpu-active');delete svg.dataset.mapGPUReady;delete svg.dataset.mapRenderer;delete svg.dataset.mapDimension;delete svg.dataset.mapCameraMoving;delete svg.dataset.mapPainting;delete svg.dataset.mapLandscape;delete svg.dataset.mapSeason;
   if(pool){pool.wake=null;pool.renderer.canvas.remove();pool.timer=setTimeout(()=>{if(!pool.wake){pool.scene?.destroy();pool.resources.destroy();pool.renderer.destroy();if(pools.get(root)===pool)pools.delete(root);}},60000);}
  }
 };
 // The throat and the fort must agree on the same through axis even
 // when the camera initially culls the building itself.
 for(const place of places.values())if(place.kind==='gate'&&neighbors.has(place.id)){
  place.angle=townBearing(place,townLayout(place),neighbors.get(place.id));
  bearings.set(place.id,place.angle);
 }
 const layout={places:[...places.values()],paths:roads.filter(p=>!p.classList.contains('road-water')).map(p=>({
  d:p.getAttribute('d'),mountain:p.classList.contains('road-mountain')
 }))};
 context(root,assetCatalog.mapGPU,layout).then(value=>{pool=value;if(pool.manifest.geometry!==geometry)throw Error('Map art geography is out of date');if(disposed){pool.timer=setTimeout(()=>{if(!pool.wake){pool.scene?.destroy();pool.resources.destroy();pool.renderer.destroy();if(pools.get(root)===pool)pools.delete(root);}},60000);return;}if(pool.manifest.terrain[season+'/wide'])layerNames=[season+'/wide',season+'/close','roads'];if(pool.scene){
   svg.dataset.mapDimension=pool.scene.library?'3d':'relief';
  }
  pool.wake=()=>{dirty=true;wake();};pool.resources.onError=fail;pool.renderer.canvas.addEventListener('webglcontextlost',onContextLost);svg.before(pool.renderer.canvas);pool.renderer.canvas.style.visibility='hidden';api.apply(currentView);}).catch(fail);
 return api;
}
