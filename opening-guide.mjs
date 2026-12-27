import {PAGE_GUIDE_STORAGE_KEY} from './page-guides.mjs';
import {visibleGuideRect,placeGuideCard} from './page-guide-targets.mjs';

// A first visit is separate from opting into the full page-by-page reference.
// Never infer a new game from the date of a restored save.
export const OPENING_KEY='sango-opening-guide-v1';
export function openingProgress(storage,hasSaves){
 let done=new Set(),replay=false;
 try{
  const raw=storage?.getItem(OPENING_KEY);
  if(raw)done=new Set(JSON.parse(raw));
  else if(hasSaves||storage?.getItem(PAGE_GUIDE_STORAGE_KEY))done.add('skip');
 }catch{if(hasSaves)done.add('skip');}
 const offer=mode=>replay||(!done.has('skip')&&!done.has(mode));
 function finish(mode){
  replay=false;done.add(mode);
  try{storage?.setItem(OPENING_KEY,JSON.stringify([...done]));}catch{/* session only */}
 }
 return {offer,finish,restart(){replay=true;},get replay(){return replay;}};
}

// Each hint follows a real control. The middle phrase is set in gold.
function nextHint(doc,id,mode,progress,assigned){
 const find=selector=>doc.querySelector(selector);
 if(id==='modes'&&progress.replay)return ['start','.main-menu [data-action="campaign-lobby"]','想先试试身手？选','战役模式','，从合肥守城开始。'];
 if(id==='custom'&&progress.offer('hefei')&&find('.custom-workspace')){
  return ['hefei','[data-action="begin-lesson"][data-lesson="hefei"]','合肥已有守军。点','进入布阵','，看看敌军从哪里来。'];
 }
 if(id==='scenarios'&&progress.offer('strategy'))return ['scenario','.scenario-ribbon[data-scenario="guandu-200"]','初次推荐','官渡风云','。曹操麾下人手充足，容易上手。'];
 if(id==='factions'&&progress.offer('strategy')&&!find('#national-observer:checked')){
  if(find('[data-action="launch-national"]:enabled'))return ['launch','[data-action="launch-national"]','选定君主后，点','开始游戏','。第一旬先安排钱粮。'];
  if(find('.ruler-strip [aria-pressed="true"]'))return;
  const cao='.ruler-strip [data-faction="cao"]';
  return find(cao)?['ruler',cao,'试试','曹操','，也可以选你喜欢的君主。']:['ruler','.ruler-strip','选一位','君主','，看看他有哪些城池和武将。'];
 }
 if(mode==='hefei'&&id==='deployment'&&!find('[data-action="lesson-hints"][aria-expanded="true"]')){
  return ['deploy','.battle-playback [data-action="pause"]','阵形已就绪。点','开战','，将士会自动迎敌。'];
 }
 if(mode!=='strategy')return;
 if(id==='map'&&find('.opening-plan')){
  if(assigned||find('[data-action="opening-domestic"][data-ordered="true"]'))return ['turn','.turn-seal[data-action="campaign-begin"]:enabled','点','进行','，让各城开工。十天后看收获。'];
  return ['domestic','.world-commands [data-action="faction-domestic"]','筹划时日期不动。先到','内政','，给各城安排人手。'];
 }
 if(id==='affairs'&&find('.opening-plan')){
  const count=Number(find('.staffing-summary [role="status"] b')?.textContent);
  if(count>0||assigned)return ['return','#modal-panel-root .modal-header .close-button',count>0?'已委任 '+count+' 人。':'暂无可补的岗位。','关闭内政','，回到地图。'];
  return ['appoint','.staffing-summary [data-action="faction-appoint"]:enabled','点','统一委任','，让各城自动挑选武将填补空缺。'];
 }
}

// Keep the neighbouring rows of a list or toolbar usable, even when the
// shortest distance to the target would put the hint right on top of them.
function hintPosition(key,r,size,viewport,doc){
 const {width,height}=size;
 const top=Math.max(12,Math.min(r.top+(r.height-height)/2,viewport.height-height-12));
 const edge=selector=>doc.querySelector(selector)?.getBoundingClientRect().right||0;
 if(key==='ruler'&&r.top>height+30)return {left:Math.max(12,Math.min(r.left,viewport.width-width-12)),top:r.top-height-18};
 if(['start','scenario','launch','domestic','turn','appoint','return'].includes(key)){
  let right=r.left+r.width;
  if(key==='turn'||key==='domestic')right=Math.max(right,edge('.world-commands'),edge('.world-turn'),edge('.turn-plan-badge'));
  const left=right+18;
  if(left+width<=viewport.width-12)return {left,top};
  if(key==='appoint'||key==='return'){
   const boundary=doc.querySelector(key==='appoint'?'.staffing-summary [role="status"]':'.modal-header .page-guide-trigger');
   const x=(boundary?.getBoundingClientRect().left||r.left)-width-18;
   if(x>=12)return {left:x,top};
  }
 }
 return placeGuideCard([r],size,viewport);
}

