import {icon} from './ui-icons.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// One snapshot drives mouse, keyboard and touch inspection. Never resolve a
// person by display name, since custom officers can share the same name.
export function decisionItem({symbol,person,title,label,facts,table}){
 const detail=table||{title,columns:['项目','内容'],rows:facts};
 const tip=[title,...facts.map(([key,value])=>key+'　'+value)].join('\n');
 const mark=person?`<span class="roster-face" data-art-portrait="${esc(person.id)}" aria-hidden="true"><span>${esc(person.name.slice(-1))}</span></span>`:icon(symbol);
 return `<button type="button" class="decision-item" data-preview="${esc(tip)}" data-list-detail="${esc(JSON.stringify(detail))}" aria-label="${esc(title)}" aria-haspopup="dialog">${mark}${label?`<span>${esc(label)}</span>`:''}</button>`;
}

export function officerItem(person,facts,suffix=''){
 return decisionItem({person,title:person.name,label:person.name+suffix,facts:facts.filter(([,value])=>value!=null&&value!=='')});
}

export function officerLineup(rows){
 return '<span class="decision-items officer-lineup">'+rows.map(({unit,place,duty,status})=>
  officerItem(unit,[['所在',place],['任职',duty],['状态',status],['兵力',unit.troops]])
 ).join('')+'</span>';
}

// Render outside scrollable tables, including the sticky columns of pickers.
export function installDecisionPreviews(){
 const tip=document.createElement('div');
 tip.className='decision-preview';tip.id='decision-preview';tip.role='tooltip';tip.hidden=true;
 document.body.append(tip);
 let anchor;
 function hide(){
  if(!anchor)return;
  anchor.removeAttribute('aria-describedby');anchor=null;tip.hidden=true;
 }
 function show(event){
  const button=event.target.closest?.('button.decision-item');
  if(!button||button===anchor||event.pointerType==='touch'||event.type==='focusin'&&!button.matches(':focus-visible'))return;
  hide();anchor=button;
  tip.textContent=button.dataset.preview;tip.hidden=false;
  button.setAttribute('aria-describedby',tip.id);
  const rect=button.getBoundingClientRect(),{width,height}=tip.getBoundingClientRect();
  const x=rect.left+(rect.width-width)/2,y=rect.bottom+height+16<=innerHeight?rect.bottom+8:rect.top-height-8;
  tip.style.left=Math.max(8,Math.min(x,innerWidth-width-8))+'px';
  tip.style.top=Math.max(8,Math.min(y,innerHeight-height-8))+'px';
 }
 function leave(event){
  if(anchor?.contains(event.target)&&!anchor.contains(event.relatedTarget))hide();
 }
 document.addEventListener('pointerover',show);
 document.addEventListener('pointerout',leave);
 document.addEventListener('focusin',show);
 document.addEventListener('focusout',leave);
 document.addEventListener('scroll',hide,true);
 document.addEventListener('click',hide,true);
 document.addEventListener('keydown',hide,true);
 window.addEventListener('resize',hide);
 window.addEventListener('blur',hide);
}
