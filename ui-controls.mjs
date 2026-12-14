// Keyboard navigation and short captions for the game's compact command bars.
// Delegate to the document so redraws don't need per-button subscriptions.
const vertical='.main-menu,.world-commands';
const horizontal='.mode-lobby .lobby-nav,.world-toolbar,.faction-navigation,.battle-header-tools,.battle-playback,.directory-tabs,.combat-pages,.info-tabs,.intelligence-tabs,.settings-actions,.city-command-grid';
const captions='button.toolbar-icon-button[aria-label],button.audio-toggle,button.close-button[aria-label],.battle-playback button[data-action="speed"]';
const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'];

function navigate(event){
 if(event.defaultPrevented||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey||event.isComposing||!arrows.includes(event.key))return;
 const button=event.target.closest?.('button');
 const group=button?.parentElement?.closest(vertical+','+horizontal)
  ||(event.target===document.body&&document.querySelector('.mode-lobby .main-menu'));
 if(!group||group.closest('[inert]')||document.body.classList.contains('page-guide-open'))return;
 const layout=getComputedStyle(group);
 const columns=layout.display==='grid'?layout.gridTemplateColumns.split(' ').length:0;
 const upDown=['ArrowUp','ArrowDown'].includes(event.key);
 const verticalList=group.matches(vertical)&&layout.display!=='flex';
 if(event.key.startsWith('Arrow')&&columns<2&&verticalList!==upDown)return;
 const items=[...group.querySelectorAll('button:enabled')].filter(el=>el.checkVisibility()&&!el.closest('[inert]'));
 if(!items.length)return;
 const back=event.key==='ArrowLeft'||event.key==='ArrowUp';
 const index=items.indexOf(button);
 let next;
 if(event.key==='Home')next=0;
 else if(event.key==='End')next=items.length-1;
 else if(index<0)next=back?items.length-1:0;
 else if(columns>1&&upDown){
  const row=Math.floor(index/columns),rows=Math.ceil(items.length/columns);
  const targetRow=(row+rows+(back?-1:1))%rows;
  next=Math.min(items.length-1,targetRow*columns+index%columns);
 }else next=(index+items.length+(back?-1:1))%items.length;
 event.preventDefault();
 const choice=items[next];
 choice.focus();
 // Only read-only tab strips switch pages on arrows. Orders and time
 // controls keep their normal Enter / Space activation.
 if(choice.matches('[data-action="officer-directory-tab"][aria-pressed=false],[data-action="combat-page"][aria-pressed=false]'))choice.click();
}

export function installCommandControls(){
 const caption=document.createElement('div');
 caption.className='command-caption';caption.setAttribute('aria-hidden','true');caption.hidden=true;
 document.body.append(caption);
 let owner=null,timer=0,title=null;
 const watch=new MutationObserver(()=>{
  if(!owner?.isConnected||owner.closest('[inert]')||owner.disabled||owner.getAttribute('aria-label')!==caption.textContent)hide();
 });
 function hide(){
  clearTimeout(timer);watch.disconnect();caption.hidden=true;
  if(owner&&title!==null&&owner.getAttribute('title')==='')owner.title=title;
  owner=null;title=null;
 }
 function show(button,delay){
  if(!button||button===owner||button.disabled||button.closest('[inert]'))return;
  hide();owner=button;
  timer=setTimeout(()=>{
   if(!button.isConnected||!button.checkVisibility()||button.closest('[inert]')||button.disabled)return hide();
   const label=button.getAttribute('aria-label');
   if(!label)return hide();
   // Keep accessible names intact and suppress only the duplicate browser tip.
   title=button.getAttribute('title');if(title)button.title='';
   caption.textContent=label;caption.hidden=false;
   const rect=button.getBoundingClientRect(),gap=7;
   const left=rect.left+(rect.width-caption.offsetWidth)/2;
   const above=rect.top-caption.offsetHeight-gap;
   caption.style.left=Math.round(Math.max(gap,Math.min(left,innerWidth-caption.offsetWidth-gap)))+'px';
   caption.style.top=Math.round(above>=gap?above:rect.bottom+gap)+'px';
   watch.observe(button,{attributes:true,attributeFilter:['aria-label','disabled']});
   for(let p=button.parentElement;p&&p!==document.body;p=p.parentElement)watch.observe(p,{childList:true,attributes:true,attributeFilter:['inert']});
  },delay);
 }
 document.addEventListener('pointerover',event=>{
  if(event.pointerType==='mouse'&&!event.buttons)show(event.target.closest?.(captions),260);
 });
 document.addEventListener('pointerout',event=>{
  if(owner?.contains(event.target)&&!owner.contains(event.relatedTarget))hide();
 });
 document.addEventListener('focusin',event=>{
  const button=event.target.closest?.(captions);
  if(button?.matches(':focus-visible')&&!button.matches('.close-button'))show(button,100);
 });
 document.addEventListener('focusout',event=>{if(event.target===owner)hide();});
 document.addEventListener('pointerdown',hide,true);
 document.addEventListener('scroll',hide,true);
 window.addEventListener('blur',hide);
 window.addEventListener('resize',hide);
 document.addEventListener('keydown',event=>{
  if(owner)hide();
  navigate(event);
 });
}
