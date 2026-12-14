import {combatFamily} from './troop-equipment.mjs';
import {NativeModelBatches} from './native-model-batches.mjs';
import * as T from './vendor/three/three.module.js';
import {GLTFLoader} from './vendor/three/loaders/GLTFLoader.js';
import {OBJLoader} from './vendor/three/loaders/OBJLoader.js';
import {hexCenter} from './hex-grid.mjs';
import {terrainAt} from './battlefield.mjs';
import {sampleCurve} from './art-assets.mjs';
import {unitModelKey} from './unit-appearance.mjs';
import {createSiegeModel} from './art-siege-models.mjs';
import {createShipModel} from './art-ship-models.mjs';
import {castPose,unitCastAction,actorCastProgress} from './battle-cast-animation.mjs';
import {actionImpacts,feedbackReaction} from './battle-feedback.mjs';
import {unitStatusMotion,casualtyFrame} from './battle-unit-motion.mjs';
import {createTroopModel,animateTroopModel,troopModelAnchors} from './art-troop-models.mjs';
import {transitionFrame} from './battle-transitions.mjs';
import {applyInkMaterial} from './ink-palette.mjs';
const hitWhite=new T.Color(0xffffff);

// Orthographic ground projection. Invert the model's camera tilt to recover
// joint height, then project along the sunlight onto its own formation plane.
// Unite opaque silhouettes on one low-resolution surface before compositing,
// so crossing ranks never stack up into black patches.
function paintCastShadows(ctx,objects,w,h){
 ctx.clearRect(0,0,w,h);ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle=ctx.fillStyle='#211e16';
 for(const o of objects.values()){
  if(!o.root.visible)continue;
  if(o.model.userData.nativeVehicle){
   const width=o.width*o.root.scale.x;
   ctx.globalAlpha=(o.flashMaterials[0]?.material.opacity??1)*.79;
   ctx.beginPath();
   ctx.ellipse(o.root.position.x+width*.035,h-o.root.position.y+o.height*o.root.scale.y*.185,width*.456,width*.194,0,0,Math.PI*2);
   ctx.fill();continue;
  }
  if(!o.troopRig)continue;
  const tilt=o.tilt.rotation.x,sin=Math.sin(tilt),cos=Math.cos(tilt),origin=o.root.position.y,scale=o.root.scale.x;
  ctx.globalAlpha=o.flashMaterials[0]?.material.opacity??1;
  const project=(node,y=0,z=0)=>{
   const m=node.matrixWorld.elements,dy=m[13]+m[5]*y+m[9]*z-origin,dz=m[14]+m[6]*y+m[10]*z;
   const up=Math.max(0,cos*dy+sin*dz),depth=cos*dz-sin*dy;
   return [m[12]+m[4]*y+m[8]*z+up*.76,h-origin+depth*sin+up*.42];
  };
  const chain=(width,a,b,c)=>{
   ctx.lineWidth=Math.max(.8,width*scale);
   ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);if(c)ctx.lineTo(...c);ctx.stroke();
  };
  for(const r of o.troopRig){
   if(!r.member.visible)continue;
   const hip=project(r.body);
   chain(.4,hip,project(r.body,.55));chain(.23,project(r.head),project(r.head,.19));
   for(let i=0;i<2;i++){
    chain(.145,hip,project(r.knees[i]),project(r.ankles[i]));
    chain(.12,project(r.arms[i]),project(r.forearms[i]),project(r.forearms[i],-.24));
   }
   if(r.horse){
    chain(.55,project(r.horse,.85,-.39),project(r.horse,.85,.37));
    chain(.26,project(r.neck),project(r.neck,.51,.34));
    for(const leg of r.horseLegs)chain(.105,project(leg),project(leg,-.76));
   }
  }
  if(o.troopFlag){
   const top=project(o.troopFlag);
   chain(.035,project(o.troopFlag.parent),top);
   chain(.28,project(o.troopFlag,-.23),project(o.flagSeams.at(-1),-.23));
  }
 }
 ctx.globalAlpha=1;
}