export function createOpeningGuide(root,storage,hasSaves){
 const doc=root.ownerDocument,win=doc.defaultView,progress=openingProgress(storage,hasSaves);
 let mode=null,assigned=false,lessonToggled=false,tip=null,frame=0,anchor=null,positionKey='';
 const menu=[['strategy','统领一方，经营城池'],['campaign-lobby','先打一仗，守住合肥']];
 function hide(){
  win.cancelAnimationFrame(frame);tip?.remove();tip=null;positionKey='';anchor=null;
  for(const el of doc.querySelectorAll('.main-menu [aria-description]'))el.removeAttribute('aria-description');
 }
 function track(){
  const viewport={width:win.innerWidth,height:win.innerHeight};
  let r=visibleGuideRect(anchor,viewport);
  // On short screens the first card is visible before its action row.
  // Let the player scroll to the button, then transfer the cue to it.
  if(tip.dataset.openingHint==='hefei'){
   const below=anchor.getBoundingClientRect().bottom>viewport.height;
   if(below)r=visibleGuideRect(anchor.closest('.historical-map-card')?.querySelector('h3'),viewport);
   if(tip.hasAttribute('data-below')!==below){
    tip.toggleAttribute('data-below',below);
    tip.querySelector('p').firstChild.textContent=below?'先守合肥。往下翻，点':'合肥已有守军。点';
   }
  }
  const card=tip.lastElementChild;
  const hidden=!r||!!doc.querySelector('.scene-loading[open],.teamwork-notice');
  if(tip.hidden!==hidden)tip.hidden=hidden;
  if(!hidden){
   const size=card.getBoundingClientRect();
   const key=[viewport.width,viewport.height,r.left,r.top,r.width,r.height,size.width,size.height].join();
   if(key!==positionKey){
    positionKey=key;
    const ring=tip.firstElementChild;
    Object.assign(ring.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    const {left,top}=hintPosition(tip.dataset.openingHint,r,size,viewport,doc);
    card.style.left=left+'px';card.style.top=top+'px';
    const side=left>=r.left+r.width?'left':left+size.width<=r.left?'right':top>=r.top+r.height?'top':'bottom';
    const [center,length]=side==='left'||side==='right'?[r.top+r.height/2-top,size.height]:[r.left+r.width/2-left,size.width];
    card.dataset.side=side;card.style.setProperty('--tip-at',Math.max(12,Math.min(center,length-12))+'px');
   }
  }
  frame=win.requestAnimationFrame(track);
 }
 function sync(id){
  if(id==='modes')mode=null;
  if(id==='modes'&&!progress.replay&&progress.offer('strategy')&&progress.offer('hefei')){
   if(tip)hide();
   for(const [action,text]of menu)doc.querySelector('.main-menu [data-action="'+action+'"]')?.setAttribute('aria-description',text);
   return;
  }
  if(mode==='strategy'&&id==='map'&&doc.querySelector('.harvest-strip')){
   progress.finish(mode);mode='harvest';
  }
  const cue=mode==='harvest'&&id==='map'&&doc.querySelector('.turn-seal[data-action="campaign-begin"]')
   ?['harvest','.harvest-strip:not([open])>summary','第一旬结束了。展开','收获','，看这十天钱粮的净变化。']
   :nextHint(doc,id,mode,progress,assigned);
  const target=cue&&doc.querySelector(cue[1]);
  if(!target){if(tip||id==='saves')hide();return;}
  const [key,,before,focus,after]=cue;
  if(tip?.dataset.openingHint===key&&anchor===target)return;
  hide();anchor=target;
  tip=doc.createElement('div');tip.className='opening-hint';tip.dataset.openingHint=key;
  tip.innerHTML='<div class="opening-ring" aria-hidden="true"></div><aside class="opening-advice"><p role="status" aria-atomic="true"></p><button type="button" data-guide-action="skip" aria-label="跳过新手指引" title="跳过新手指引">跳过</button></aside>';
  const emphasis=doc.createElement('b');emphasis.textContent=focus;
  tip.querySelector('p').append(before,emphasis,after);
  root.append(tip);track();
 }
 return {
  sync,hide,get replay(){return progress.replay;},get visible(){return !!tip&&!tip.hidden;},
  start(){progress.restart();sync('modes');},
  skip(){mode=null;progress.finish('skip');hide();},
  enter(game){mode=game&&progress.offer(game)?game:null;assigned=false;lessonToggled=false;hide();},
  toggleLesson(){lessonToggled=true;},
  appointed(){if(mode==='strategy')assigned=true;},
  deployed(){if(mode!=='hefei')return false;progress.finish(mode);mode=null;hide();return !lessonToggled;},
  collected(){if(mode==='harvest'){mode=null;hide();}}
 };
}
