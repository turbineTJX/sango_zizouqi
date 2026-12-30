import {integerText} from './number-rules.mjs';
import {siegeAppearance} from './unit-appearance.mjs';
import {combatType,combatFamily} from './troop-equipment.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {COMBAT} from './combat-rules.mjs';
import {observedUnitAction,placeBattleCaptions} from './battle-presentation.mjs';
import {statusIcon} from './status-display.mjs';
import {battleHealth,battleHealthText,battleHealthStyle} from './battle-health-view.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const compact=integerText;
export function battleMapStatusMarkup(statuses){
 const ordered=[...statuses].sort((a,b)=>(a.priority??99)-(b.priority??99));
 return ordered.slice(0,2).map(s=>`<span class="map-status ${esc(s.tone)}" role="img" aria-label="${esc(s.name)}" title="${esc(s.name+'（'+s.time+'）')}">${statusIcon(s.key)}</span>`).join('')+(ordered.length>2?`<span class="map-status-overflow">+${ordered.length-2}</span>`:'');
}
export function battleLabelMarkup(u,b){
 const troop=TROOP_DESIGNS[siegeAppearance(u,b)||combatType(u)],health=battleHealth(u),intent=Math.max(0,Math.min(100,(u.intent||0)/COMBAT.intentCap*100));
 const action=observedUnitAction(b,u);
 return `<span data-art-portrait="${esc(u.id)}" class="portrait ${esc(combatFamily(u))} small"><span>${esc(u.name.slice(-1))}</span><i>${esc(troop.icon)}</i></span><span class="unit-label-copy"><b>${esc(u.name)}<small>${esc(troop.icon)}</small></b><span><span data-roster-troops>${compact(u.hp)}</span><small>战意 ${u.intent||0}</small></span><i class="label-health" style="${battleHealthStyle(health)}" role="progressbar" aria-label="兵力" aria-valuemin="0" aria-valuemax="${health.maximum}" aria-valuenow="${health.current}" aria-valuetext="${battleHealthText(health)}" title="${battleHealthText(health)}"><em style="width:var(--troop-health)"></em></i><i class="label-intent"><em style="width:${intent}%"></em></i><small class="unit-order">${esc(action.text)}${action.targetName?' → '+esc(action.targetName):''}</small>${u.status==='reserve'&&(u.arrivalTick||0)>b.tick?'<small class="reserve-arrival">未抵达</small>':''}</span>`;
}