export class ModelLayer {
 pending=new Map();
 async whenReady(report=()=>{}){
  const jobs=[...this.pending.values()];let done=0;
  report('正在准备部队…',0,jobs.length);
  await Promise.allSettled(jobs.map(job=>job.finally(()=>report('正在准备部队…',++done,jobs.length))));
 }
 constructor(board,pack){
  this.board=board;this.pack=pack;this.scene=new T.Scene();this.cache=new Map();this.objects=new Map();this.wanted=new Map();this.batches=new NativeModelBatches(this.scene);this.scene.matrixWorldAutoUpdate=false;
  this.renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  this.renderer.setClearColor(0,0);this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.18;this.renderer.domElement.className='art-models';this.renderer.domElement.setAttribute('aria-hidden','true');board.prepend(this.renderer.domElement);
  this.shade=document.createElement('canvas');this.shade.className='field-shadows';this.shade.setAttribute('aria-hidden','true');
  this.shadowContext=this.shade.getContext('2d');board.prepend(this.shade);
  this.camera=new T.OrthographicCamera(0,1,1,0,.1,1000);this.camera.position.z=500;
  this.scene.add(new T.HemisphereLight(0xfff5e1,0xb5c3ba,2.35));const sun=new T.DirectionalLight(0xffebc5,2.64);sun.position.set(-210,310,155);this.scene.add(sun);
  const fill=new T.DirectionalLight(0xcededa,.82);fill.position.set(185,42,-170);this.scene.add(fill);
  this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.failed=true;this.board.dataset.modelStatus='fallback';this.board.classList.remove('has-gate-model');this.renderer.domElement.style.display='none';this.shade.hidden=true;for(const o of this.objects.values())o.root.visible=false;});
  this.measure=()=>{this.viewport={w:board.clientWidth,h:board.clientHeight,compact:(board.parentElement?.clientWidth||board.clientWidth)<1000||board.clientHeight<480};this.onChange?.();};
  this.resize=new ResizeObserver(this.measure);this.resize.observe(board);if(board.parentElement)this.resize.observe(board.parentElement);this.measure();
 }
 async load(key){
  if(!this.cache.has(key))this.cache.set(key,(async()=>{
   if(key.startsWith('builtin:troop:')){const [, ,type,side,treasureId]=key.split(':'),model=createTroopModel(type,Number(side),treasureId);await this.batches.prepare(model,()=>this.dead);if(this.dead){dispose(model);return null;}return model;}
   if(key.startsWith('builtin:')){
    const type=key.slice(8);
    return combatFamily({type})==='ship'?createShipModel(type):createSiegeModel(type);
   }
   const def=this.pack.models[key];if(!def)return null;let obj;
   if(def.format==='glb'){const gltf=await new GLTFLoader().loadAsync(def.url);obj=gltf.scene;obj.animations=gltf.animations;}
   else{
    obj=await new OBJLoader().loadAsync(def.url);const map=def.texture?await new T.TextureLoader().loadAsync(def.texture):null;if(map)map.colorSpace=T.SRGBColorSpace;
    obj.traverse(n=>{if(n.isMesh){const old=Array.isArray(n.material)?n.material:[n.material];old.forEach(m=>m.dispose());n.material=new T.MeshStandardMaterial({map,color:map?0xffffff:0xb6a57c,side:T.DoubleSide,roughness:1});}});
   }
   if(this.dead){dispose(obj);return null;}return obj;
  })().catch(()=>null));return this.cache.get(key);
 }
 update(snapshot){
  if(!snapshot||this.dead||this.failed)return;this.snapshot=snapshot;
  const wanted=new Map(),add=(id,key,x,y,size=1)=>{if(key&&(key.startsWith('builtin:')||this.pack.models[key]))wanted.set(id,{key,x,y,size});};
  // The continuous environment already paints vegetation, slopes, bridges and
  // actual building markers. Do not place the former low-detail props over it.
  if(!this.board.querySelector?.('.battle-environment')){
   const gate=snapshot.gate;if(gate&&gate.hp>0)add('gate',gate.hp<gate.maxHp*.5?'gateDamaged':'gate',gate.x,gate.y,1.4);
   for(let y=0;y<8;y++)for(let x=0;x<14;x++){const ground=terrainAt(snapshot,x,y);if(ground==='bridge'&&y===3)add(`ground-${x}-${y}`,'bridge',x,y,1.1);else if(['forest','hill'].includes(ground)&&(x+y)%3===0)add(`ground-${x}-${y}`,ground,x,y,.65);}
  }
  for(const u of snapshot.units){const key=unitModelKey(this.pack,u);add('unit-'+u.id,key,u.x,u.y,key?.startsWith('builtin:troop:')?1.03:.8);const d=wanted.get('unit-'+u.id);if(d)d.unit=u;}
  this.wanted=wanted;
  for(const [id,o]of this.objects)if(!wanted.has(id)||wanted.get(id).key!==o.key){this.scene.remove(o.root);o.flashMaterials?.forEach(m=>m.material.dispose());this.objects.delete(id);}
  for(const [id,def]of wanted){if(this.objects.has(id)||this.pending.has(id))continue;const job=this.load(def.key).then(source=>{
   if(!source||this.dead||!this.wanted.has(id)||this.wanted.get(id).key!==def.key||this.objects.has(id))return;
   const model=cloneAnimatedModel(source),tilt=new T.Group(),root=new T.Group();tilt.add(model);
   tilt.rotation.x=model.userData.nativeTroop?.88:model.userData.nativeVehicle?.74:Math.PI/3;root.add(tilt);
   const flashMaterials=[],copies=new Map(),copy=m=>{
    if(copies.has(m))return copies.get(m);
    const material=m.clone();applyInkMaterial(material);copies.set(m,material);
    if(m.name==='vehicle-livery')material.color.set(def.unit?.side===1?'#a63e2a':'#355e87');
    flashMaterials.push({material,color:material.color?.clone(),emissive:material.emissive?.clone(),intensity:material.emissiveIntensity,opacity:material.opacity,transparent:material.transparent});return material;
   };
   model.traverse(n=>{if(n.isMesh)n.material=Array.isArray(n.material)?n.material.map(copy):copy(n.material);});
   const box=new T.Box3().setFromObject(tilt),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
   if(model.userData.nativeVehicle){
    // Centre the vehicle before its side-dependent half turn, including the bow
    // or the overhanging roof. The cell anchor stays put when it changes side.
    model.position.x-=center.x;tilt.position.y=-center.y;
   }else if(!model.userData.nativeTroop)tilt.position.sub(center);
   const clips=model.animations||[],mixer=clips.length?new T.AnimationMixer(model):null;
   this.scene.add(root);this.objects.set(id,{root,tilt,model,clips,mixer,bannerOffset:def.x*1.63+def.y*2.21,key:def.key,width:size.x,height:size.y,headHeight:box.max.y,flashMaterials});this.board.dataset.modelStatus='ready';this.board.dataset.modelCount=String(this.objects.size);this.onChange?.();
  }).catch(()=>null).finally(()=>{
   this.pending.delete(id);
   // A formation change can replace a slot while its old model is loading.
   // The paused preview may receive no further movement to trigger a retry.
   const replacement=this.wanted.get(id);
   if(!this.dead&&replacement&&replacement.key!==def.key)this.update(this.snapshot);
  });this.pending.set(id,job);}
 }
 hasUnit(id){return !this.failed&&this.objects.has('unit-'+id);}
 captionRise(id){const obj=this.objects.get('unit-'+id);return obj?obj.model.userData.nativeTroop?obj.headHeight*obj.root.scale.y:this.h/6.25*.12+obj.height*obj.root.scale.y*.5:null;}
 bodyAnchors(id){const obj=this.objects.get('unit-'+id);return obj?.model?.userData.nativeTroop?troopModelAnchors(obj,this.h):null;}
 draw(clock,presentation=null){
  if(this.dead||this.failed)return;const {w,h,compact} = this.viewport||{w:this.board.clientWidth,h:this.board.clientHeight,compact:(this.board.parentElement?.clientWidth||this.board.clientWidth)<600};if(!w||!h)return;
  if(this.w!==w||this.h!==h||this.compact!==compact){
   this.w=w;this.h=h;this.compact=compact;
   if(this.shadowContext){
    this.shade.width=Math.ceil(w*.72);this.shade.height=Math.ceil(h*.72);
    this.shadowContext.setTransform(this.shade.width/w,0,0,this.shade.height/h,0,0);
   }
   // Thin crests and gilt edges are often subpixel on a desktop display.
   // Only oversample the model canvas, with a ceiling on the extra work.
   const nativeRatio=window.devicePixelRatio||1;
   const ratio=Math.min(2,Math.max(nativeRatio,compact?1:Math.sqrt(3200000/(w*h))));
   if(this.renderer.setDrawingBufferSize)this.renderer.setDrawingBufferSize(w,h,ratio);
   else this.renderer.setSize(w,h,false);
   this.camera.right=w;this.camera.top=h;this.camera.updateProjectionMatrix();
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hits=presentation?.hits||actionImpacts(presentation?.actions||[]);
  for(const [id,obj]of this.objects){const d=this.wanted.get(id);if(!d)continue;let p=hexCenter(d.x,d.y);const u=d.unit;
   const transition=u&&presentation?.transition?.(u.id),arrival=transition?transitionFrame(transition,presentation.clock,{reduced}):null;
   const moving=!!arrival?.walking||u?.moveAt!==undefined&&clock-u.moveAt<.48;
   const death=u?.deadAt!==undefined?Math.max(0,Math.min(1,u.deathFxAt!==undefined?((presentation?.clock??0)-u.deathFxAt)/(u.deathDuration||600):(clock-u.deadAt)/.6)):0;
   const casualty=casualtyFrame(death,{reduced,defeated:u?.defeated!==false});
   if(arrival&&transition.kind!=='rout')casualty.opacity=arrival.opacity;
   obj.root.visible=death<1;
   if(u&&presentation?.position)p=presentation.position(u);
   else if(moving&&u.from&&!reduced){const t=Math.max(0,Math.min(1,(clock-u.moveAt)/.48));p={x:u.from.x+(p.x-u.from.x)*t,y:u.from.y+(p.y-u.from.y)*t};}
   const nativeTroop=!!obj.model?.userData.nativeTroop;
   const scale=Math.min(w/14.5/obj.width,h/6.25/obj.height)*d.size;
   obj.root.scale.setScalar(scale);obj.root.position.set(p.x*w,h-p.y*h+(nativeTroop?0:h/6.25*.12),0);
   if(u&&d.key.startsWith('builtin:')&&!nativeTroop)obj.tilt.rotation.y=(arrival?arrival.facing<0:u.target?u.target.x<p.x:u.side===1)?Math.PI:0;
   const curve=this.pack.animations?.move;obj.root.rotation.z=0;
   const status=unitStatusMotion(u?presentation?.statuses?.(u.id)||[]:[],(presentation?.clock??clock*1000)/1000,0,reduced);
   const reaction=u&&presentation?feedbackReaction(hits,u.id,presentation.clock):null;
   if(moving&&curve&&!reduced&&!nativeTroop)obj.root.position.y+=sampleCurve(curve.keys,clock%curve.duration)*h/6.25*.4;
   const casting=u&&presentation?unitCastAction(presentation.actions,u.id):null,action=casting?.action;
   if(!reduced&&action&&!status.blocked&&!nativeTroop){
    const progress=actorCastProgress((presentation.clock-action.start)/action.duration,casting.event),pose=castPose(progress,casting.event.presentationKind);
    const e=casting.event,target=hexCenter(e.x??d.x,e.y??d.y),dx=(target.x-p.x)*w,dy=(target.y-p.y)*h,len=Math.hypot(dx,dy)||1;
    obj.root.rotation.z=pose.lean*(u.side?-1:1);obj.root.position.y+=pose.lift*w/14.5-dy/len*pose.reach*w/14.5;obj.root.position.x+=dx/len*pose.reach*w/14.5;
   }
   else if(!presentation&&u?.attackAt!==undefined&&clock-u.attackAt<.65&&!reduced)obj.root.rotation.z=Math.sin((clock-u.attackAt)/.65*Math.PI)*.09;
   if(u){
    if(!nativeTroop){obj.root.rotation.z+=status.lean*(u.side?-1:1);obj.root.position.x+=status.x*w/14.5;obj.root.position.y-=(status.y+status.stance)*w/14.5;}
    animateModelParts(obj,action?(presentation.clock-action.start)/action.duration:1,moving&&!status.rooted&&!reduced?clock*status.gait:0,reduced);
    const kind=status.blocked?'stun':action?casting.event.skill&&['heal','support','control','shield'].includes(casting.event.presentationKind)?'cast':'attack':moving?'move':'idle';
    playModelClip(obj,kind,reduced?0:action?(presentation.clock-action.start)/action.duration:clock*status.gait);
    if(nativeTroop){
     const event=casting?.event,target=event?hexCenter(event.x??d.x,event.y??d.y):moving?hexCenter(d.x,d.y):u.target;
     const facing=arrival?arrival.facing*Math.PI/2:target&&Math.hypot(target.x-p.x,target.y-p.y)>.0001?Math.atan2((target.x-p.x)*w,-(target.y-p.y)*h):obj.facing??(u.side===1?-1.05:1.05);obj.facing=facing;
     const progress=action?actorCastProgress((presentation.clock-action.start)/action.duration,event):1,walking=action?event?.presentationKind==='charge'&&progress>=.24&&progress<.52:moving;
     const moveProgress=arrival?.walking?arrival.p:action?(progress-.24)/.28:Math.max(0,Math.min(1,(clock-(u.moveAt??clock))/.48));
     const absorbed=hits.find(hit=>hit.to===u.id&&hit.absorbed>0&&!hit.damage&&presentation.clock>=hit.start&&presentation.clock<hit.start+180),guardImpact=absorbed?Math.sin((presentation.clock-absorbed.start)/180*Math.PI):0;
     animateTroopModel(obj,{time:(presentation?.clock??clock*1000)/1000,progress,moving:walking,moveProgress,kind:event?.presentationKind||'strike',statuses:presentation?.statuses?.(u.id)||[],reduced,facing,death:u?.defeated===false?0:death,compact,maxMembers:compact?(w<600?2:4):Infinity,reaction:reaction?.recoil||0,guardImpact});
    }
   }
   if(reaction&&!reduced){
     const e=reaction.hit,source=hexCenter(e.fromX,e.fromY),dx=p.x-source.x,dy=p.y-source.y,length=Math.hypot(dx,dy)||1,recoil=reaction.recoil*w/14.5;
     obj.root.position.x+=dx/length*recoil;obj.root.position.y-=dy/length*recoil;
   }
   const statusTint=status.tint?new T.Color(status.tint):null;
   for(const f of obj.flashMaterials||[]){
    const flash=reduced?0:reaction?.flash||0;
    if(f.color){f.material.color.copy(f.color);if(statusTint)f.material.color.lerp(statusTint,status.tintAmount);f.material.color.lerp(hitWhite,flash*.85);}
    if(f.opacity!==undefined){f.material.opacity=f.opacity*status.opacity*casualty.opacity;f.material.transparent=f.transparent||status.opacity<1||casualty.opacity<1;}
    if(f.emissive){f.material.emissive.copy(f.emissive).lerp(hitWhite,flash);f.material.emissiveIntensity=(f.intensity||0)+flash*.75;}
   }
  }
  this.board.classList.toggle('has-gate-model',this.objects.has('gate'));
  this.scene.updateMatrixWorld(true);this.batches?.update(this.objects);
  if(this.shadowContext)paintCastShadows(this.shadowContext,this.objects,w,h);
  this.renderer.render(this.scene,this.camera);
 }
 destroy(){this.dead=true;this.resize?.disconnect();this.batches?.destroy();for(const promise of this.cache.values())promise.then(obj=>{if(obj)dispose(obj);});for(const obj of this.objects.values())obj.flashMaterials?.forEach(f=>f.material.dispose());this.objects.clear();this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();this.shade.remove();}
}
export function cloneAnimatedModel(source){
 const clone=source.clone(true),original=[],copied=[];source.traverse(n=>original.push(n));clone.traverse(n=>copied.push(n));
 const bySource=new Map(original.map((n,i)=>[n,copied[i]]));
 for(let i=0;i<original.length;i++)if(original[i].isSkinnedMesh){
  const mesh=copied[i],skeleton=original[i].skeleton.clone();skeleton.bones=skeleton.bones.map(b=>bySource.get(b));
  mesh.bind(skeleton,original[i].bindMatrix.clone());
 }
 return clone;
}
export function animateModelParts(obj,progress,time,reduced=false){
 if(!obj.model)return;
 if(!obj.rig){obj.rig={ram:obj.model.getObjectByName('ram-striker'),arm:obj.model.getObjectByName('siege-arm'),wheels:[]};obj.model.traverse(n=>{if(n.name==='wheel')obj.rig.wheels.push(n);});}
 const p=Math.max(0,Math.min(1,progress)),windup=Math.min(1,p/.24),release=p>=.52?0:Math.sin(Math.max(0,Math.min(1,(p-.24)/.28))*Math.PI),settle=1-Math.max(0,Math.min(1,(p-.52)/.48));
 if(obj.rig.ram)obj.rig.ram.position.x=reduced?0:-windup*settle*.08+release*.25;
 if(obj.rig.arm)obj.rig.arm.rotation.z=reduced?0:-windup*settle*.18+release*.72;
 for(const wheel of obj.rig.wheels)wheel.rotation.z=reduced?0:time*4;
}
export function playModelClip(obj,kind,time){
 if(!obj.mixer||!obj.clips?.length)return;
 const patterns={stun:/stun|dizz|眩晕|混乱/i,cast:/cast|command|skill|施法|指挥/i,attack:/attack|strike|shoot|攻击|射击/i,move:/walk|run|move|行走|移动/i,idle:/idle|stand|待机/i};
 const clip=obj.clips.find(c=>patterns[kind].test(c.name))||obj.clips.find(c=>patterns.idle.test(c.name));if(!clip){obj.mixer.stopAllAction();obj.clip=null;return;}
 if(obj.clip!==clip){obj.mixer.stopAllAction();obj.mixer.clipAction(clip).reset().play();obj.clip=clip;}
 const seconds=['cast','attack'].includes(kind)?Math.min(.999,Math.max(0,time))*clip.duration:kind==='stun'?0:time;
 obj.mixer.setTime(seconds);
}
function dispose(obj){const geometries=new Set(),materials=new Set(),textures=new Set();obj.traverse(n=>{if(n.geometry)geometries.add(n.geometry);for(const m of n.material?(Array.isArray(n.material)?n.material:[n.material]):[]){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});geometries.forEach(x=>x.dispose());materials.forEach(x=>x.dispose());textures.forEach(x=>x.dispose());}
