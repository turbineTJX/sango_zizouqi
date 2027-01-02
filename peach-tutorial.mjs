import {createPeachDrill} from './peach-battle.mjs';
import {withOfficerLibrary} from './officer-catalog.mjs';

const chapters=['平原内政','识将配兵','同阵羁绊','讨黄巾'];
const priorities=[['commerce','商业','优先派人经商'],['agriculture','农业','优先派人务农'],['military','军务','优先派人治军']];
const resources=[['gold','金'],['grain','粮'],['manpower','预备兵']];
const signed=value=>(value>0?'+':'')+value.toLocaleString('zh-CN');

// All strategic state lives in its own worker. Only the battle instance is
// handed to the game, and only once, after the player leaves the muster.
export function createPeachTutorial({render,esc,enterBattle,leave}){
 let chapter,drill,worker,town,previous,busy,error,chosen,matched,mistake;
 const fresh=()=>withOfficerLibrary(undefined,createPeachDrill);
 const button=(name,text,primary=false,extra='')=>`<button type="button" data-action="peach-${name}" class="button ${primary?'primary':'secondary'}" ${primary?'data-peach-target':''} ${extra}>${text}</button>`;
 function stopWorker(){worker?.terminate();worker=null;}
 function send(action,key){
  if(busy||!worker)return;
  busy=true;worker.postMessage({action,key});
 }
 function resetTown(){
  stopWorker();town=null;chosen=false;error=null;busy=false;
  const fail=message=>{stopWorker();error=message;busy=false;render();};
  try{
   const current=worker=new Worker(new URL('./campaign-worker.mjs',import.meta.url),{type:'module'});
   current.onerror=()=>{if(current===worker)fail('内政载入失败');};
   current.onmessage=({data})=>{
    if(current!==worker)return;
    if(data.error)return fail(data.error);
    busy=false;town=data;
    if(!chapter)render();
   };
   current.postMessage({runtimeData:globalThis[Symbol.for('sango.runtime-data')]});
   send('snapshot');
  }catch{fail('内政载入失败');}
 }
 function start(){
  chapter=0;previous=null;matched=0;mistake='';drill=fresh();resetTown();
 }
 function stop(){stopWorker();drill=null;town=null;}
 function portrait(u){
  return `<span class="peach-face" data-art-portrait="${esc(u.id)}" data-art-scene="detail"><span>${esc(u.name)}</span></span>`;
 }
 function lineUp(status){
  return `<div class="peach-line">${drill.officers.map((u,i)=>`<div>${portrait(u)}<strong>${u.name}</strong>${status(u,i)}</div>`).join('')}</div>`;
 }
 function lesson(art,heading,body,actions){
  return `<div class="peach-scene">${art}<section class="peach-orders" aria-live="polite"><h2>${heading}</h2>${body}<div class="peach-actions" ${chapter===1&&drill.officers[matched]&&!mistake?'data-peach-target':''}>${actions}</div></section></div>`;
 }
 function affairs(){
  const army=lineUp(u=>{
   const office=town?.people.find(p=>p.id===u.id);
   if(!office)return '';
   const effect=office.reinforced>0?'补兵 +'+office.reinforced+'，现役 '+office.troops:
    office.detail.split('：')[1]?.split(/[；。（]/)[0]||'';
   return '<small>'+esc(office.label)+(office.result?' · '+esc(office.result):'')+'</small>'+
    (town.advanced?'<b>支出 '+office.spent+' 金</b><small>'+esc(effect)+'</small>':'');
  });
  if(error)return lesson(army,esc(error),'',button('reset','重试',true)+button('next','跳过内政'));
  if(!town)return lesson(army,'正在进入平原…','',button('next','跳过内政'));
  if(!town.appointed){
   const choices=priorities.map(([key,name,hint])=>button('priority',`<strong>${name}</strong><small>${hint}</small>`,false,`data-key="${key}" aria-pressed="${chosen&&town.priority===key}"`)).join('');
   return lesson(army,previous?`调整内政重心`:'平原内政重心',`<p>府库 ${resources.map(([key,label])=>label+' '+town.stocks[key].toLocaleString('zh-CN')).join(' · ')}</p><p>重心决定派人顺序。三项事务同时进行，收益可能在后几旬到账。</p><div class="peach-options" ${chosen?'':'data-peach-target'}>${choices}</div>`,
    chosen?button('appoint','统一委任',true):'<span>任选一项</span>');
  }
  if(!town.advanced)return lesson(army,`${town.priorityLabel}优先，诸将已就任`,'<p>推进一旬，结算平原收支。</p>',button('advance','进行 · 十天',true));
  const ledger=resources.map(([key,name])=>{
   const compare=previous?`<td>${signed(previous.net[key])}</td><td>${signed(town.net[key]-previous.net[key])}</td>`:'';
   return `<tr><th scope="row">${name}</th><td>${town.income[key].toLocaleString('zh-CN')}</td><td>${signed(town.net[key])}</td>${compare}</tr>`;
  }).join('');
  const comparison=previous?`<th>${previous.priorityLabel}净增减</th><th>差额</th>`:'';
  const hint='本旬收入 '+town.income.gold+' 金，三项事务支出 '+town.people.reduce((sum,p)=>sum+p.spent,0)+' 金，净变化 '+signed(town.net.gold)+' 金。'+(previous?'差额按同一开局与上次对比。':'');
  return lesson(army,`平原 · ${town.priorityLabel}优先`,`<table><thead><tr><th>府库</th><th>收入</th><th>${previous?'本次':''}净增减</th>${comparison}</tr></thead><tbody>${ledger}</tbody></table><p>${hint}</p>`,button('reset','换重心对比')+button('next','点兵出征',true));
 }
 function troops(){
  const list=drill.officers,u=list[matched];
  if(!u)return lesson(lineUp(v=>`<small>${v.troopName}</small>`),'三军齐备','<p>枪克骑，骑克弓，弓克枪。</p><p>黄巾军已到城下。本场为独立练习，三兄弟各领三千兵，平原补兵不带入战场。</p>',button('redo','重新配兵')+button('next','查看羁绊',true));
  const facts=`${u.trait?`<p><b>特性 · ${u.trait}</b>　${u.traitHint}</p>`:''}<p><b>战法 · ${u.tactic}</b>　${u.tacticHint}</p>`;
  const choices=[list[2],list[0],list[1]].map(v=>button('troop',v.troopName,!!mistake&&v===u,`data-key="${v.type}"`)).join('');
  const hint=mistake?`${mistake.troopName}${mistake.troopHint}。请改选兵种。`:'';
  return lesson(`<div class="peach-officer">${portrait(u)}<strong>${u.name}</strong></div>`,`${u.name}配兵 <small>${matched+1}/3</small>`,
   `${facts}<h3>${u.troopHint}</h3><p class="peach-error">${hint}</p>`,choices);
 }
 function bonds(){
  const m=drill.escapeBond();
  const team=lineUp((u,i)=>i?`<small>${u.troopName} · 在场</small>`:button('liu',m.active?'退回后备':'刘备上场',!m.active));
  const meter=Array.from({length:m.max},(_,i)=>`<i class="${i<m.points?'filled':''}"></i>`).join('');
  return lesson(team,`血路 ${m.points}/${m.max}${m.active?' · 已激活':''}`,
   `<div class="peach-meter">${meter}</div><p>${m.effect}</p><p>${m.active?'刘备、关羽各1点，关羽和张飞与刘备同阵再各加1点。':'关羽自带1点。让刘备上场，看看同阵加点。'}</p>`,
   m.active?button('battle','出战黄巾',true):'');
 }
 function markup(){
  const nav=chapters.map((name,i)=>`<button data-action="peach-chapter" data-index="${i}" ${chapter===i?'aria-current="step"':''}><span>${[town?.advanced,matched===3,drill.escapeBond().active][i]?'✓':'一二三四'[i]}</span>${name}</button>`).join('');
  return `<main class="peach-school"><header class="lobby-nav">${button('exit','返回首页')}<h1>桃园初战</h1>${button('training','内政指引')}${button('field','军事指引')}${button('guides','开局提示')}</header>
    <div class="peach-book"><nav aria-label="教学章节">${nav}</nav>${[affairs,troops,bonds][chapter]()}</div>
    <footer>桃园初战不写存档。内政与军事指引将开启普通对局。</footer></main>`;
 }
 function battle(retry=false){
  stopWorker();
  const state=withOfficerLibrary(undefined,()=>(retry?createPeachDrill():drill).prepare());
  drill=null;enterBattle(state);
 }
 function handle(action,el){
  const key=el?.dataset.key;
  switch(action){
   case 'peach-retry':return battle(true);
   case 'peach-finish':case 'peach-exit':return leave();
   case 'peach-guides':return leave(true);
   case 'peach-priority':if(!busy){chosen=true;send('select',key);}return;
   case 'peach-appoint':case 'peach-advance':send(action.slice(6));return;
   case 'peach-reset':if(town?.advanced)previous=town;resetTown();break;
   case 'peach-redo':matched=0;mistake='';break;
   case 'peach-troop':{
    if(key===drill.officers[matched].type){matched++;mistake='';}
    else mistake=drill.officers.find(v=>v.type===key);
    break;
   }
   case 'peach-liu':withOfficerLibrary(undefined,()=>drill.toggleLiu());break;
   case 'peach-battle':return battle();
   case 'peach-chapter':case 'peach-next':
    chapter=action==='peach-next'?chapter+1:Number(el.dataset.index);
    if(chapter===3)return battle();
    break;
   default:return;
  }
  render();
 }
 return {start,stop,markup,handle};
}

