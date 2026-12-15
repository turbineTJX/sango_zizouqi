// Share one small, camera-independent rendering of the existing battle cavalry.
// No WebGL context per marker, per tick or per zoom.
const size=34,strides=8;
let frames;
async function mountedFrames(){
 const [T,{createTroopModel,animateTroopModel}]=await Promise.all([
  import('./vendor/three/three.module.js'),import('./art-troop-models.mjs')
 ]);
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 const pixels=size*4,strip=document.createElement('canvas');
 strip.width=pixels*(strides+1);strip.height=pixels;
 const ctx=strip.getContext('2d');
 let model;
 try{
  renderer.setSize(pixels,pixels,false);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.47,1.47,1.47,-1.47,.1,30);
  camera.position.set(0,5.6,10);camera.lookAt(0,1.13,0);
  const sun=new T.DirectionalLight(0xffebcc,3.1);
  sun.position.set(-4,7,3);
  model=createTroopModel('cavalry');
  const actor={model},rider=model.getObjectByName('member-0');
  for(const child of model.children)child.visible=child===rider;
  rider.userData.rest=[0,0,0];
  rider.getObjectByName('weapon').visible=false;
  scene.add(model,sun,new T.HemisphereLight(0xfff6e4,0xc5d5d4,2));
  for(let i=0;i<=strides;i++){
   // Take one complete gait cycle from the steady portion of the march.
   animateTroopModel(actor,{maxMembers:1,facing:1.29,moving:i>0,moveProgress:i ? .14+(i-1)/strides/1.5:0});
   renderer.render(scene,camera);
   ctx.drawImage(renderer.domElement,i*pixels,0);
  }
  const blob=await new Promise(resolve=>strip.toBlob(resolve));
  if(!blob||renderer.getContext().isContextLost())return null;
  const image=new Image();image.src=URL.createObjectURL(blob);
  await image.decode();
  return image.src;
 }finally{
  model?.traverse(node=>node.geometry?.dispose());
  renderer.dispose();renderer.forceContextLoss();
 }
}
export function prepareScoutFigures(svg){
 const images=svg.querySelectorAll('.scout-frames');
 if(!images.length)return;
 frames??=mountedFrames().catch(()=>null);
 frames.then(url=>{
  if(!url)return;
  for(const image of images)if(image.isConnected){
   image.style.backgroundImage='url('+url+')';
   image.closest('.scout-company')?.classList.add('mounted');
  }
 });
}

// A compact SVG fallback remains usable on maps without WebGL.
export function scoutMapFigure(facing=1){
 return `<g class="army-march-company scout-company" transform="scale(${facing} 1)"><rect class="army-company-hit" x="-17" y="-28" width="34" height="36"/><ellipse class="army-march-shadow" cx="0" cy="3" rx="12" ry="2.7"/>
 <foreignObject x="-17" y="-28" width="${size}" height="${size}" pointer-events="none"><div xmlns="http://www.w3.org/1999/xhtml" class="scout-frames"></div></foreignObject>
 <g class="scout-horse" transform="scale(.46)">
 <path class="scout-tail" d="M-17-14Q-29-19-26 1l-4 5q13-3 12-17"/>
 <g class="scout-leg scout-leg-far"><path d="m-12-8 1 10-7 7m24-18 9 8-2 10"/></g>
 <path class="scout-horse-body" d="M-19-14q7-8 25-3l9-17 9 3-2 12 6 4-2 5-10-2-5 9q-12 6-26-1Z"/>
 <path class="scout-mane" d="m8-17 7-19 6-1-3 7-5 18Z"/>
 <path class="scout-horse-body" d="m16-33 1-9 4 7 5-4-2 10"/>
 <circle class="scout-eye" cx="22" cy="-28" r="1"/>
 <path class="scout-bridle" d="m18-31 6 9-4 5M25-18 7-21"/>
 <g class="scout-leg scout-leg-near"><path d="m-14-5-3 8 4 6m20-15 3 9 8 6"/></g>
 <path class="scout-saddle" d="M-12-19H5l-1 12h-15Z"/>
 <g class="scout-rider"><path class="scout-cloak" d="M-6-34q-3 7-15 12l10 4 10-8Z"/>
 <path class="scout-rider-coat" d="m-5-35 8 1 5 13-14 2Z"/><path class="scout-rider-boot" d="m0-20-2 12 6 1"/>
 <path class="scout-arm" d="m1-31 8 7 8-1"/><circle class="army-face" cx="-1" cy="-40" r="4"/>
 <path class="scout-hood" d="M-6-39q-1-11 9-6l3 6-6-2Z"/>
 <path class="scout-bow" d="M-10-38q-12 9-6 20m6-20-6 20"/>
 </g></g></g>`;
}
