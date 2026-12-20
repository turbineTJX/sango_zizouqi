const $=id=>document.getElementById(id);
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fields=['age','pitch','texture','pace','notes','near','battle','seed','take'];
let db,hero,source,acting,filter=0,bank=0,slots=[],chosen=0,blind=false,previousSlots=[],notice;
let playing=null,session=0;
const heard=new Set();
const voice=id=>db.voices.find(v=>v.id===id);
const group=v=>v.id==='design'?2:v.lang.startsWith('中文')?0:1;
const versions=id=>db.all.filter(r=>r.config.id===id);
const time=r=>new Date(r.created).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
const title=r=>voice(r.config.source).name+' · '+r.config.source+' · '+time(r);
const selected=r=>r.review?.result==='keep';
const isRevised=r=>r.review?.result==='revise';
function toast(msg){
 $('toast').textContent=msg;$('toast').hidden=false;clearTimeout(notice);
 notice=setTimeout(()=>$('toast').hidden=true,3600);
}
async function api(path,body){
 const response=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const data=await response.json();if(!response.ok)throw Error(data.error);return data;
}
function action(fn){return async e=>{try{await fn(e);}catch(err){toast(err.message);}};}
function tabs(id,index){[...$(id).children].forEach((b,i)=>{b.classList.toggle('selected',i===index);b.setAttribute('aria-pressed',i===index);});}
function renderRoster(){
 const search=$('search').value.trim().toLowerCase();
 const names=db.cast.filter(o=>{
  const list=versions(o.id);
  if(filter===1&&!list.length||filter===2&&!list.some(selected))return false;
  return [o.name,o.id,o.counterpart?.name,o.counterpart?.id,{'项籍':'项羽','武曌':'武则天','嬴政':'秦始皇','齐小白':'齐桓公'}[o.name]].filter(Boolean).some(s=>s.includes(search));
 });
 $('count').textContent=names.length+' 人';
 names.sort((a,b)=>Number(!!versions(b.id).length)-Number(!!versions(a.id).length));
 $('roster').innerHTML=names.map(o=>{
  const list=versions(o.id);
  return '<button class="person '+(hero.id===o.id?'selected':'')+'" data-id="'+o.id+'"><span class="monogram">'+o.name[0]+'</span>'+o.name+'<span class="grow"></span>'+(list.length?'<span class="tag">'+(list.some(selected)?'已选定':list.length+' 版')+'</span>':'<span class="mute">'+db.traits[o.personality]+'</span>')+'</button>';
 }).join('')||'<div class="empty">暂无匹配武将</div>';
}
function renderSources(){
 tabs('banks',bank);
 $('voices').innerHTML=db.voices.filter(v=>group(v)===bank).map(v=>'<button class="speaker '+(source===v.id?'selected':'')+'" data-id="'+v.id+'"><strong>'+v.name+'</strong><span>'+v.id+' · '+v.gender+'</span></button>').join('');
 $('seedBox').hidden=source!=='design';
 $('custom').hidden=source==='design';
 const v=voice(source);
 const shared=[...new Set(db.all.filter(r=>selected(r)&&r.config.source===source&&r.config.id!==hero.id&&source!=='design').map(r=>db.cast.find(o=>o.id===r.config.id).name))];
 $('voiceInfo').textContent=(source==='design'?'生成一份原创参考声音，供两句共用。改变声线编号可重新选声。':v.lang+'  /  '+v.tone+'  ·  两句分别使用表演指令')+(shared.length?'  ·  与'+shared.join('、')+'共用预设，需辨音':'');
}
function form(c){
 for(const k of fields)$(k).value=c[k];
 $('direction').value=c.battleDirection||'';$('custom').open=!!c.battleDirection;
 source=c.source;acting=c.acting;bank=group(voice(source));
 $('years').textContent=c.age+' 岁';tabs('acting',db.options.acting.indexOf(acting));renderSources();
}
function config(){
 const out={id:hero.id,source,acting,battleDirection:$('direction').value};
 for(const k of fields)out[k]=['age','seed','take'].includes(k)?Number($(k).value):$(k).value;
 return out;
}
function switchHero(id,preferred){
 stop();blind=false;hero=db.cast.find(o=>o.id===id);
 const history=versions(id);
 const first=history.find(r=>r.key===preferred)??history.find(selected)??history[0];
 slots=first?[first,history.find(r=>r.config.source!==first.config.source)??history.find(r=>r.key!==first.key)].filter(Boolean):[];
 chosen=0;
 $('seal').textContent=hero.name[0];$('heroName').textContent=hero.name;
 $('heroMeta').textContent=[hero.id.startsWith('s11-')?'血色衣冠':'三国',hero.sex?'女':'男',db.traits[hero.personality],hero.id].join('  ·  ');
 form((preferred&&first?.config)||db.drafts[id]||first?.config||hero.initial);
 renderRoster();renderAudition();jobStatus();
}
function stop(){
 session++;
 if(playing){playing.pause();playing.onended=null;playing=null;}
 document.querySelectorAll('.playing').forEach(b=>{b.classList.remove('playing');b.querySelector('.play').textContent='▶';});
}
async function listen(list){
 const current=list[0];const active=current?.classList.contains('playing');
 stop();if(!current||active&&list.length===1)return;
 const token=session;
 async function next(){
  if(session!==token||!list.length)return;
  const b=list.shift(),{scene,key}=b.dataset;
  const r=slots.find(row=>row.key===key),clip=r.clips.find(c=>c.scene===scene);
  const response=await fetch('/audio/'+key+'/'+scene+'.wav',{cache:'no-store'});
  if(!response.ok)throw Error('录音未通过文件校验');
  const data=await response.arrayBuffer();
  const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(sha!==clip.sha256)throw Error('版本校验不一致');
  if(session!==token)return;
  const url=URL.createObjectURL(new Blob([data],{type:'audio/wav'}));
  const a=playing=new Audio(url);
  a.onloadeddata=()=>URL.revokeObjectURL(url);
  b.classList.add('playing');b.querySelector('.play').textContent='Ⅱ';
  const bars=b.querySelectorAll('i');
  a.ontimeupdate=()=>bars.forEach((bar,i)=>bar.classList.toggle('played',i<bars.length*a.currentTime/a.duration));
  a.onended=()=>{
   if(session!==token)return;
   heard.add(sha);b.classList.remove('playing');b.querySelector('.play').textContent='▶';
   playing=null;next().catch(e=>toast(e.message));
  };
  try{await a.play();}catch{stop();URL.revokeObjectURL(url);throw Error('设备未能播放此段录音');}
 }
 await next();
}
function row(r,c){
 return '<button class="playrow" data-key="'+r.key+'" data-scene="'+c.scene+'"><span class="play">▶</span><div><div class="caption"><span>'+(blind?'试音 '+(c.scene==='near'?'1':'2'):c.scene==='near'?'近身':'战场')+'</span><span class="script">'+(blind?'':esc(c.text))+'</span><small>'+c.duration.toFixed(2)+' s'+(blind?'':' · '+c.db+' dB')+'</small></div><div class="wave">'+c.bins.map(n=>'<i style="height:'+n+'%"></i>').join('')+'</div></div></button>';
}
function reviewPane(){
 const r=slots[chosen];
 $('qa').hidden=!r||blind;
 if(!r)return;
 $('reviewTitle').textContent='版本 '+(chosen?'B':'A')+' · '+(selected(r)?'已选定':isRevised(r)?'待修':'待听审');
 $('checks').innerHTML=db.checks.map(s=>'<label><input type="checkbox" value="'+s+'" '+(r.review?.checks.includes(s)?'checked':'')+'>'+s+'</label>').join('');
 $('note').value=r.review?.note||'';$('clear').hidden=!r.review;
}
function renderAudition(){
 stop();
 const list=versions(hero.id);
 $('blind').disabled=slots.length<2;$('blind').textContent=blind?'揭晓声线':'盲听';
 $('slots').innerHTML=slots.map((r,i)=>'<div class="take '+(chosen===i?'chosen':'')+'"><div class="takeHead"><span class="badge">'+(i?'B':'A')+'</span>'+
  (blind?'<span class="grow">匿名录音</span>':'<select aria-label="选择版本 '+(i?'B':'A')+'" data-slot="'+i+'">'+list.map(o=>'<option value="'+o.key+'" '+(r.key===o.key?'selected':'')+'>'+esc(title(o))+'</option>').join('')+'</select>')+
  '<button data-pick="'+i+'" class="plain">'+(i===chosen?'✓ 当前版':'选这版')+'</button></div>'+r.clips.map(c=>row(r,c)).join('')+'</div>').join('')||'<div class="empty">还没有录音<br>选择声线后生成两段试音</div>';
 $('sequence').disabled=!slots.length;$('download').disabled=!slots.length||blind;
 $('full').disabled=!slots.length||blind;
 $('comparison').textContent=blind?'已随机打乱。听完可选中更喜欢的一版，再揭晓声线。':slots.length===2?(slots[0].clips.every((c,i)=>c.text===slots[1].clips[i].text)?'台词一致，可直接对比两版音色和演绎。':'两版台词不同，请留意文字对表演的影响。'):slots.length?'换一套声线或增加录次，再生成一版进行对比。':'';
 $('history').parentElement.hidden=blind;
 $('history').innerHTML=list.map(r=>'<button class="version" data-key="'+r.key+'"><b>'+voice(r.config.source).name+'</b><small>'+time(r)+' · 第 '+r.config.take+' 次</small><span class="grow"></span><span class="tag '+(isRevised(r)?'warn':'')+'">'+(selected(r)?'已选定':isRevised(r)?'待修':'待听审')+'</span></button>').join('')||'<span class="hint">完成的试音将自动保存在本机。</span>';
 reviewPane();
}
function jobStatus(){
 const running=db.job?.running;
 $('render').disabled=!!running;
 $('makePack').disabled=!!running;
 if(running)$('sheetInfo').textContent=db.job.status;
 $('render').textContent=running?'合成中…':'生成两段试音';
 $('status').textContent=running?db.cast.find(o=>o.id===db.job.id).name+' · '+db.job.status:db.job?.error||'相同配置会复用已有录音，增加录次可重新演绎。';
}
let polling=false;
async function poll(){
 if(polling)return;polling=true;
 try{
  while(db.job?.running){await new Promise(r=>setTimeout(r,1600));db.job=await api('job');jobStatus();}
  const job=db.job;
  db=await api('state');
  if(job&&!job.error){
   if(job.audition){
    if($('sheet').open&&sheetRecord.key===job.audition)await showSheet(sheetRecord);
    toast('候选包已生成，请逐句复听');return;
   }
   if(hero.id===job.id)switchHero(hero.id,job.key);else renderRoster();
   toast('试音已保存，可播放对比');
  }
  if(job?.error)$('sheetInfo').textContent=job.error;
 }finally{polling=false;}
}
async function review(result){
 const r=slots[chosen];
 if(result==='keep'&&!r.clips.every(c=>heard.has(c.sha256)))throw Error('请先完整听完当前版两句');
 await api('review',{key:r.key,result,checks:[...$('checks').querySelectorAll(':checked')].map(b=>b.value),note:$('note').value});
 db=await api('state');slots=slots.map(o=>db.all.find(r=>r.key===o.key));
 renderSources();renderRoster();renderAudition();toast(result==='keep'?'已选定这版声线，正式包仍需完整验收':'已更新听审记录');
}
function link(url,name){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
let sheetRecord,sheetData,pack,sample;
const readLines=()=>Object.fromEntries([...$('sheetRows').querySelectorAll('input')].map(e=>[e.dataset.id,e.value.trim()]));
const readDirections=()=>Object.fromEntries([...$('sheetRows').querySelectorAll('textarea')].filter(e=>e.value.trim()).map(e=>[e.dataset.id,e.value.trim()]));
function changed(){
 const lines=readLines(),directions=readDirections(),n=Object.values(lines).filter(Boolean).length;
 const modified=k=>lines[k]!==pack.lines[k]||directions[k]!==pack.directions?.[k];
 const stale=pack&&Object.keys(lines).some(modified);
 $('getPack').disabled=!pack||stale;
 $('sheetStatus').textContent='台词 '+n+' / 29 句'+(stale?' · 已修改，生成新版后可下载。':pack?' · 已生成。点击右侧播放，当前为待审核录音。':' · 请补全角色专属台词。');
 for(const b of $('sheetRows').querySelectorAll('button[data-play]'))b.disabled=modified(b.dataset.id);
}
function drawSheet(lines,directions={}){
 sample?.pause();
 $('sheetRows').innerHTML=sheetData.events.map(e=>{
  const c=pack?.clips.find(c=>c.eventKey===e.key);
  const locked=['start','acknowledge'].includes(e.key);
  const edit=locked||sheetRecord.config.source==='design'?'':'<button class="edit" data-edit="'+e.key+'">'+(directions[e.key]?'已调':'返修')+'</button><textarea hidden id="edit-'+e.key+'" data-id="'+e.key+'" maxlength="120" rows="2" placeholder="本句专用表演指令，留空恢复默认。改动只影响本句。">'+esc(directions[e.key]||'')+'</textarea>';
  return '<div class="scriptrow"><label for="txt-'+e.key+'">'+e.label+'</label><input maxlength="44" id="txt-'+e.key+'" data-id="'+e.key+'" value="'+esc(lines[e.key]||'')+'" '+(locked?'readonly':'')+'>'+(c?'<button data-play data-id="'+e.key+'">▶ '+c.duration.toFixed(2)+' s</button>':'<span></span>')+edit+'</div>';
 }).join('');
 changed();
}
async function showSheet(record){
 stop();sample?.pause();sheetRecord=record;
 sheetData=await api('sheet/'+record.key);
 pack=sheetData.packs[0];
 $('sheetTitle').textContent=hero.name+' · '+record.config.source+' / 29 句';
 $('packList').hidden=!pack;
 $('packList').innerHTML=sheetData.packs.map((p,i)=>'<option value="'+i+'">候选包 '+time(p)+' · '+p.key.slice(0,8)+'</option>').join('');
 $('sheetInfo').textContent='沿用这版试音的两条录音。候选包不覆盖游戏文件，需逐句复听和实机验收。';
 drawSheet(sheetData.lines,sheetData.directions);
 if(!$('sheet').open)$('sheet').showModal();
}
function sheetAction(fn){return async()=>{try{await fn({key:sheetRecord.key,lines:readLines(),directions:readDirections()});}catch(e){$('sheetInfo').textContent=e.message;}};}
async function init(){
 db=await api('state');
 $('env').textContent=db.engine.ready?'本地引擎就绪':'缺少 '+db.engine.missing.join('、');
 $('env').className=db.engine.ready?'':'off';
 for(const k of ['pitch','texture','pace'])$(k).innerHTML=db.options[k].map(s=>'<option>'+s+'</option>').join('');
 $('acting').innerHTML=db.options.acting.map(a=>'<button>'+a+'</button>').join('');
 $('age').oninput=()=>$('years').textContent=$('age').value+' 岁';
 $('search').oninput=renderRoster;
 $('roster').onclick=e=>{const b=e.target.closest('button');if(b)switchHero(b.dataset.id);};
 $('filters').onclick=e=>{if(e.target.tagName==='BUTTON'){filter=[...$('filters').children].indexOf(e.target);tabs('filters',filter);renderRoster();}};
 $('banks').onclick=e=>{if(e.target.tagName==='BUTTON'){bank=[...$('banks').children].indexOf(e.target);if(group(voice(source))!==bank){source=db.voices.find(v=>group(v)===bank).id;}renderSources();}};
 $('voices').onclick=e=>{const b=e.target.closest('button');if(b){source=b.dataset.id;renderSources();}};
 $('acting').onclick=e=>{if(e.target.tagName==='BUTTON'){acting=e.target.textContent;tabs('acting',db.options.acting.indexOf(acting));}};
 $('restore').onclick=()=>form(hero.initial);
 $('save').onclick=action(async()=>{const p=await api('draft',config());db.drafts[p.config.id]=p.config;toast('设置已保存在本机');});
 $('render').onclick=action(async()=>{db.job=await api('render',config());jobStatus();await poll();});
 $('slots').onclick=action(async e=>{
  const pick=e.target.closest('[data-pick]'),b=e.target.closest('.playrow');
  if(b)await listen([b]);
  if(pick){chosen=Number(pick.dataset.pick);if(!blind)form(slots[chosen].config);renderAudition();}
 });
 $('slots').onchange=e=>{
  const i=Number(e.target.dataset.slot),r=db.all.find(v=>v.key===e.target.value);
  if(slots[1-i]?.key===r.key)slots[1-i]=slots[i];
  slots[i]=r;chosen=i;form(r.config);renderAudition();
 };
 $('history').onclick=e=>{const b=e.target.closest('button');if(b)switchHero(hero.id,b.dataset.key);};
 $('blind').onclick=()=>{
  if(!blind){previousSlots=slots.slice();if(crypto.getRandomValues(new Uint8Array(1))[0]%2)slots.reverse();chosen=0;}
  else{const picked=slots[chosen];slots=previousSlots;chosen=slots.indexOf(picked);form(picked.config);}
  blind=!blind;renderAudition();
 };
 $('sequence').onclick=action(()=>playing?stop():listen([...document.querySelectorAll('.playrow')]));
 $('download').onclick=()=>{const r=slots[chosen];link('/pack/'+r.key+'.zip',hero.name+'-'+r.config.source+'-试音包.zip');};
 $('full').onclick=action(()=>showSheet(slots[chosen]));
 $('close').onclick=()=>$('sheet').close();$('sheet').onclose=()=>sample?.pause();
 $('packList').onchange=()=>{pack=sheetData.packs[Number($('packList').value)];drawSheet(pack.lines,pack.directions);};
 $('sheetRows').oninput=changed;
 $('sheetRows').onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.edit){
   const area=$('edit-'+b.dataset.edit);area.hidden=!area.hidden;
   if(!area.hidden)area.focus();
   b.textContent=!area.hidden?'收起':area.value.trim()?'已调':'返修';return;
  }
  sample?.pause();sample=new Audio('/candidate/'+pack.key+'/'+b.dataset.id+'.wav');
  try{await sample.play();}catch{$('sheetInfo').textContent='录音播放失败，需核对文件';}
 };
 $('saveSheet').onclick=sheetAction(async body=>{await api('sheet',{...body,saveOnly:true});$('sheetInfo').textContent='台词已保存在本机';});
 $('exportSheet').onclick=sheetAction(async body=>{
  const p=await api('sheet',body);
  const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
  link(url,hero.name+'-29句制作方案.json');setTimeout(()=>URL.revokeObjectURL(url),1500);
 });
 $('makePack').onclick=sheetAction(async body=>{db.job=await api('generate-pack',body);jobStatus();await poll();});
 $('getPack').onclick=()=>link('/candidate/'+pack.key+'/pack.zip',hero.name+'-29句候选包.zip');
 $('export').onclick=action(async()=>{
  const p=await api('draft',config());db.drafts[p.config.id]=p.config;
  const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
  link(url,hero.name+'-制作方案.json');setTimeout(()=>URL.revokeObjectURL(url),1500);
 });
 for(const k of ['keep','revise','clear'])$(k).onclick=action(()=>review(k));
 switchHero('person-371');if(db.job?.running)await poll();
}
init().catch(e=>toast(e.message));
