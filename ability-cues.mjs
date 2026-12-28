import {outcomeLines} from './tactic-outcomes.mjs';
import {art} from './art-assets.mjs';
import {officerArtView} from './officer-art-scenes.mjs';
import {TRAIT_DESIGNS} from './data/design/traits.mjs';
import {COMBAT_TACTICS as TACTIC_DESIGNS} from './data/design/s11-signatures.mjs';
import {battleOutcomeTags} from './battle-presentation.mjs';

export function isHighlightedAbility(e){
 if(!e||e.traitEffective===false)return false;
 if(e.lead)return true;
 if(e.abilityKind==='trait')return TRAIT_DESIGNS[e.traitId]?.tier==='专属';
 if(e.ongoing||!e.skill)return false;
 const tactic=Object.values(TACTIC_DESIGNS).find(t=>t.name===e.label);
 return !!(tactic&&(tactic.special||tactic.learningTier==='high')||e.combo||e.comboLevel>=2);
}

// Presentation clock only: never consumes RNG, changes initiative, or pauses combat.
export class AbilityCues {
 constructor(root=null){this.root=root;this.reset();}
 reset(){this.active=[null,null];this.waiting=[[],[]];this.serial=0;this.renderKey='';if(this.root)this.root.replaceChildren();}
 push(events,clock){
  const e=events[0];if(!isHighlightedAbility(e))return;
  const side=e.side||0,key=`${side}:${e.from}:${e.label}`,trait=e.abilityKind==='trait';
  const cue={key,events,side,trait,name:e.name,label:e.label,from:e.from,tick:e.tick,count:1,occurred:clock,start:clock,duration:3000,serial:++this.serial};
  const existing=[this.active[side],...this.waiting[side]].find(c=>c?.key===key);
  if(existing){existing.count++;existing.events=events;existing.tick=e.tick;existing.occurred=clock;existing.serial=++this.serial;return;}
  if(!this.active[side])this.active[side]=cue;
  else{this.waiting[side].push(cue);this.waiting[side]=this.waiting[side].slice(-4);}
 }
 advance(clock){
  for(const side of [0,1])if(this.active[side]&&clock-this.active[side].start>=this.active[side].duration){
   this.waiting[side]=this.waiting[side].filter(c=>clock-c.occurred<6000);
   this.active[side]=this.waiting[side].shift()||null;
   if(this.active[side])this.active[side].start=clock;
  }
  this.render();
 }
 render(){
  if(!this.root)return;
  const key=this.active.map(c=>c?.serial||0).join(':')+':'+this.waiting.map(q=>q.length).join(':');if(key===this.renderKey)return;this.renderKey=key;
  this.root.replaceChildren();
  for(const side of [0,1]){
   const cue=this.active[side],card=document.createElement('button');card.type='button';card.className=`ability-cue side-${side}${cue?' active':''}${cue?.count===1?' reveal':''}`;
   card.dataset.action='battle-panel';card.dataset.panel='events';
   if(!cue){card.disabled=true;card.textContent=(side?'敌军':'我军')+' · 等待发动';this.root.append(card);continue;}
   const portrait=document.createElement('span');portrait.className='ability-portrait';portrait.textContent=cue.name?.slice(0,1)||'将';
   const entry=art.resolvePortrait(cue.from,'battle');
   if(entry){
    const img=document.createElement('img');img.alt='';
    if(entry.view.reusable&&entry.framing==='full'){
     // Use the command pose's face in the small cue, keeping the cut-in half length.
     const [x,y,w,h]=officerArtView(entry,entry.scene,'portrait').crop;
     Object.assign(img.style,{inset:'auto',left:'50%',top:-100*y/h+'%',height:100/h+'%',width:'auto',maxWidth:'none',maxHeight:'none',transform:`translateX(${-100*(x+w/2)}%)`});
    }else if(entry.width>entry.height*1.15)portrait.dataset.artShape='wide';
    img.onload=()=>{portrait.firstChild.nodeValue='';portrait.classList.add('loaded');};
    img.onerror=()=>img.remove();portrait.append(img);img.src=entry.url;
   }
   const body=document.createElement('span');body.className='ability-body';
   const owner=document.createElement('span');owner.className='ability-owner';owner.textContent=`${side?'敌军':'我军'} · ${cue.name}`;
   const title=document.createElement('strong');title.textContent=cue.label;
   const kind=document.createElement('span');kind.className='ability-kind';kind.textContent=(cue.events[0].lead?'点将':cue.trait?'特性':'战法')+(cue.count>1?' ×'+cue.count:'');
   const detail=document.createElement('span');detail.className='ability-detail';
   const outcomes=[...battleOutcomeTags(cue.events).values()],names=[...new Set(outcomes.map(o=>o.name))],tags=[...new Set(outcomes.flatMap(o=>o.tags))];
   detail.textContent=outcomes.length?[names.join('、'),tags.slice(0,2).join(' · '),outcomes.reduce((n,o)=>n+(o.damage||0),0)?'损兵 '+outcomes.reduce((n,o)=>n+(o.damage||0),0):'',outcomes.reduce((n,o)=>n+(o.healing||0),0)?'救治 '+outcomes.reduce((n,o)=>n+(o.healing||0),0):''].filter(Boolean).join(' · '):outcomeLines(cue.events).join(' / ');
   if(cue.events[0].lead)detail.textContent=cue.events.length+' 队 · '+cue.events[0].text;
   const hint=document.createElement('span');hint.className='ability-hint';hint.textContent=`点击暂停查看${this.waiting[side].length?' · 另有'+this.waiting[side].length+'项':''}`;
   body.append(owner,title,kind,detail,hint);card.append(portrait,body);card.title=`${owner.textContent}「${cue.label}」\n${detail.textContent}`;card.setAttribute('aria-label',card.title+' · 暂停查看');this.root.append(card);
  }
 }
 draw(){ /* Source movement belongs to the troop, with one compact card above the board. */ }
}
