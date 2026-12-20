import {createHash,randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir,readFile,writeFile,rename,readdir,open,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {NAMED_VOICE_ROSTER,NAMED_VOICE_TAKES} from '../../officer-voice-roster.mjs';
import {OFFICER_CHARACTER_VOICES} from '../../officer-character-voices.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const tools=join(root,'.local','voice-tools');
export const home=join(root,'.local','voice-studio');
const python=join(tools,'qwen-venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
const digest=data=>createHash('sha256').update(data).digest('hex');
export const cast=NAMED_VOICE_ROSTER.filter(o=>!Object.hasOwn(OFFICER_CHARACTER_VOICES,o.id));
export const voices=[
 ['Dylan','清朗少年','男','中文 · 北京','清亮、爽直'],
 ['Uncle_Fu','沉稳老将','男','中文','厚重、醇和'],
 ['Eric','明快青年','男','中文 · 四川','活泼、微哑'],
 ['Vivian','明亮女将','女','中文','清脆、有锋芒'],
 ['Serena','温润女声','女','中文','柔和、亲切'],
 ['Ryan','有力男声','男','英语','律动、明快'],
 ['Aiden','明朗男声','男','英语','开阔、清晰'],
 ['Ono_Anna','轻盈女声','女','日语','活泼、轻巧'],
 ['Sohee','细腻女声','女','韩语','温暖、丰富'],
 ['design','原创声线','自定','中文','由描述生成']
].map(([id,name,gender,lang,tone])=>({id,name,gender,lang,tone}));
const directions={
 'person-371':[24,'明亮','清朗','利落','年轻有胆气，笑意藏在开头，行动快于解释。','这头一阵，交给我！','随我冲阵！'],
 'person-186':[61,'低沉','沙砾','稳健','久经战阵，气息扎实，话里有不服老的锋芒。','这阵，老夫来。','众将听令，向前！'],
 jia:[32,'中音','清朗','舒缓','思路敏捷，尾音略收，谋定后才开口。','此事，我有把握。','正是此刻，进兵！'],
 liao:[41,'中低','厚实','利落','威严沉着，起音扎实，断句分明。','末将领命。','全军听令，突阵！'],
 's11-424':[48,'中低','清亮','稳健','雍容笃定，停顿克制，语气自有决断。','此事，交给我吧。','听我号令，出战！'],
 's11-073':[39,'低沉','厚实','稳健','字句有分量，带着不容迟疑的决断。','此事，我自有主张。','诸军，进击！'],
 's11-660':[30,'中低','粗犷','迅疾','气息开阔，短促果敢，胸声有爆发力。','交给我便是！','破阵，随我来！'],
 's11-505':[37,'中音','清亮','利落','英气干练，咬字坚定，末字收得干净。','领命，这就动身。','列阵，迎敌！']
};
export const options={pitch:['低沉','中低','中音','明亮'],texture:['清朗','厚实','沙砾','粗犷','清亮','温润'],pace:['舒缓','稳健','利落','迅疾'],acting:['沉着','果决','激昂']};
export const traits=['','谨慎','冷静','刚胆','莽撞'];
export function defaults(id){
 const o=cast.find(c=>c.id===id);
 if(!o)throw Error('武将不在新增名册中');
 const [age,pitch,texture,pace,notes,near,battle]=directions[id]??[35,'中音',o.sex?'清亮':'厚实','稳健',traits[o.personality]+'，咬字清楚，情绪自然。','得令，我这就去。','诸位，随我进军！'];
 return {id,source:o.sex?(o.personality>=3?'Vivian':'Serena'):(age>=40?'Uncle_Fu':'Dylan'),age,pitch,texture,pace,acting:'激昂',notes,near,battle,seed:1,take:1};
}
function clean(value,limit){
 if(typeof value!=='string'||!value.trim()||value.length>limit||/[\u0000-\u001f\u007f]/.test(value))throw Error('请检查台词与角色描述的长度和内容');
 return value.trim();
}
export function plan(input){
 const c=defaults(input.id);
 c.source=input.source??'design';
 if(!voices.some(v=>v.id===c.source))throw Error('未知预设声音');
 for(const k of ['age','seed','take']){
  const v=input[k],age=k==='age';
  if(!Number.isInteger(v)||v<(age?18:1)||v>(age?85:9999))throw Error('年龄或版本编号无效');
  c[k]=v;
 }
 for(const [k,values] of Object.entries(options)){
  if(!values.includes(input[k]))throw Error('声线参数无效');
  c[k]=input[k];
 }
 for(const k of ['notes','near','battle'])c[k]=clean(input[k],k==='notes'?120:44);
 if(c.near===c.battle)throw Error('请为两种场景设置不同台词');
 const o=cast.find(s=>s.id===c.id);
 const acting={沉着:'声音沉着，句末有力',果决:'果决干练，动作字重读',激昂:'爆发式发令，一口气喊出，声音开阔有穿透力'}[c.acting];
 const design={version:1,text:'这件事，交给我来办。众将听令，随我出战！',
  instruct:`三国历史正剧原创人物。约${c.age}岁${o.sex?'女性':'男性'}，${c.pitch}音区，音色${c.texture}，节奏${c.pace}。${c.notes}地道自然的普通话，单人干声。开头在近前回答，随后转身向远处将士发令，${acting}。只说台词，不加旁白、音乐或环境声。`};
 // Only the synthetic reference determines the identity. New dialogue never changes it.
 const preset=c.source!=='design';
 if(preset)c.seed=1;
 const character='studio-'+c.id+'-'+c.seed;
 const identity=`原创古装人物，${c.age}岁${o.sex?'女性':'男性'}，${c.pitch}音区，音色${c.texture}，节奏${c.pace}。${c.notes}标准普通话，口语自然，吐字准确，不加儿化，不要环境声。`;
 const voice=digest(JSON.stringify(preset?[c.source,identity,c.acting]:[character,design])).slice(0,20);
 if(preset&&input.battleDirection?.trim())c.battleDirection=clean(input.battleDirection,120);
 const key=digest(JSON.stringify([c.id,voice,c.near,c.battle,c.take,...(c.battleDirection?[c.battleDirection]:[])])).slice(0,24);
 const clips=['near','battle'].map((scene,i)=>{
  const text=c[scene],event=i?'start':'acknowledge';
  const id='character-'+c.id+'-'+event;
  const ref=digest(JSON.stringify([voice,id,text,c.take,...(i&&c.battleDirection?[c.battleDirection]:[])])).slice(0,24);
  const instruct=preset?identity+(i?'面向数十步外的军阵，'+acting+'。一口气喊出这句军令，重音落在动作上，干脆收尾。':(o.id==='person-371'?'对近在身前的主公自然接话，有笑意但不笑出声，说完马上行动。':'面对近在身前的主公，自然回答，短促收尾，不喊叫。')):'';
  return {scene,text,id,ref,instruct:i&&c.battleDirection?c.battleDirection:instruct};
 });
 return {format:'sango.voice/1',key,voice,config:c,character,design:preset?undefined:design,clips};
}
export function readiness(source){
 const missing=[];
 if(!existsSync(python))missing.push('Qwen Python');
 for(const kind of source?(source==='design'?['VoiceDesign','Base']:['CustomVoice']):['VoiceDesign','Base','CustomVoice']){
  const path=join(tools,'models','Qwen3-TTS-12Hz-1.7B-'+kind);
  if(!['model.safetensors','speech_tokenizer/model.safetensors','config.json'].every(f=>existsSync(join(path,f))))missing.push(kind);
 }
 return {ready:!missing.length,missing};
}
export async function saveJSON(path,value){
 await mkdir(resolve(path,'..'),{recursive:true});
 const tmp=path+'.'+randomUUID()+'.tmp';
 await writeFile(tmp,JSON.stringify(value,null,2));
 await rename(tmp,path);
}
export const readJSON=async path=>JSON.parse(await readFile(path,'utf8'));
export const recordsPath=join(home,'records');
export const packsPath=join(home,'packs');
export const eventLabels={start:'开战',tactic:'战法',order:'下令',heal:'救护',rout:'溃退',retreat:'撤军',victory:'取胜',defeat:'战败',draw:'平局',acknowledge:'领命',march:'行军',complete:'复命',discovered:'发现人才',recruit:'加入',scout:'侦察'};
export const events=NAMED_VOICE_TAKES.map(key=>{
 const event=key.replace(/^ruler-/,'').replace(/-(alt|rare)$/,'');
 const label=(key.startsWith('ruler-')?'君主 · ':'')+eventLabels[event]+(key.endsWith('-alt')?' · 变体':key.endsWith('-rare')?' · 彩蛋':'');
 return {key,event,label};
});
export function dialogue(p){
 const lines=p.config.id==='person-371'?{
  tactic:'趁现在，破开敌阵！',order:'都看我的号令！',heal:'先救人，再整队！',rout:'莫乱，往我这里靠！',
  retreat:'随我退，别掉队！',victory:'痛快！这一仗打得好！',defeat:'这一阵，算我输了。',draw:'今日胜负未分，收兵！',
  march:'弟兄们，走！',complete:'办妥了，比预想的还快。',discovered:'主公，我寻着一位好人才。',recruit:'好！往后，咱们并肩作战。',scout:'前头的动静，我已探明。',
  'ruler-acknowledge':'就这么办，即刻动身。','ruler-complete':'干得漂亮，辛苦了！','ruler-discovered':'有这样的贤才？我亲自去请！','ruler-scout':'把军报拿来，一起看。',
  'acknowledge-alt':'领命！我先走一步。','ruler-acknowledge-alt':'这事我来定，照办！','complete-alt':'一切顺当，请主公过目。','ruler-complete-alt':'好，这回记你一功。','start-alt':'弟兄们，抢个先手！','tactic-alt':'就这一下，出手！',
  'acknowledge-rare':'哈哈，正合我意！','ruler-acknowledge-rare':'再商量下去，马都等急了。','start-rare':'想追上我，可得快些！','tactic-rare':'看好，只此一招！'
 }:{};
 return {...lines,acknowledge:p.config.near,start:p.config.battle};
}
export function packPlan(config,lines,changes={}){
 const audition=plan(config);
 if(!lines||Object.keys(lines).length!==events.length)throw Error('需要完整的 29 句台词');
 const directions={};
 for(const [key,instruction] of Object.entries(changes)){
  if(!events.some(e=>e.key===key)||['start','acknowledge'].includes(key)||audition.config.source==='design')throw Error('不支持该单句返修，请调整试音');
  if(instruction)directions[key]=clean(instruction,120);
 }
 const clips=events.map(({key,event,label})=>{
  const text=clean(lines[key],44);
  if(key==='start'||key==='acknowledge'){
   const c=audition.clips[key==='start'?1:0];
   if(text!==c.text)throw Error('两句试音必须与选中的版本一致');
   return {...c,eventKey:key};
  }
  const field=['tactic','order','rout','retreat','heal','march'].includes(event);
  const id='character-'+config.id+'-'+key;
  const role=key.startsWith('ruler-')?'你是君主，正对部属说话。':'';
  const mood={victory:'胜利后喜悦振奋。',defeat:'败阵后压住不甘。',draw:'打成平局，收敛情绪。',heal:'急切中带着关心。',rout:'急迫但不能惊慌。',retreat:'紧张且果断。'}[event]||'';
  const delivery=field?'面向远处士兵喊出短促、有穿透力的号令。':'当面自然交谈，吐字清楚，干净收尾。';
  const base=audition.clips[0].instruct.split('对近在身前')[0].split('面对近在身前')[0];
  const instruct=audition.config.source==='design'?'':directions[key]||base+role+mood+delivery+'场景为'+label+'。只说台词。';
  const ref=digest(JSON.stringify([audition.voice,id,text,instruct,config.take])).slice(0,24);
  return {id,ref,eventKey:key,text,scene:field?'battle':'near',instruct};
 });
 if(new Set(clips.map(c=>c.text.replace(/[\s，。！？、…,.!?]/g,''))).size!==29)throw Error('存在重复台词，请逐句检查');
 const key=digest(JSON.stringify([audition.key,clips])).slice(0,24);
 return {...audition,key,format:'sango.pack/1',audition:audition.key,clips,directions,lines:Object.fromEntries(clips.map(c=>[c.eventKey,c.text]))};
}
export async function records(){
 if(!existsSync(recordsPath))return [];
 const rows=[];
 for(const name of await readdir(recordsPath)){
  if(!/^[a-f0-9]{24}\.json$/.test(name))continue;
  const r=await readJSON(join(recordsPath,name));
  if(plan(r.config).key+'.json'===name)rows.push(r);
 }
 return rows.sort((a,b)=>b.created-a.created);
}
export function audioPath(ref){
 if(!/^[a-f0-9]{24}$/.test(ref))throw Error('无效录音编号');
 return join(home,'clips',ref+'.wav');
}
export function inspectWav(wav){
 if(wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE'||wav.readUInt32LE(4)+8!==wav.length)throw Error('音频头或长度错误');
 let pcm,format=false;
 for(let n=12;n+8<=wav.length;){
  const kind=wav.toString('ascii',n,n+4),size=wav.readUInt32LE(n+4);n+=8;
  if(n+size>wav.length)throw Error('录音数据不完整');
  if(kind==='fmt '&&size>=16)format=wav.readUInt16LE(n)===1&&wav.readUInt16LE(n+2)===1&&wav.readUInt32LE(n+4)===24000&&wav.readUInt16LE(n+14)===16;
  if(kind==='data')pcm=wav.subarray(n,n+size);
  n+=size+size%2;
 }
 if(!format||!pcm||pcm.length%2||pcm.length<4800||pcm.length>576000||wav.length>=580000)throw Error('需 24kHz 单声道 16 位 PCM，时长 0.1 至 12 秒');
 const bins=Array(112).fill(0);
 let peak=0,first=-1,last=0,clipped=0;
 for(let i=0;i<pcm.length;i+=2){
  const v=Math.abs(pcm.readInt16LE(i));
  if(v>100){if(first<0)first=i;last=i;}
  if(v>=32767)clipped++;
  peak=Math.max(peak,v);
  const j=Math.floor(i*bins.length/pcm.length);bins[j]=Math.max(bins[j],v);
 }
 if(peak<650)throw Error('近似静音');
 const tail=Math.round((pcm.length-last-2)/48),head=Math.round(first/48);
 return {duration:pcm.length/48000,head,tail,clipped,db:Math.round(200*Math.log10(peak/32768))/10,
  bins:bins.map(v=>Math.round(100*Math.sqrt(v/peak))),sha256:digest(wav)};
}
export async function verifiedAudio(clip){
 const wav=await readFile(audioPath(clip.ref));
 if(digest(wav)!==clip.sha256)throw Error('录音校验失败，请重新生成');
 return wav;
}
async function acquire(){
 const file=join(home,'render.lock');
 try{
  const h=await open(file,'wx');await h.writeFile(String(process.pid));await h.close();
 }catch(err){
  if(err.code!=='EEXIST')throw err;
  const pid=Number(await readFile(file,'utf8'));
  if(pid>0)try{process.kill(pid,0);}catch(e){
   if(e.code==='ESRCH'){await unlink(file);return acquire();}
  }
  throw Error('已有其他声线任务正在使用显卡');
 }
 return ()=>unlink(file);
}
export async function render(config,progress=console.log,lines=null,directions={}){
 const p=lines?packPlan(config,lines,directions):plan(config),path=join(lines?packsPath:recordsPath,p.key+'.json');
 await mkdir(join(home,'clips'),{recursive:true});
 const unlock=await acquire();
 try{
  if(existsSync(path)){
   const old=await readJSON(path);
   if(old.key===p.key&&old.clips?.length===p.clips.length&&old.clips.every((c,i)=>
    c.id===p.clips[i].id&&c.text===p.clips[i].text&&c.instruct===p.clips[i].instruct&&c.ref===p.clips[i].ref)){
    try{await Promise.all(old.clips.map(verifiedAudio));return old;}catch{}
   }
  }
  const env=readiness(p.config.source);
  if(!env.ready)throw Error('缺少离线依赖：'+env.missing.join('、'));
  const custom=p.config.source!=='design';
  const jobs=p.clips.map(c=>({id:c.ref,source:audioPath(c.ref),text:c.text,instruct:c.instruct,
   ...custom?{speaker:p.config.source}:{character:p.character,design:p.design,speaker:p.character}}));
  const jobfile=join(home,'jobs',p.key+'.json');
  await saveJSON(jobfile,jobs);
  let finished=0;
  await new Promise((ok,fail)=>{
   const proc=spawn(python,[join(root,'scripts/render-qwen-officer-voices.py'),jobfile],{cwd:root,windowsHide:true,
    env:{...process.env,SANGO_QWEN_LOCAL:'1',SANGO_QWEN_BATCH:'1',HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',PYTHONUTF8:'1',PYTHONUNBUFFERED:'1'},stdio:['ignore','pipe','pipe']});
   let error='';
   proc.stderr.on('data',chunk=>{error=(error+chunk).slice(-2300);});
   proc.stdout.on('data',chunk=>{
    const s=String(chunk);
    if(s.includes('Loading local VoiceDesign'))progress('正在设计原创声线');
    if(s.includes('Loading local CustomVoice'))progress('正在加载预设声线');
    if(s.includes('Loading local Base'))progress('正在载入角色声音');
    if(s.includes('Rendered locally')){
     finished+=(s.match(/Rendered locally/g)||[]).length;
     progress(lines?'已新录 '+finished+' 句，已有录音自动复用':s.includes(jobs[0].id)?'近身应答已完成，正在生成军令':'正在校验两段录音');
    }
   });
   proc.on('error',fail);proc.on('close',code=>{
    if(code===0)return ok();
    if(error.includes('out of memory'))return fail(Error('显存不足，请关闭占用显卡的程序再试'));
    fail(Error('离线合成失败，'+(error.trim().split('\n').at(-1)||'请检查显卡和模型').slice(0,220)));
   });
  });
  const clips=[];
  for(const c of p.clips){
   const file=audioPath(c.ref),receipt=await readJSON(file.slice(0,-4)+'.json');
   const metrics=inspectWav(await readFile(file));
   if(metrics.sha256!==receipt.sha256||receipt.settings.text!==c.text||receipt.settings.instruct!==c.instruct||
      (custom?receipt.settings.speaker!==p.config.source:!receipt.referenceSha256))throw Error('合成回执与文件不匹配');
   clips.push({...c,...metrics,reference:custom?p.config.source:receipt.referenceSha256});
  }
  if(new Set(clips.map(c=>c.reference)).size!==1||new Set(clips.map(c=>c.sha256)).size!==clips.length)throw Error('角色参考不一致或录音重复');
  const record={...p,clips,created:Date.now()};
  await saveJSON(path,record);return record;
 }finally{await unlock();}
}
