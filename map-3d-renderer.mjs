import {program,linkPrograms,upload,bind,townBuffer} from './map-3d-gl.mjs';
import {CountryScene,countryPrograms} from './map-3d-country-renderer.mjs';
import {settlementMesh,validateMapModels} from './map-3d-geometry.mjs';
import {townBasis} from './town-geometry.mjs';
import {gridMesh,terrainField,FIELD_SIDE} from './map-3d-terrain.mjs';
import * as shaders from './map-3d-shaders.mjs';

const libraryRequests=new Map();
export function loadMapModels(url){
 if(!url)return null;
 if(!libraryRequests.has(url))libraryRequests.set(url,fetch(url,{signal:AbortSignal.timeout(6000)}).then(async response=>{
  if(!response.ok)throw Error('Model library HTTP '+response.status);
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength>524288)throw Error('Strategic model library too large');
  return validateMapModels(JSON.parse(new TextDecoder().decode(bytes)));
 }).catch(error=>{libraryRequests.delete(url);console.warn('Strategic models unavailable',error);return null;}));
 return libraryRequests.get(url);
}
function texture(gl,depth,size){
 const t=gl.createTexture();bind(gl,0,t);
 for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
 for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
 if(depth){
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
 }else{
  // This is four independent data channels. Pixi normally premultiplies
  // colour on upload, which would scale the river offsets by port coverage.
  const premultiply=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,terrainField());}
  finally{gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,premultiply);}
 }
 return t;
}

// Build public terrain concurrently with driver compilation. The existing
// synchronous layout remains available for environments without workers.
async function prepareLandscape(layout){
 let worker,timer;
 try{
  worker=new Worker(new URL('./map-texture-worker.mjs',import.meta.url),{type:'module'});
  return await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Terrain preparation timeout')),10000);
   worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.landscape);
   worker.onerror=reject;
   worker.postMessage({layout});
  });
 }catch(error){console.warn('Using local terrain preparation',error);return null;}
 finally{clearTimeout(timer);worker?.terminate();}
}

