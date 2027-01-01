import {program,upload,bind,instanceStream} from './map-3d-gl.mjs';
import {gridMesh,FIELD_SIDE} from './map-3d-terrain.mjs';
import {settlementMesh} from './map-3d-geometry.mjs';
import {landscapeLayout,SIDE} from './map-3d-country.mjs';
import * as shader from './map-3d-country-shaders.mjs';

const lattice=2049;
const patch=64;
function dataTarget(gl,size,data=null){
 const t=gl.createTexture();bind(gl,0,t);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
 return t;
}
export const countryPrograms=[
 [shader.screen,shader.shape],[shader.screen,shader.lighting],
 [shader.terrainVert,shader.terrainFrag],[shader.waterVert,shader.waterFrag],
 [shader.roadVert,shader.roadFrag],[shader.woodVert,shader.woodFrag]
];
export class CountryScene{
 constructor(gl,library,{places,paths},pending,landscape){
  this.gl=gl;
  this.programs=[];this.buffers=[];this.textures=[];this.woods=[];
  const pass=(v,f)=>{const p=program(gl,v,f,pending);this.programs.push(p);return p;};
  const buffer=(...args)=>{const b=upload(gl,...args);this.buffers.push(b);return b;};
  try{
   if(gl.getParameter(gl.MAX_TEXTURE_SIZE)<lattice)throw Error('Insufficient terrain lattice resolution');
   const {forms,field,roads,woods,details}=landscape??landscapeLayout(places,paths);
   this.prepare(field,details,forms,pending);
   this.ground=pass(shader.terrainVert,shader.terrainFrag);
   this.water=pass(shader.waterVert,shader.waterFrag);
   this.trail=pass(shader.roadVert,shader.roadFrag);
   this.grid=buffer(gridMesh(patch),2);
   this.roads=buffer(roads,4);
   for(const [kind,instances] of Object.entries(woods)){
    if(!library?.parts[kind]||!instances.length)continue;
    const stream=instanceStream(gl,instances.byteLength);this.buffers.push(stream);
    const models=[0,1,2].map(lod=>buffer(settlementMesh(library,{layout:{kind},gateCondition:1},lod),7,stream));
    this.woods.push({kind,instances,visible:new Float32Array(instances.length),stream,models});
   }
   if(this.woods.length)this.foliage=pass(shader.woodVert,shader.woodFrag);
   this.bytes=(lattice**2+2*SIDE**2+FIELD_SIDE**2)*4+this.buffers.reduce((sum,b)=>sum+b.bytes,0);
  }catch(e){this.destroy();throw e;}
 }
 prepare(field,details,forms,pending){
  const gl=this.gl,frame=gl.createFramebuffer();
  const pre=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),dither=gl.isEnabled(gl.DITHER);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,frame);gl.viewport(0,0,lattice,lattice);
  gl.disable(gl.DITHER);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.STENCIL_TEST);
  try{
   this.textures.push(dataTarget(gl,SIDE,field));
   const detailsMap=dataTarget(gl,FIELD_SIDE,details);
   this.textures[3]=detailsMap;
   this.textures[2]=dataTarget(gl,SIDE,forms);
   // Retain the half-unit silhouette grid. Lighting varies over a wider
   // footprint, so a full world unit suffices for normals and horizon.
   for(const [fragment,size,slot] of [[shader.shape,lattice,1],[shader.lighting,SIDE,2]]){
    gl.viewport(0,0,size,size);
    const target=this.textures[slot]??dataTarget(gl,size);
    this.textures[slot]=target;
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Terrain framebuffer incomplete');
    const p=program(gl,shader.screen,fragment,pending);
    gl.useProgram(p.handle);
    bind(gl,0,this.textures[slot-1]);
    if(fragment===shader.shape){
     gl.uniform1i(p.offsets,1);bind(gl,1,detailsMap);
     gl.uniform1i(p.divides,2);bind(gl,2,this.textures[2]);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.deleteProgram(p.handle);
   }
  }finally{
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,pre);
   if(dither)gl.enable(gl.DITHER);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(frame);
  }
 }
 draw(camera,view,zoom,season,roads,painting,registered,moving=false){
  const gl=this.gl,seasonId=['spring','summer','autumn','winter'].indexOf(season);
  const use=p=>{
   gl.useProgram(p.handle);
   gl.uniform4fv(p.camera,camera);gl.uniform1i(p.season,seasonId);gl.uniform1f(p.zoom,zoom);
   gl.uniform1i(p.constraints,0);gl.uniform1i(p.elevations,1);gl.uniform1i(p.slopes,2);
  };
  this.textures.forEach((tex,i)=>bind(gl,i,tex));
  // Include off-screen foothills whose crests project into this viewport.
  // Aligned patch edges refer to identical world samples on both sides.
  const span=zoom>4.5?patch/2:patch;
  const left=Math.max(0,Math.floor(view.x/span)),top=Math.max(0,Math.floor(view.y/span));
  const right=Math.min(1024/span,Math.ceil((view.x+view.width)/span));
  const bottom=Math.min(1024/span,Math.ceil((view.y+view.height+44)/span));
  const count=Math.max(0,right-left)*Math.max(0,bottom-top);
  gl.disable(gl.BLEND);
  // Keep the picture in the painter's projection. It is sampled only on
  // visible ground and never determines a shoreline, hit point or depth.
  bind(gl,4,painting||this.textures[0]);
  use(this.ground);
  gl.uniform1i(this.ground.offsets,3);gl.uniform1i(this.ground.painting,4);
  gl.uniform1i(this.ground.painted,!!painting);gl.uniform1i(this.ground.registerPlate,registered);
  gl.uniform4f(this.ground.patchGrid,left*span,top*span,span,right-left);
  gl.uniform1f(this.ground.morph,zoom>4.5?Math.max(0,Math.min(1,5.5-zoom)):0);
  if(count){
   // Folded slopes have back-facing triangles on the hidden side of a
   // crest. Reject these before running the full ink shader.
   gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.frontFace(gl.CCW);
   this.grid.repeat(count);gl.disable(gl.CULL_FACE);
  }
  use(this.water);gl.uniform1i(this.water.offsets,3);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.enable(gl.BLEND);gl.depthMask(false);
  use(this.trail);gl.uniform1f(this.trail.strength,roads);this.roads.render();
  let trees=0,treeTriangles=0;
  if(this.foliage){
   use(this.foliage);
   for(const {kind,instances:all,visible,stream,models} of this.woods){
    // At regional scale whole crowns are only a few pixels wide.
    // Reserve the additional branches for a street or a close hillside.
    const mesh=models[zoom<7.8?0:zoom<19?1:2];
    // Small crowns merge into the continuous wash. Fade their
    // projected size before culling so that panning never reseeds a stand.
    const minimum=kind==='crag'?0:moving?Math.min(.064,.15/zoom):Math.min(.058,.088/zoom);
    let k=0;
    for(let i=0;i<all.length;i+=4){
     const x=all[i],y=all[i+1];
     if(x<view.x-5||x>view.x+view.width+5||y<view.y-4||y>view.y+view.height+46)continue;
     const height=all[i+2];
     if(height<=minimum)continue;
     visible[k++]=x;visible[k++]=y;
     visible[k++]=height*Math.min(1,(height-minimum)/.012);
     visible[k++]=all[i+3];
    }
    if(!k)continue;
    stream.update(visible,k);
    gl.uniform1i(this.foliage.outcrop,kind==='crag'?1:0);
    gl.uniform1i(this.foliage.casting,1);gl.depthMask(false);mesh.shadow(k/4);
    gl.uniform1i(this.foliage.casting,0);gl.depthMask(true);mesh.repeat(k/4);
    trees+=k/4;treeTriangles+=mesh.triangles*k/4;
   }
  }
  gl.depthMask(true);
  return {landscape:painting?'ink':'mesh',season,reliefTriangles:this.grid.triangles*count,
   roadTriangles:this.roads.triangles,waterTriangles:2,trees,treeTriangles};
 }
 destroy(){
  const gl=this.gl;
  for(const p of this.programs)gl.deleteProgram(p.handle);
  for(let i=this.buffers.length-1;i>=0;i--)this.buffers[i].destroy();
  for(const t of this.textures)if(t)gl.deleteTexture(t);
 }
}
