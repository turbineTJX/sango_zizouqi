import {createServer} from 'node:http';
import {readFile,mkdir,appendFile,readdir,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {cast,voices,options,traits,defaults,plan,readiness,home,render,records,readJSON,saveJSON,verifiedAudio} from './engine.mjs';
import {createPackage} from './zip.mjs';
import {events,packPlan,packsPath,dialogue} from './engine.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const staticFiles={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/app.css':['app.css','text/css']};
const localJSON=async (file,defaultValue={})=>existsSync(file)?readJSON(file):defaultValue;
const reviewFile=join(home,'reviews.json');
const draftFile=join(home,'drafts.json');
export const checks=['字音准确','同人一致','近声自然','军令有力','人物易辨'];
export function assessment(record,body){
 if(!['keep','revise','clear'].includes(body.result))throw Error('未知操作');
 if(!Array.isArray(body.checks)||!body.checks.every(s=>checks.includes(s)))throw Error('核对项无效');
 if(body.result==='keep'&&(!checks.every(s=>body.checks.includes(s))||record.clips.some(c=>c.clipped)))throw Error('请先完成两段实听与全部核对，削波录音需重录');
 return {result:body.result,checks:[...new Set(body.checks)],note:String(body.note??'').slice(0,200),updated:Date.now(),
  hashes:record.clips.map(c=>c.sha256)};
}
export function workbench(){
 let job=null,writing=false;
 return createServer(async(req,res)=>{
  const addr='127.0.0.1:'+res.socket.localPort;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');
  const send=(status,data,type='application/json; charset=utf-8')=>{
   res.writeHead(status,{'Content-Type':type});res.end(Buffer.isBuffer(data)?data:JSON.stringify(data));
  };
  if(req.headers.host!==addr||req.headers.origin&&req.headers.origin!=='http://'+addr)return send(403,{error:'仅允许本机页面访问'});
  try{
   const url=new URL(req.url,'http://'+addr),path=url.pathname;
   if(req.method==='GET'){
    if(Object.hasOwn(staticFiles,path)){
     const [file,mime]=staticFiles[path];return send(200,await readFile(join(here,file)),mime+'; charset=utf-8');
    }
    if(path==='/api/job')return send(200,job);
    const sheet=path.match(/^\/api\/sheet\/([a-f0-9]{24})$/);
    if(sheet){
     const r=(await records()).find(o=>o.key===sheet[1]);
     if(!r)throw Error('请先选择一版试音');
     const packs=[];
     for(const name of existsSync(packsPath)?await readdir(packsPath):[]){
      if(!/^[0-9a-f]{24}\.json$/.test(name))continue;
      const p=await readJSON(join(packsPath,name));
      if(p.audition===r.key)packs.push(p);
     }
     packs.sort((a,b)=>b.created-a.created);
     const draft=await localJSON(join(home,'sheets',r.key+'.json'),packs[0]||{lines:dialogue(r)});
     return send(200,{events,lines:draft.lines||draft,directions:draft.directions||{},packs});
    }
    const full=path.match(/^\/candidate\/([a-f0-9]{24})\/(pack\.zip|[a-z-]+\.wav)$/);
    if(full){
     const r=await readJSON(join(packsPath,full[1]+'.json'));
     if(full[2]==='pack.zip'){
      const bytes=await createPackage(r);
      res.setHeader('Content-Disposition','attachment; filename="candidate-'+r.config.id+'-'+r.key.slice(0,8)+'.zip"');
      return send(200,bytes,'application/zip');
     }
     const clip=r.clips.find(c=>c.eventKey+'.wav'===full[2]);
     if(!clip)throw Error('找不到这条录音');
     return send(200,await verifiedAudio(clip),'audio/wav');
    }
    if(path==='/api/state'){
     const all=await records(),reviews=await localJSON(reviewFile);
     for(const r of all){
      const v=reviews[r.key];
      if(v&&r.clips.every((clip,i)=>clip.sha256===v.hashes[i]))r.review=v;
     }
     return send(200,{cast:cast.map(o=>({...o,initial:defaults(o.id)})),voices,options,traits,checks,engine:readiness(),drafts:await localJSON(draftFile),all,job});
    }
    const archive=path.match(/^\/pack\/([a-f0-9]{24})\.zip$/);
    if(archive){
     const r=(await records()).find(v=>v.key===archive[1]);
     if(!r)return send(404,{error:'未找到这版录音'});
     const bytes=await createPackage(r);
     res.setHeader('Content-Disposition','attachment; filename="audition-'+r.config.id+'-'+r.key.slice(0,8)+'.zip"');
     return send(200,bytes,'application/zip');
    }
    const route=path.match(/^\/audio\/([a-f0-9]{24})\/(near|battle)\.wav$/);
    if(route){
     const r=(await records()).find(o=>o.key===route[1]),clip=r?.clips.find(c=>c.scene===route[2]);
     if(!clip)return send(404,{error:'找不到录音'});
     return send(200,await verifiedAudio(clip),'audio/wav');
    }
   }
   if(req.method!=='POST'||!['/api/render','/api/draft','/api/review','/api/sheet','/api/generate-pack'].includes(path))return send(404,{error:'未找到'});
   if(req.headers['content-type']!=='application/json'||req.headers.origin!=='http://'+addr)return send(403,{error:'来源无效'});
   let raw='';
   req.setEncoding('utf8');
   for await(const part of req){raw+=part;if(raw.length>8192)throw Error('数据过长');}
   const body=JSON.parse(raw);
   if(writing)return send(409,{error:'正在保存，请稍后重试'});
   writing=true;
   try{
    if(path==='/api/review'){
     const all=await records(),r=all.find(v=>v.key===body.key);
     if(!r)throw Error('录音不存在');
     const reviews=await localJSON(reviewFile);
     if(body.result==='clear')delete reviews[r.key];
     else{
      const next=assessment(r,body);
      if(next.result==='keep'){
       await Promise.all(r.clips.map(verifiedAudio));
       for(const v of all)if(v.config.id===r.config.id&&reviews[v.key]?.result==='keep')delete reviews[v.key];
      }
      reviews[r.key]=next;
     }
     await saveJSON(reviewFile,reviews);return send(200,{ok:true});
    }
    const sheet=path==='/api/sheet'||path==='/api/generate-pack';
    let p;
    if(sheet){
     const r=(await records()).find(v=>v.key===body.key);
     if(!r)throw Error('请先选择一版试音');
     const lines=Object.fromEntries(events.map(({key})=>[key,String(body.lines[key]??'').slice(0,44)]));
     const directions=Object.fromEntries(events.filter(o=>body.directions?.[o.key]).map(o=>[o.key,String(body.directions[o.key]).trim().slice(0,120)]));
     await saveJSON(join(home,'sheets',body.key+'.json'),{lines,directions});
     if(path==='/api/sheet'&&body.saveOnly)return send(200,{ok:true});
     p=packPlan(r.config,lines,directions);
     if(path==='/api/sheet')return send(200,p);
    }else{
     p=plan(body);
     const drafts=await localJSON(draftFile);drafts[p.config.id]=p.config;await saveJSON(draftFile,drafts);
     if(path==='/api/draft')return send(200,p);
    }
    if(job?.running)return send(409,{error:'请等当前声线生成完成'});
    job={key:p.key,audition:p.audition,id:p.config.id,running:true,status:'正在加载模型'};
    render(p.config,s=>{job.status=s;},p.lines,p.directions).then(()=>{job.status=sheet?'候选包已生成':'两段录音已就绪';},err=>{
     job.error=err.message;
    }).finally(()=>{job.running=false;});
    return send(202,job);
   }finally{writing=false;}
  }catch(e){send(400,{error:e.message});}
 });
}
export async function runBatch(file){
 const input=await readJSON(file);
 const rows=(Array.isArray(input)?input:[input]);
 if(!rows.length||rows.length>88)throw Error('每次提交 1 至 88 份方案');
 const plans=rows.map(r=>{
  const p=r.format==='sango.pack/1'?packPlan(r.config,r.lines,r.directions):plan(r.config);
  if(r.format!==p.format||r.key!==p.key)throw Error('方案版本或内容已改变，请重新导出');
  return p;
 });
 if(new Set(plans.map(p=>p.key)).size!==plans.length)throw Error('批次内包含相同方案');
 for(const p of plans){
  const env=readiness(p.config.source);
  if(!env.ready)throw Error('缺少离线制作环境：'+env.missing.join('、'));
 }
 await mkdir(home,{recursive:true});
 for(const p of plans){
  const result=await render(p.config,console.log,p.lines,p.directions);
  if(p.lines){
   const bytes=await createPackage(result);
   await writeFile(join(packsPath,p.key+'.zip'),bytes);
  }
  const receipt={id:p.config.id,key:p.key,voice:p.voice,status:'待听审',clips:result.clips.map(c=>({id:c.id,sha256:c.sha256,duration:c.duration,clipped:c.clipped}))};
  await appendFile(join(home,'batch.jsonl'),JSON.stringify(receipt)+'\n');
  console.log(JSON.stringify(receipt));
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args[0]==='--run'){
  try{await runBatch(args[1]);}catch(e){console.error(e.message);process.exitCode=1;}
 }else if(args[0]==='--check'){
  const status=readiness();console.log(JSON.stringify(status));if(!status.ready)process.exitCode=1;
 }else{
  const port=4398,link='http://127.0.0.1:'+port+'/';
  function show(){
   console.log(link);
   if(args.includes('--open')&&process.platform==='win32')spawn('rundll32.exe',['url.dll,FileProtocolHandler',link],{detached:true,stdio:'ignore',windowsHide:true}).unref();
  }
  const app=workbench();
  app.on('error',async e=>{
   if(e.code==='EADDRINUSE'){
    try{const r=await fetch(link+'api/state',{redirect:'error'});if((await r.json()).cast?.length===cast.length)return show();}catch{}
   }
   console.error('工作台无法启动',e.message);process.exitCode=1;
  });
  app.listen(port,'127.0.0.1',show);
 }
}