export function peachReportActions(won){
 return `<button class="button ${won?'secondary':'primary'}" data-action="peach-retry">重打此战</button><button class="button ${won?'primary':'secondary'}" data-action="peach-finish">${won?'完成教学':'退出教学'}</button>${won?'<button class="button secondary" data-action="peach-training">内政指引</button>':''}`;
}

export function peachBattleHint(b,ui,practice){
 const line=(step,text)=>`<div data-peach-step="${step}" role="status">${text}</div>`;
 if(b.result)return '';
 if(!b.deploymentLocked){
  const zhang=b.sides[0].units.find(u=>u.id==='person-433');
  if(ui.deploymentDraft)return line('confirm','确认调整，落定阵位');
  if(ui.deploymentSelection)return line(ui.deploymentSelection===zhang?.id&&!b.sides[0].units.some(u=>u.status==='active'&&u.x===4&&u.y===6)?'cell':'place','选一处空格落位');
  if(zhang?.status==='active'&&zhang.x===3&&zhang.y===3&&!b.sides[0].units.some(u=>u.status==='active'&&u.x===4&&u.y===6))
   return line('drag','拖张飞到下翼亮格，让枪兵截击邓茂的骑兵');
  return line('start','点「开战」，各队自动接敌');
 }
 if(ui.areaDraft){
  if(ui.areaDraft.key!=='disrupt')return '';
  return document.querySelector('[data-area-action="confirm"]:enabled')?line('cast','确认施放，让敌军眩晕'):line('aim','点敌将头像，选定范围');
 }
 if(ui.paused){
  if(practice.canTeachCommand)return line('command','点亮起的军略，选「攻心乱敌」');
  return line('start','点「继续」恢复战斗');
 }
 const spear=b.sides[0].units.find(u=>u.id==='person-433'),rider=b.sides[1].units.find(u=>u.id==='person-500');
 if(b.effects.some(e=>e.damage>0&&((e.from===spear?.id&&e.to===rider?.id)||(e.from===rider?.id&&e.to===spear?.id))))
  return line('fight','张飞已截住邓茂，枪兵克制骑兵');
 if(practice.cast)return line('fight','军令已下，击溃黄巾军');
 return line('fight','战法自动发动，军略由你下令');
}
