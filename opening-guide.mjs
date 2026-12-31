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

// Only hint at decisions that can stall a first game.
const HINT_DELAY=5000;
function nextHint(doc,id,mode,progress,assigned){
 const find=selector=>doc.querySelector(selector);
 if(id==='modes'&&progress.replay)return ['start','.main-menu [data-action="campaign-lobby"]','首战推荐合肥'];
 if(id==='custom'&&progress.offer('hefei')&&find('.custom-workspace')){
  return ['hefei','[data-action="begin-lesson"][data-lesson="hefei"]','先守合肥'];
 }
 if(mode==='hefei'&&id==='deployment'&&!find('[data-action="lesson-hints"][aria-expanded="true"]')){
  return ['deploy','.battle-playback [data-action="pause"]','可直接开战'];
 }
 if(mode!=='strategy'||!find('[data-action=council-open][data-opening=true]'))return;
 if(id==='map'){
  if(assigned||find('[data-action=council-open][data-staffed=true]'))return ['turn','.turn-seal[data-action="campaign-begin"]:enabled','推进十天'];
  return ['domestic','.world-commands [data-action="council-open"]','进入议事厅'];
 }
 if(find('.hall')){
  if(find('.hall-issues'))return;
  if(assigned||find('[data-action=council-open][data-staffed=true]'))return ['hall-close','.hall>header [data-action="close"]','回地图推进一旬'];
  if(find('.hall-reports'))return ['orders','.hall>header [data-action="council-orders"]','查看本旬安排'];
  if(find('.hall [data-action="faction-domestic"]'))return ['staff','.hall [data-action="faction-domestic"]','查看委任安排'];
  return ['policy','.hall [data-action="council-section"][data-value="domestic"]','选择内政'];
 }
 if(id==='affairs'&&assigned&&find('.staffing-summary'))return ['staff-close','#modal-panel-root .modal-header .close-button','核对人数后返回'];
 if(id==='affairs'&&!assigned&&Number(find('.staffing-summary [role="status"] b')?.textContent)===0){
  return ['appoint','.staffing-summary [data-action="faction-appoint"]:enabled','自动选派武将'];
 }
}

// Keep the neighbouring rows of a list or toolbar usable, even when the
// shortest distance to the target would put the hint right on top of them.
function hintPosition(key,r,size,viewport,doc){
 const {width,height}=size;
 const top=Math.max(12,Math.min(r.top+(r.height-height)/2,viewport.height-height-12));
 const edge=selector=>doc.querySelector(selector)?.getBoundingClientRect().right||0;
 if(key==='staff-close'){
  const right=r.left+r.width+18;
  if(right+width<=viewport.width-12)return {left:right,top};
  const help=doc.querySelector('#modal-panel-root .modal-header [data-guide-current]');
  const left=(help?.getBoundingClientRect().left??r.left)-width-18;
  if(left>=12)return {left,top};
 }
 if(key==='policy'){
  const left=edge('.hall-chamber')-width-12;
  if(left>=12)return {left,top};
 }
 if(['hall-close','staff','orders'].includes(key)&&r.left>=width+30)return {left:r.left-width-18,top};
 if(['start','domestic','turn','appoint'].includes(key)){
  let right=r.left+r.width;
  if(key==='turn'||key==='domestic')right=Math.max(right,edge('.world-commands'),edge('.world-turn'),edge('.turn-plan-badge'));
  const left=right+18;
  if(left+width<=viewport.width-12)return {left,top};
  if(key==='appoint'){
   const boundary=doc.querySelector('.staffing-summary [role="status"]');
   const x=(boundary?.getBoundingClientRect().left||r.left)-width-18;
   if(x>=12)return {left:x,top};
  }
 }
 return placeGuideCard([r],size,viewport);
}

export function createOpeningGuide(root,storage,hasSaves,{battleGuideCue,skipBattleGuide}={}){
 const doc=root.ownerDocument,win=doc.defaultView,progress=openingProgress(storage,hasSaves);
 let mode=null,assigned=false,readyAt=0,tip=null,frame=0,anchor=null,positionKey='';
 const menu=[['strategy','经营城池'],['campaign-lobby','单场作战']];
 function hide(){
  win.cancelAnimationFrame(frame);tip?.remove();tip=null;positionKey='';anchor=null;readyAt=0;
  for(const el of doc.querySelectorAll('.main-menu [aria-description]'))el.removeAttribute('aria-description');
 }
 function track(now){
  const viewport={width:win.innerWidth,height:win.innerHeight};
  let r=visibleGuideRect(anchor,viewport);
  // On short screens the first card is visible before its action row.
  // Let the player scroll to the button, then transfer the cue to it.
  if(tip.dataset.openingHint==='hefei'){
   const below=anchor.getBoundingClientRect().bottom>viewport.height;
   if(below)r=visibleGuideRect(anchor.closest('.historical-map-card')?.querySelector('h3'),viewport);
   if(tip.hasAttribute('data-below')!==below){
    tip.toggleAttribute('data-below',below);
    tip.querySelector('p').textContent=below?'下滑，进入布阵':'先守合肥';
   }
  }
  const card=tip.lastElementChild;
  const blocked=!r||!!doc.querySelector('.scene-loading[open],.teamwork-notice');
  if(blocked)readyAt=0;
  else if(!readyAt)readyAt=now+HINT_DELAY;
  const hidden=blocked||(!tip.hasAttribute('data-immediate')&&!progress.replay&&now<readyAt);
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
   progress.finish(mode);mode=null;
  }
  const battle=battleGuideCue?.(id);
  const cue=battle||nextHint(doc,id,mode,progress,assigned);
  const target=cue&&doc.querySelector(cue[1]);
  if(!target){if(tip||id==='saves')hide();return;}
  const [key,,text]=cue;
  if(tip?.dataset.openingHint===key&&anchor===target)return;
  hide();anchor=target;
  tip=doc.createElement('div');tip.className='opening-hint';tip.dataset.openingHint=key;
  tip.toggleAttribute('data-battle-guide',!!battle);
  tip.toggleAttribute('data-immediate',!!battle||['orders','policy','staff','appoint','staff-close','hall-close','turn'].includes(key));
  tip.innerHTML='<div class="opening-ring" aria-hidden="true"></div><aside class="opening-advice"><p role="status" aria-atomic="true"></p><button type="button" data-guide-action="skip" aria-label="跳过新手指引" title="跳过新手指引">跳过</button></aside>';
  if(battle)tip.querySelector('button').setAttribute('aria-label','跳过首战指引');
  tip.querySelector('p').textContent=text;
  tip.hidden=true;root.append(tip);track(win.performance.now());
 }
 return {
  sync,hide,get replay(){return progress.replay;},get visible(){return !!tip&&!tip.hidden;},
  start(){progress.restart();sync('modes');},
  skip(){if(tip?.hasAttribute('data-battle-guide')){skipBattleGuide();hide();return;}mode=null;progress.finish('skip');hide();},
  enter(game){mode=game&&progress.offer(game)?game:null;assigned=false;hide();},
  appointed(){if(mode==='strategy')assigned=true;},
  deployed(){if(mode==='hefei'){progress.finish(mode);mode=null;hide();}}
 };
}
