// Run from the repo root. Geometry and WebGL live in the build only.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import sharp from 'sharp';
import {MAP_FIGURES,MARCH_FRAMES} from '../map-figure-layout.mjs';

const preview=process.argv.includes('--preview'),dir=preview?'outputs/map-figures':'assets/map/figures';
const catalog=JSON.parse(await readFile('assets/manifest.json','utf8'));
const bundle=await build({stdin:{contents:`import * as T from './vendor/three/three.module.js';
 import {mapFigure} from './scripts/map-figure-models.mjs';
 globalThis.T=T;globalThis.mapFigure=mapFigure;`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'});
await mkdir(dir,{recursive:true});
const entries={};
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage();
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 await page.evaluate(()=>{
  const T=globalThis.T;
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffebcf,3.55);
  sun.position.set(3,6,4);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-3.6,right:3.6,top:4,bottom:-3.2,near:.1,far:20});
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0002;sun.shadow.normalBias=.009;
  const rim=new T.DirectionalLight(0xffe2aa,4.3);rim.position.set(-4,3,-4);
  scene.add(sun,rim,new T.HemisphereLight(0xfff8e8,0xa59db2,1.17));
  const metal=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.58,metalness:.14});
  const mask=new T.ShaderMaterial({side:T.DoubleSide,
   vertexShader:'attribute float dye; varying float vDye; void main(){ vDye=dye;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
   fragmentShader:'varying float vDye;void main(){gl_FragColor=vec4(1.,1.,1.,vDye);}'});
  globalThis.renderFigure=({kind,w,h,frames})=>{
   const water=kind==='ship'||kind==='boat';
   const width=kind==='army'?5.34:water?4.18:3.44,height=width*h/w;
   const camera=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,.1,35);
   const target=new T.Vector3(0,kind==='army'?1.72:kind==='transport'?1:water?1.06:1.25,0);
   camera.position.copy(target).add(new T.Vector3(kind==='army'?4.3:3.6,3.92,10));camera.lookAt(target);
   renderer.setSize(w,h,false);
   const sheet=globalThis.document.createElement('canvas');sheet.width=w*frames.length;sheet.height=h*2;
   const ctx=sheet.getContext('2d',{willReadFrequently:true});
   for(const [i,frame]of frames.entries()){
    const model=globalThis.mapFigure(kind,frame);
    model.traverse(m=>{
     if(!m.geometry)return;
     m.material=metal;
     const c=m.geometry.attributes.color,dye=new Float32Array(c.count);
     for(let j=0;j<c.count;j++)if(c.getX(j)===0&&c.getZ(j)===0&&c.getY(j)>0){
      dye[j]=1;
      const g=c.getY(j)*.25;c.setXYZ(j,g,g,g);
     }
     m.geometry.setAttribute('dye',new T.BufferAttribute(dye,1));
    });
    scene.add(model);renderer.render(scene,camera);ctx.drawImage(renderer.domElement,w*i,0);
    // A second depth-tested pass isolates only visible cloth, even behind
    // the reins, shield bosses, banner embroidery or overlapping guards.
    scene.overrideMaterial=mask;renderer.render(scene,camera);ctx.drawImage(renderer.domElement,w*i,h);
    scene.overrideMaterial=null;
    scene.remove(model);model.traverse(m=>m.geometry?.dispose());
   }
   const lit=ctx.getImageData(0,0,sheet.width,h),cloth=ctx.getImageData(0,h,sheet.width,h);
   for(let i=0;i<lit.data.length;i+=4){
    const x=i/4%w,y=Math.floor(i/4/sheet.width);
    if(lit.data[i+3]>90&&(x===0||y===0||x===w-1||y===h-1))throw Error(kind+' crosses a frame edge');
    const light=lit.data[i]/255;
    cloth.data[i+3]*=.94*4*light*(1-light);
   }
   ctx.putImageData(cloth,0,h);
   return sheet.toDataURL().split(',')[1];
  };
 });
 for(const [kind,{width,height}]of Object.entries(MAP_FIGURES)){
  const scale=preview?10:8,w=width*scale,h=height*scale;
  const frames=preview?[-1,.125,.3125]:[...Array.from({length:MARCH_FRAMES},(_,i)=>i/MARCH_FRAMES),-1];
  const bytes=Buffer.from(await page.evaluate(input=>globalThis.renderFigure(input),{kind,w,h,frames}),'base64');
  if(preview){
   await sharp(bytes).extract({left:0,top:0,width:w*frames.length,height:h}).flatten({background:'#b6b995'}).png().toFile(dir+'/'+kind+'.png');
   continue;
  }
  const webp=await sharp(bytes).resize(w/2*frames.length,h).webp({quality:94,alphaQuality:95,smartSubsample:true}).toBuffer();
  const hash=createHash('sha256').update(webp).digest('hex').slice(0,16);
  const path=dir+'/'+kind+'-'+hash+'.webp';
  await writeFile(path,webp);entries[kind]='./'+path;
  console.log(path,webp.length);
 }
}finally{await browser.close();}
if(!preview){
 catalog.mapFigures=entries;
 const revision=createHash('sha256').update(JSON.stringify(entries)).digest('hex').slice(0,12);
 catalog.revision=catalog.revision.replace(/-figures-[a-f0-9]+/,'')+'-figures-'+revision;
 await writeFile('assets/manifest.json',JSON.stringify(catalog,null,2)+'\n');
}
