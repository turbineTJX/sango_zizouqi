import {battleDays} from './player-time.mjs';
import {FACTIONS} from './engine.mjs';
import {BATTLE_LOG_KINDS} from './battle-log.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pattern=v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function reportFormatter(names){
 const people=[...new Set(names.filter(Boolean))].sort((a,b)=>b.length-a.length),tokens=new RegExp('('+[...people.map(pattern),'「[^」]+」','\\d+(?:\\.\\d+)?%?'].join('|')+')','g');
 const lookup=new Set(people);
 return text=>String(text).split(tokens).map(part=>lookup.has(part)?`<em class="report-person">${esc(part)}</em>`:/^「/.test(part)?`<em class="report-ability">${esc(part)}</em>`:/^\d/.test(part)?`<strong class="report-value">${esc(part)}</strong>`:esc(part)).join('');
}
export function reportText(text,names=[]){
 return reportFormatter(names)(text);
}

export function battleLogFilters(filter,action){
 return Object.entries(BATTLE_LOG_KINDS).map(([key,name])=>`<button data-action="${action}" data-kind="${key}" aria-pressed="${key===filter}">${name}</button>`).join('');
}

export function battleJournalMarkup(b,filter='all'){
 const format=reportFormatter(b.sides.flatMap(side=>side.units.map(u=>u.name)));
 return (b.logs||[]).filter(l=>filter==='all'||(l.kind||'event')===filter).map(l=>{
  const side=l.side===0||l.side===1?l.side:null,color=side===null?'#bdc4b2':FACTIONS[b.sides[side]?.faction]?.color||(side===0?'#8ebd78':'#d77c72'),kind=BATTLE_LOG_KINDS[l.kind||'event']||'战况';
  const day=Math.max(1,battleDays(l.tick));
  return `<article class="journal-row compact-journal-row" style="--report-color:${color}" aria-label="交战第${day}天 · ${kind}${side===null?'':side===0?' · 我军':' · 敌军'}"><i class="report-side" title="${side===null?'战况':side===0?'我军':'敌军'}" aria-hidden="true"></i><p>${format(l.text)}</p><time title="交战第${day}天 · ${kind}">${day}天</time></article>`;
 }).join('')||'<p class="muted">暂无记录</p>';
}

// New records are prepended, even when two entries have the same text and tick.
// Read scroll geometry only while visible, and only for a scrolled journal.
const lastRecord=new WeakMap();
export function updateBattleJournal(panel,b,filter='all'){
 const journal=panel.querySelector('#battle-journal');
 const sameFilter=journal.dataset.filter===filter,latest=b.logs?.[0];
 if(sameFilter&&lastRecord.get(journal)===latest)return;
 const filters=panel.querySelector('#battle-log-filters');
 if(!filters.childElementCount)filters.innerHTML=battleLogFilters(filter,'battle-log-filter');
 else if(!sameFilter)for(const button of filters.children)button.setAttribute('aria-pressed',String(button.dataset.kind===filter));
 const top=sameFilter?journal.scrollTop:0,height=top>4?journal.scrollHeight:0;
 journal.innerHTML=battleJournalMarkup(b,filter);
 journal.scrollTop=height?top+journal.scrollHeight-height:0;
 journal.dataset.filter=filter;
 lastRecord.set(journal,latest);
}