// Pixi retains ownership of the context, the streaming tile cache, the fog
// mask and UI. Both native passes reset state at their boundary with Pixi.
export class Strategic3D {
 static async create(renderer,library,layout){
  if(!library||!layout)return new Strategic3D(renderer,library,layout);
  const pairs=[...countryPrograms,[shaders.washVertex,shaders.washFragment],
   [shaders.townVertex,shaders.townFragment],[shaders.castVertex,shaders.castFragment]];
  const landscape=prepareLandscape(layout);
  return linkPrograms(renderer.gl,pairs,async pending=>
   new Strategic3D(renderer,library,layout,pending,await landscape));
 }
 constructor(renderer,library,layout,pending,landscape){
  this.renderer=renderer;this.library=library;this.gl=renderer.gl;
  this.cache=new Map();this.bytes=0;this.stats={};
  const gl=this.gl;
  try{
   if(library&&layout){
    try{this.country=new CountryScene(gl,library,layout,pending,landscape);}
    catch(e){console.warn('3D countryside unavailable',e);}
   }
   if(!this.country){
    this.land=program(gl,shaders.terrainVertex,shaders.terrainFragment);
    this.field=texture(gl,false,FIELD_SIDE);
    this.grid=upload(gl,gridMesh(48),2);
   }
   this.wash=program(gl,shaders.washVertex,shaders.washFragment,pending);

   if(library){
    this.town=program(gl,shaders.townVertex,shaders.townFragment,pending);
    this.cast=program(gl,shaders.castVertex,shaders.castFragment,pending);
    this.size=Math.min(1536,gl.getParameter(gl.MAX_TEXTURE_SIZE));
    this.depth=texture(gl,true,this.size);
    this.outlines=texture(gl,true,this.size);
    this.frame=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.depth,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incompatible town shadow buffer');
   }
  }catch(error){this.destroy();throw error;}
  finally{this.reset();}
 }
 reset(){
  const gl=this.gl;
  gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  gl.depthFunc(gl.LESS);gl.disable(gl.DEPTH_TEST);gl.depthMask(true);
  this.renderer.resetState();
 }
 begin(){
  const gl=this.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  gl.disable(gl.SCISSOR_TEST);gl.disable(gl.STENCIL_TEST);gl.disable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 }
 terrain(tiles,world,bounds,view,season,roads,illustration,moving=false){
  const gl=this.gl,p=this.land,s=world.scale.x;
  this.camera=[2*s/bounds.width,-2*s/bounds.height,2*world.x/bounds.width-1,1-2*world.y/bounds.height];
  this.begin();gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  if(this.country){
   const painting=illustration?.source&&this.renderer.texture.getGlSource(illustration.source).texture;
   this.stats={...this.country.draw(this.camera,view,s,season,roads,painting,!!illustration?.registered,moving),modelLibrary:true,models:0,modelTriangles:0};
   this.reset();return;
  }
  gl.useProgram(p.handle);gl.uniform4fv(p.camera,this.camera);
  gl.uniform1i(p.ground,0);gl.uniform1i(p.relief,1);gl.uniform1i(p.painting,2);bind(gl,1,this.field);
  // Stay within the streaming margin under extreme zoom.
  gl.uniform1f(p.rise,Math.min(5,11/(s*this.renderer.resolution)));
  let count=0;
  for(const layer of tiles){
   if(!layer.visible)continue;
   gl.uniform1f(p.opacity,layer.alpha);
   gl.uniform1i(p.painted,layer.paintSource?1:0);
   gl.uniform1f(p.detail,layer.detail);
   bind(gl,2,layer.paintSource?this.renderer.texture.getGlSource(layer.paintSource).texture:this.field);
   gl.uniform1i(p.registerPlate,layer.registerPlate?1:0);
   for(const sprite of layer.children){
    const {source,frame}=sprite.texture;
    const t=this.renderer.texture.getGlSource(source).texture;
    bind(gl,0,t);
    gl.uniform3f(p.tile,sprite.x,sprite.y,sprite.width);
    gl.uniform4f(p.region,frame.x/source.width,frame.y/source.height,frame.width/source.width,frame.height/source.height);
    this.grid.render();count++;
   }
  }
  this.stats={reliefTriangles:count*this.grid.triangles,modelLibrary:!!this.library,models:0,modelTriangles:0};
  this.reset();
 }
 hasMesh(state,season,lod){
  return this.cache.has(state.meshKey+':'+season+':'+lod);
 }
 // Sample the cached world-space masks directly, before roads for the
 // faction colour and after the settlements for the fog.
 overlay(source,opacity,fog){
  const gl=this.gl,p=this.wash;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.STENCIL_TEST);gl.disable(gl.CULL_FACE);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(p.handle);gl.uniform4fv(p.camera,this.camera);
  gl.uniform1i(p.maskMap,0);bind(gl,0,this.renderer.texture.getGlSource(source).texture);
  gl.uniform1f(p.opacity,opacity);gl.uniform1i(p.fog,fog?1:0);
  gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  this.reset();
 }
 mesh(state,season){
  const {model,lod,silhouette}=state;
  const base=silhouette?[model.layout.kind,model.layout.flip,model.gateCondition<.7].join(':'):state.meshKey;
  const key=base+':'+season+':'+lod;
  let item=this.cache.get(key);
  if(item)this.cache.delete(key);
  else{
   const visible=silhouette?{...model,id:null,layout:{...model.layout,angle:0},districts:[]}:model;
   const geometry=settlementMesh(this.library,visible,lod,season);
   item=upload(this.gl,lod===0?townBuffer(geometry):geometry,7);this.bytes+=item.bytes;
   while(this.bytes>24*1024*1024&&this.cache.size){
    const [id,old]=this.cache.entries().next().value;
    this.cache.delete(id);this.bytes-=old.bytes;old.destroy();
   }
  }
  this.cache.set(key,item);return item;
 }
 shadowMap(mesh){
  if(mesh===this.shadowed)return;
  const gl=this.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame);gl.viewport(0,0,this.size,this.size);
  gl.useProgram(this.cast.handle);
  // Both depth maps are local to the mesh. Panning and zooming use the
  // cached projection without a screen-sized postprocessing pass.
  for(const depth of [this.depth,this.outlines]){
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
   gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.uniform1i(this.cast.fromCamera,depth===this.outlines?1:0);mesh.render();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  this.shadowed=mesh;
 }
 cities(states,season){
  if(!this.library)return;
  const gl=this.gl,p=this.town,byId=new Map();
  // The compact and interactive groups crossfade, but they describe one
  // physical mesh. Taking only the brighter half makes solid walls see-through.
  for(const state of states){
   if(state.lod<0)continue;
   const previous=byId.get(state.id);
   state.meshOpacity=state.container.alpha;
   if(previous?.meshKey===state.meshKey)state.meshOpacity=Math.min(1,state.meshOpacity+previous.meshOpacity);
   if(state.meshOpacity>(previous?.meshOpacity||0))byId.set(state.id,state);
  }
  if(!byId.size)return;
  this.begin();
  const focus=[...byId.values()].filter(s=>s.lod>=1).sort((a,b)=>Number(b.interior)-Number(a.interior)||b.pixels-a.pixels)[0];
  if(focus)this.shadowMap(this.mesh(focus,season));
  gl.useProgram(p.handle);gl.uniform4fv(p.camera,this.camera);
  gl.uniform1i(p.sunDepth,0);bind(gl,0,this.depth);
  gl.uniform1i(p.viewDepth,1);bind(gl,1,this.outlines);
  gl.uniform1i(p.winter,season==='winter'?1:0);
  gl.uniform1f(p.lineWidth,focus?Math.min(.85,480/focus.pixels):0);
  for(const state of byId.values()){
   const mesh=this.mesh(state,season);
   const {a,b,c,d}=townBasis(-(state.model.layout.angle||0));
   gl.uniformMatrix2fv(p.toLocal,false,[a,b,c,d]);
   gl.uniformMatrix2fv(p.bearing,false,state.silhouette?[a,-b,-c,d]:[1,0,0,1]);
   gl.uniform3f(p.site,state.x,state.y,state.siteScale??state.model.layout.mapScale);
   gl.uniform1f(p.opacity,state.meshOpacity);
   gl.uniform1f(p.rise,this.country?1+.54*Math.min(1,Math.max(0,(158-state.pixels)/99)):1);
   gl.uniform1i(p.detailed,state.lod>=1?1:0);gl.uniform1i(p.shadows,focus===state?1:0);
   if(focus===state||this.country){
    gl.uniform1f(p.harbour,state.model.layout.kind==='port'?(state.model.layout.flip?-1:1):0);
    gl.uniform1i(p.floorOnly,1);gl.bindVertexArray(null);gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.depthMask(true);
   }
   gl.uniform1i(p.floorOnly,0);mesh.render();mesh.ground();
   this.stats.models++;this.stats.modelTriangles+=mesh.triangles;
  }
  this.stats.meshBytes=this.bytes;this.stats.shadows=!!focus;
  this.reset();
 }
 destroy(){
  const gl=this.gl;
  for(const mesh of this.cache.values())mesh.destroy();
  this.cache.clear();this.grid?.destroy();this.country?.destroy();
  for(const p of [this.land,this.wash,this.cast,this.town])if(p)gl.deleteProgram(p.handle);
  if(this.depth)gl.deleteTexture(this.depth);
  if(this.outlines)gl.deleteTexture(this.outlines);
  if(this.frame)gl.deleteFramebuffer(this.frame);
  if(this.field)gl.deleteTexture(this.field);
 }
}
