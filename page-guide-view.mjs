import {PAGE_GUIDES,createGuidePreferences} from './page-guides.mjs';
import {resolveGuideTargets,visibleGuideRect,placeGuideCard} from './page-guide-targets.mjs';
import {createOpeningGuide} from './opening-guide.mjs';
import {icon} from './ui-icons.mjs';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const coachLines={
 modes:['推荐合肥之战。','选择剧本与君主，治理城池。','读取存档，恢复对局。'],
 scenarios:['推荐“官渡风云”。','悬停预览版图。','恢复上次对局。'],
 factions:['“官渡风云”推荐曹操。','开始游戏将更新自动存档。观战时无法下令。','查阅城池与武将详情。'],
 custom:['合肥之战已部署守军，选择“进入布阵”。'],
 deployment:['拖动部队换位。','将后备部队拖至空位。','选择羁绊图标，查阅效果。','选择左下方头像，进入军议。','部队自动接敌，军略须手动施放。'],
 map:['点己方城池打开命令。','进入议事厅，筹划内政。','选择“进行”，推进十天。','拖动地图，滚轮缩放。'],
 affairs:['按补缺顺序自动选人。','核对委任结果，关闭窗口。'],
 domestic:['选择委任方向。','点空缺岗位选人。','点在任武将可换人或解除任职。','点岗位查看事务进度。'],
 appoint:['选择空缺的方向。','按任职所需能力选择武将。','确认任命。'],
 city:['查看本城库存和驻军。','在地图上选中本城，点“委任”。','从本城信息卡进入“军事”，选择“出征”。','在据点详情打开“收支预算”。'],
 scouting:['选择派出城市。','从本城武将中选择执行人。','在列表或地图上选终点。','拖动中转点调整路线。派遣费用由派出城支付。','查看斥候位置和探报日期。'],
 troops:['点“新增部队”选主将。','选择兵种，分配兵力。','核对费用，再确认编制。'],
 commanders:['从本军将领中任命军团长。','选择军师，查看可用军略。','确认本军任命。'],
 proposals:['查看用度、地点和工期。','本旬暂不办理时选“暂缓”。','在城市“人事”任命太守，再到“内政”的城市审批表开启委托。'],
 routes:['在地图上选终点。','拖动中转点改线。','核对路线，确认下令。']
};
// Built-in illustration also works when the optional portrait pack is absent.
const advisor=`<svg viewBox="0 0 100 132" aria-hidden="true"><path fill="#263d38" d="M8 132l4-40 24-14h28l24 14 5 40z"/><path fill="#e0c59d" d="M38 68h24v25H38z"/><path fill="#af8d60" d="M38 69h24v12L43 85z"/><path fill="#e8cca6" d="M29 34q21-17 42 0l-3 28q-3 17-18 20-16-4-19-20z"/><path fill="#423a31" d="M28 39l-3-17 13-8h24l14 8-5 17-7-7H36z"/><path fill="#24332f" d="M22 27l8-15h40l8 15-7 9H29zM39 12L37 3h26l-2 9z"/><path stroke="#a89565" stroke-width="2" fill="none" d="M28 28h44M42 8h16"/><path stroke="#4f3b29" stroke-width="2" fill="none" stroke-linecap="round" d="M36 46l7-2m14 0 7 2M38 51h3m18 0h3m-12 2-2 8h5"/><path fill="#4c392a" d="M42 66q8-6 16 0l5 4-11-2-2 3-2-3-11 2zM39 72q11 10 22 0l-3 19-8 10-8-10z"/><path fill="#f0e0bd" d="M35 81l15 20 15-20 6 8-21 32-21-32z"/><path fill="#35534a" d="M17 99l13-9 20 31 20-31 14 9 5 33H11z"/><path stroke="#a89565" fill="none" stroke-width="2" d="M30 91l20 31 20-31M50 122v10"/></svg>`;
export function guideMarkup(id,step=0){
 const g=PAGE_GUIDES[id];if(!g)return '';
 step=Number.isInteger(step)?Math.max(0,Math.min(step,g.steps.length-1)):0;
 const [title,description]=g.steps[step],body=coachLines[id]?.[step]||description;
 return `<div class="page-guide-tour">
  <div class="page-guide-highlights" aria-hidden="true"></div>
  <aside class="page-guide-coach" role="region" aria-labelledby="page-guide-title" aria-describedby="page-guide-description" tabindex="-1" data-guide-topic="${esc(id)}" data-guide-step="${step}">
  <div class="page-guide-advisor" data-art-portrait="jia" data-art-scene="roster">${advisor}</div><div class="page-guide-speech">
  <header class="page-guide-header"><div><span class="page-guide-eyebrow" id="page-guide-title">${esc(g.title)}</span></div><button type="button" class="page-guide-catalogue-link" data-guide-action="catalogue">全部指引</button><button type="button" data-guide-action="close" class="page-guide-x" aria-label="关闭指引">×</button></header>
  <div class="page-guide-body page-guide-coach-body">
   <div class="page-guide-current" aria-live="polite" aria-atomic="true"><h3>${esc(title)}</h3><p id="page-guide-description">${esc(body)}</p></div>
   <p class="page-guide-target-note" hidden></p>
   <details class="page-guide-details"><summary>规则说明</summary><div><p class="page-guide-summary">${esc(g.summary)}</p><ol class="page-guide-steps">${g.steps.map(([label,description])=>`<li><h4>${esc(label)}</h4><p>${esc(description)}</p></li>`).join('')}</ol><section class="page-guide-tips"><ul>${g.tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></section></div></details>
  </div>
  <footer class="page-guide-footer"><nav class="page-guide-stage-nav" aria-label="操作步骤">${g.steps.map(([label],i)=>`<button type="button" data-guide-action="step" data-guide-index="${i}" aria-label="${esc(label)}" title="${esc(label)}" ${i===step?'aria-current="step"':''}>${i+1}</button>`).join('')}</nav><div><button type="button" data-guide-action="previous" aria-label="上一步" ${step===0?'disabled':''}>←</button><button type="button" data-guide-action="next" aria-label="下一步" ${step===g.steps.length-1?'disabled':''}>→</button><button type="button" data-guide-action="close" data-guide-done>收起</button></div></footer>
 </div></aside></div>`;
}
export function guideCatalogueMarkup(preferences,{manual=false}={}){
 const first=['modes','custom','scenarios','factions','map','affairs','deployment','combat'];
 const entries=Object.entries(PAGE_GUIDES);
 const groups=[...new Set(entries.map(([,g])=>g.group))];
 entries.sort(([a],[b])=>(first.includes(a)?first.indexOf(a):first.length)-(first.includes(b)?first.indexOf(b):first.length));
 return `<div class="page-guide-backdrop"><section class="page-guide-dialog page-guide-catalogue" role="dialog" aria-modal="true" aria-labelledby="page-guide-title" tabindex="-1"><header class="page-guide-header"><div><h2 id="page-guide-title">全部指引</h2></div><button data-guide-action="close" class="page-guide-x" aria-label="关闭指引">×</button></header><div class="page-guide-body">${groups.map(group=>`<section class="page-guide-group"><h3>${esc(group)}</h3><div>${entries.filter(([,g])=>g.group===group).map(([id,g])=>`<button data-guide-action="topic" data-guide-id="${esc(id)}"><b>${esc(g.title)}</b><small>${preferences.hasSeen(id)?'已阅':'未阅'}</small></button>`).join('')}</div></section>`).join('')}</div><footer class="page-guide-footer"><p>自动提示${preferences.enabled?'已开启':'已关闭'}</p><div>${manual?'<button data-guide-action="manual" class="button secondary">操作手册</button>':''}<button data-guide-action="close" class="button primary" data-guide-done>返回</button></div></footer></section></div>`;
}