// Compact identity bars stay just above each troop and move with its model.
export class BattleLabels{
 constructor(board){
  this.board=board;this.root=board.closest('.battle-layout');
  this.arena=board.closest('.arena-page');this.header=this.arena?.querySelector('#battle-header');
  this.enter=e=>{const el=e.target.closest('.unit-nameplate,[data-unit]');this.highlight(el?.dataset.inspect||el?.dataset.unit||null);};
  this.leave=e=>{if(!this.root.contains(e.relatedTarget))this.highlight(null);};
  this.root.addEventListener('pointerover',this.enter);this.root.addEventListener('focusin',this.enter);
  this.root.addEventListener('pointerleave',this.leave);this.root.addEventListener('focusout',this.leave);
  this.moved=e=>{if(!e.target.matches?.('[data-unit]')||!['left','top'].includes(e.propertyName)||this.motionFrame)return;this.motionFrame=requestAnimationFrame(()=>{this.motionFrame=0;this.layout();});};
  this.root.addEventListener('transitionend',this.moved);
  this.positions=new Map();this.resize=new ResizeObserver(()=>this.layout());this.resize.observe(board);
  // The reserve bench can move the centered board without changing its size.
  this.resize.observe(this.root);
  if(this.header)this.resize.observe(this.header);
  this.cues=this.arena?.querySelector('.ability-cues');
  if(this.cues){
   this.cueChange=new MutationObserver(()=>this.layoutCues(this.board.getBoundingClientRect()));
   this.cueChange.observe(this.cues,{childList:true});
  }
  this.watched=new Set();this.unitResize=new ResizeObserver(()=>this.layout());
 }
 highlight(id){this.highlighted=id;for(const el of this.root.querySelectorAll('.unit-nameplate,[data-unit]'))el.classList.toggle('roster-highlight',(el.dataset.inspect||el.dataset.unit)===id);this.onHighlight?.(id);}
 update(units){
  if(!units.some(u=>u.id===this.highlighted))this.highlighted=null;this.highlight(this.highlighted);
  const nodes=[...this.board.querySelectorAll('[data-unit]')];
  for(const el of this.watched)if(!nodes.includes(el)){this.unitResize.unobserve(el);this.watched.delete(el);}
  for(const el of nodes)if(!this.watched.has(el)){this.watched.add(el);this.unitResize.observe(el);}
  const key=JSON.stringify([this.arena?.classList.contains('has-reserve-bench'),nodes.map(el=>[el.dataset.unit,el.style.left,el.style.top,el.querySelector('.unit-map-caption')?.textContent,el.classList.contains('stratagem-affected')])]);
  if(key!==this.layoutKey){this.layoutKey=key;this.layout();}
 }
 layout(){
  const board=this.board.getBoundingClientRect();if(!board.width||!board.height)return;
  // Keep full-size touch targets. Stack the two gauges when a cell is
  // narrower than the normal label. Only the two-line name and troop type
  // in the opening tutorial need the wider format on a phone.
  this.board.classList.toggle('stacked-captions',board.width/14.5<77&&!this.board.querySelector('.lesson-unit-name > span'));
  const entries=[...this.board.querySelectorAll('[data-unit]')].map(el=>{
   const caption=el.querySelector('.unit-map-caption');if(!caption)return null;
   const rect=el.getBoundingClientRect(),y=rect.top-board.top+rect.height/2,rise=this.modelRises?.get(el.dataset.unit);return {id:el.dataset.unit,caption,x:rect.left-board.left+rect.width/2,y,headY:rise==null?rect.top-board.top:y-rise,width:caption.offsetWidth,height:caption.offsetHeight,portraitWidth:caption.querySelector('.map-portrait-row')?.offsetWidth||0};
  }).filter(Boolean);
  const header=this.header?.getBoundingClientRect();
  const dock=this.root.querySelector('#battle-unit-labels')?.getBoundingClientRect();
  const next=placeBattleCaptions(entries,board.width,board.height,this.positions,{
   top:header?header.bottom-board.top+3:2,
   left:dock?.width?dock.right-board.left+4:2
  });
  this.positions.clear();for(const [id,p]of next)this.positions.set(id,p);
  this.layoutCues(board);
  for(const e of entries){
   const p=this.positions.get(e.id);p.portraitWidth=e.portraitWidth;
   // The model and its fallback have different hit boxes but share a cell center.
   e.caption.style.left=`calc(50% + ${p.x-e.x}px)`;
   e.caption.style.top=`calc(50% + ${p.y-e.y}px)`;
   e.caption.style.transform='none';
   // A hovered order normally sits above the face. At the top, put it on the inboard side.
   const order=e.caption.querySelector('.unit-current-action');
   if(order){
    const nearTop=board.top+p.y-(header?.bottom??board.top)<28;
    order.style.inset=nearTop?(p.x<board.width/2?'50% auto auto calc(100% + 4px)':'50% calc(100% + 4px) auto auto'):'';
    order.style.translate=nearTop?'0 -50%':'';
   }
  }
 }
 layoutCues(board){
  const cards=this.cues?.querySelectorAll('.ability-cue.active');if(!cards?.length)return;
  // Keep the portraits still. When the top row is full on a phone, try
  // the nearest clear strip below it on the same side of the battlefield.
  const area=this.cues.getBoundingClientRect(),arena=this.arena.getBoundingClientRect(),gap=4;
  const dock=this.root.querySelector('#battle-unit-labels')?.getBoundingClientRect();
  const obstacles=[...this.positions.values()].map(p=>({
   left:board.left+p.x-gap,right:board.left+p.x+p.width+gap,top:board.top+p.y-gap,bottom:board.top+p.y+p.height+gap
  }));
  for(const card of cards){
   const right=card.classList.contains('side-1'),start=area.left+card.offsetLeft,width=card.offsetWidth;
   const edge=right?arena.right-gap:(dock?.right??arena.left)+gap;
   const heights=[area.top,...obstacles.map(p=>p.bottom).filter(y=>y>area.top&&y+area.height<=board.bottom).sort((a,b)=>a-b)];
   card.style.translate='';
   obstacles.sort((a,b)=>right?a.left-b.left:b.right-a.right);
   for(const y of heights){
    let x=start;
    for(const p of obstacles){
     if(p.top>=y+area.height||p.bottom<=y)continue;
     if(x+width>p.left&&x<p.right)x=right?p.right:p.left-width;
    }
    if(right?x+width>edge:x<edge)continue;
    card.style.translate=`${x-start}px ${y-area.top}px`;break;
   }
  }
 }
 destroy(){this.resize.disconnect();this.unitResize.disconnect();this.cueChange?.disconnect();this.watched.clear();cancelAnimationFrame(this.motionFrame);this.root.removeEventListener('transitionend',this.moved);this.root.removeEventListener('pointerover',this.enter);this.root.removeEventListener('focusin',this.enter);this.root.removeEventListener('pointerleave',this.leave);this.root.removeEventListener('focusout',this.leave);}
}