export function createPageGuideView({root,fieldContext,battleGuideCue,skipBattleGuide,storage,hasSavedGames=false,getTopic,onIntro,openManual=null,decorate=()=>{},allowAutomatic=()=>true,onOpen=()=>{},onClose=()=>{},onPreferences=()=>{},onStorageError=()=>{}}){
 const preferences=createGuidePreferences(storage),doc=root.ownerDocument,win=doc.defaultView;
 const opening=createOpeningGuide(root,storage,hasSavedGames,{fieldContext,battleGuideCue,skipBattleGuide});
 let active=null,originFocus=null,previousInert=[],queued=false,frame=0,targets=[],resolveAt=0,layoutKey='';
 const persist=result=>{if(!result)onStorageError();};
 function keepBackgroundInert(){for(const el of [doc.getElementById('app'),doc.getElementById('overlay-root')])el?.setAttribute('inert','');}
 function releaseBackground(){for(const {el,inert}of previousInert)el.toggleAttribute('inert',inert);previousInert=[];doc.body.classList.remove('page-guide-open');}
 function layout(now=0){
  if(!active?.id)return;
  if(now>=resolveAt){targets=resolveGuideTargets(doc,active.id,active.step,getTopic());resolveAt=now+250;}
  const viewport={width:win.innerWidth,height:win.innerHeight};
  const rects=targets.map(el=>visibleGuideRect(el,viewport)).filter(Boolean).map(r=>({left:Math.max(3,r.left-6),top:Math.max(3,r.top-6),width:Math.min(viewport.width-3,r.left+r.width+6)-Math.max(3,r.left-6),height:Math.min(viewport.height-3,r.top+r.height+6)-Math.max(3,r.top-6)}));
  const card=root.querySelector('.page-guide-coach'),note=root.querySelector('.page-guide-target-note');
  if(!card)return;
  note.hidden=rects.length>0;
  const message=active.id===getTopic()?'当前视图未显示该操作。':`适用页面为“${PAGE_GUIDES[active.id].title}”。`;
  if(!rects.length&&note.textContent!==message)note.textContent=message;
  const key=JSON.stringify(rects.map(r=>Object.values(r).map(n=>Math.round(n*10)/10)));
  if(key!==layoutKey){
   root.querySelector('.page-guide-highlights').innerHTML=rects.map(r=>`<div class="page-guide-highlight" data-arrow="${r.top>34?'down':'up'}" style="left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px"><span>${active.step+1}</span></div>`).join('');
   layoutKey=key;
  }
  card.dataset.guideTargetCount=String(rects.length);
  const position=placeGuideCard(rects,card.getBoundingClientRect(),viewport);
  card.style.left=position.left+'px';card.style.top=position.top+'px';
 }
 function track(now){layout(now);if(active?.id)frame=win.requestAnimationFrame(track);}
 function startTracking(){win.cancelAnimationFrame(frame);targets=[];resolveAt=0;layoutKey='';if(active?.id){layout();frame=win.requestAnimationFrame(track);}}
 function show(id){
  if(id!==null&&!Object.hasOwn(PAGE_GUIDES,id))return;
  if(active?.id)persist(preferences.dismiss(active.id));
  opening.hide();
  const firstOpen=!active;
  if(firstOpen)originFocus=doc.activeElement;
  releaseBackground();
  const context=getTopic();
  let first=0;
  if(id&&id===context){
   // Follow the player's actual progress. Never select a faction or issue a command here.
   const visible=step=>resolveGuideTargets(doc,id,step,context).length>0;
   // The menu and scenario list fade in. Wait for their first anchor instead
   // of skipping ahead to a control that happened to paint earlier.
   if(!['modes','scenarios'].includes(id))first=PAGE_GUIDES[id].steps.findIndex((_,step)=>visible(step));
   if(id==='map'&&doc.querySelector('[data-action=council-open][data-opening=true]')){
    const staffed=doc.querySelector('[data-action=council-open][data-staffed=true]');
    if((staffed||active?.id==='affairs'&&active.step===1)&&visible(2))first=2;
    else if(visible(1))first=1;
   }
   if(id==='factions'&&visible(1))first=1;
   if(id==='commanders'&&doc.querySelector('[data-expedition-role]')&&visible(2))first=2;
   if(id==='deployment'&&doc.querySelector('[data-action="lesson-hints"]')&&visible(4))first=4;
  }
  active={id,step:Math.max(0,first),context};root.innerHTML=id?guideMarkup(id,active.step):guideCatalogueMarkup(preferences,{manual:!!openManual});decorate(root);
  if(id===null){previousInert=[doc.getElementById('app'),doc.getElementById('overlay-root')].filter(Boolean).map(el=>({el,inert:el.hasAttribute('inert')}));doc.body.classList.add('page-guide-open');keepBackgroundInert();}
  if(firstOpen)onOpen();
  startTracking();
  if(id===null)root.querySelector('[data-guide-done]')?.focus({preventScroll:true});
 }
 function changeStep(index,focusAction='step'){
  if(!active?.id)return;
  const count=PAGE_GUIDES[active.id].steps.length;
  if(!Number.isInteger(index)||index<0||index>=count||index===active.step)return;
  active.step=index;
  root.innerHTML=guideMarkup(active.id,index);decorate(root);
  startTracking();
  if(focusAction==='background')return;
  const control=root.querySelector(`[data-guide-action="${focusAction}"]:not([disabled])`);
  (focusAction!=='step'&&control?control:root.querySelector('[aria-current="step"]'))?.focus({preventScroll:true});
 }
 function close(){
  if(!active)return;
  if(active.id)persist(preferences.dismiss(active.id));
  const restoreFocus=root.contains(doc.activeElement);
  active=null;win.cancelAnimationFrame(frame);targets=[];root.replaceChildren();releaseBackground();onClose();
  if(restoreFocus&&originFocus?.isConnected&&!originFocus.closest('[inert]'))originFocus.focus({preventScroll:true});
  originFocus=null;
 }
 function sync(){
  queued=false;
  const id=getTopic();
  // Inject into the rendered page and current modal; source panels keep their help.
  const main=doc.getElementById('app'),modal=doc.getElementById('modal-panel-root');
  const hosts=[main?.querySelector('.world-toolbar,.arena-tools,.lobby-nav,.selection-header,.map-command-screen>header,.strategy-heading>div:last-child,.topbar,.ending-toolbar'),modal?.querySelector('.modal-header')];
  for(const host of hosts){
   let button=host?.querySelector('[data-guide-current]');
   if(!id){button?.remove();continue;}
   if(!host)continue;
   if(!button){button=doc.createElement('button');button.type='button';button.className='page-guide-trigger';button.dataset.guideAction='open';button.dataset.guideCurrent='';if(host.matches('.world-toolbar,.modal-header')){button.classList.add('toolbar-icon-button');button.innerHTML=icon('help');}else button.textContent=host.matches('.mode-lobby .lobby-nav')?'新手指引':'指引';host.insertBefore(button,host.querySelector('.close-button'));}
   button.dataset.guideAction=host.matches('.mode-lobby .lobby-nav')&&id==='modes'?'intro':'open';
   button.dataset.guideId=id;
   const label=host.matches('.mode-lobby .lobby-nav')?'新手指引':'查看'+PAGE_GUIDES[id].title+'指引';
   button.setAttribute('aria-label',label);button.title=button.dataset.guideAction==='intro'?'桃园初战 · 带刘关张讨黄巾':label+' (F1)';
  }
  if(active){
   if(active.id===null)keepBackgroundInert();
   else if(id!==active.context){
    // Keep a manually opened tour across the opening choices only. Visiting
    // those screens on their own still never opens a guide.
    const following=active.id===active.context&&(
     (active.id==='modes'&&id==='scenarios')||(active.id==='scenarios'&&id==='factions')||
     (active.id==='factions'&&id==='scenarios'));
    if(!id||(!following&&!PAGE_GUIDES[id].autoShow)){close();return;}
    show(id);
   }
   resolveAt=0;return;
  }
  if(!opening.replay&&allowAutomatic()&&preferences.shouldShow(id))show(id);
  else opening.sync(id);
 }
 function schedule(){if(queued)return;queued=true;queueMicrotask(sync);}
 function click(event){
  const button=event.target.closest?.('[data-guide-action]');
  if(!button){
   if(active?.id&&!root.contains(event.target)){
    const control=event.target.closest?.('button,a,input,select,summary,[role="button"],[data-action]');
    if(['pause','campaign-begin','campaign-run','start-battle','launch-custom'].includes(control?.dataset.action)){close();return;}
    if(control?.matches('[data-action="map-city-commands"][data-group="military"]')&&active.id==='city'){changeStep(2,'background');return;}
    if(control&&targets.some(target=>target===control||target.contains(control))){const current=active;queueMicrotask(()=>{if(active===current&&getTopic()===current.context)changeStep(current.step+1,'background');});}
   }
   return;
  }
  event.preventDefault();event.stopImmediatePropagation();
  const action=button.dataset.guideAction;
  if(action==='intro'){close();onIntro();}
  else if(action==='skip')opening.skip();
  else if(action==='field'||action==='army')opening.extend(action);
  else if(action==='move')opening.move();
  else if(action==='reason')opening.explain();
  else if(action==='guidance')opening.guidance();
  else if(action==='open')show(button.dataset.guideId||getTopic());
  else if(action==='topic')show(button.dataset.guideId);
  else if(action==='catalogue')show(null);
  else if(action==='manual')void openManual?.();
  else if(action==='close')close();
  else if(action==='step')changeStep(Number(button.dataset.guideIndex));
  else if(action==='previous')changeStep(active?.step-1,'previous');
  else if(action==='next')changeStep(active?.step+1,'next');
  else if(action==='toggle'){persist(preferences.setEnabled(!preferences.enabled));if(!preferences.enabled)opening.skip();onPreferences();}
  else if(action==='reset'){persist(preferences.reset());onPreferences();}
 }
 function keydown(event){
  if(!active&&event.key==='Escape'&&opening.visible&&!doc.querySelector('dialog[open]')){event.preventDefault();event.stopImmediatePropagation();opening.skip();return;}
  if(!active){if(event.key==='F1'){event.preventDefault();event.stopImmediatePropagation();show(getTopic());}return;}
  if(event.key==='F1'){event.preventDefault();event.stopImmediatePropagation();return;}
  if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();return;}
  if(active.id&&!root.contains(event.target))return;
  event.stopImmediatePropagation();
  if(active.id&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&['ArrowLeft','ArrowRight'].includes(event.key)){
   event.preventDefault();changeStep(active.step+(event.key==='ArrowRight'?1:-1));return;
  }
  if(event.key!=='Tab'||active.id)return;
  const nodes=[...root.querySelectorAll('button:not([disabled]),summary,a[href],input:not([disabled]),[tabindex="0"]')].filter(node=>node.getClientRects().length);
  const first=nodes[0],last=nodes.at(-1);
  if(!first){event.preventDefault();return;}
  if(event.shiftKey&&doc.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&doc.activeElement===last){event.preventDefault();first.focus();}
  else if(!root.contains(doc.activeElement)){event.preventDefault();first.focus();}
 }
 doc.addEventListener('click',click,true);
 doc.addEventListener('keydown',keydown,true);
 return {
  get isOpen(){return !!active;},opening,preferences,schedule,open:show,close,
  settingsMarkup(){return `<section class="page-guide-settings"><div><b>页面指引</b></div><div><button data-guide-action="toggle" aria-label="自动提示" aria-pressed="${preferences.enabled}">${preferences.enabled?'关闭自动提示':'开启自动提示'}</button><button data-guide-action="reset">清除已读记录</button><button data-guide-action="catalogue">全部指引</button>${openManual?'<button data-guide-action="manual">操作手册</button>':''}</div></section>`;},
  destroy(){close();opening.hide();doc.removeEventListener('click',click,true);doc.removeEventListener('keydown',keydown,true);}
 };
}
