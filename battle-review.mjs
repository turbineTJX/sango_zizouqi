import {battleDays} from './player-time.mjs';

const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=value=>value.toLocaleString('zh-CN');

export function battleReviewMarkup(report,moments=report.moments||[],side=0,sideNames=null){
 const own=report.stats?.[side];
 if(!own)return '';
 const contributions=(report.growth||[]).filter(g=>g.side===side);
 const leaders=[['taken','承伤'],['damage','杀伤']].map(([field,label])=>{
  const best=contributions.reduce((best,g)=>(g.contribution?.[field]||0)>(best?.contribution?.[field]||0)?g:best,null);
  return best?`<span>${esc(best.name)}${label} <b>${fmt(best.contribution[field])}</b></span>`:'';
 }).join('');
 const priority=m=>m.moment==='rout'+side?0:m.moment==='arrival'||m.moment==='command'?1:2;
 const events=[...moments].sort((a,b)=>priority(a)-priority(b)||a.tick-b.tick).slice(0,3).sort((a,b)=>a.tick-b.tick);
 const text=m=>sideNames?m.text.replace(/我军|敌军/g,label=>sideNames[label==='我军'?0:1]):m.text;
 return `<section class="battle-review" aria-label="战局回顾"><p>本方阵亡 <b>${fmt(own.killed)}</b> 人，${own.retainedWounded===undefined?'伤兵':'收回伤兵'} <b>${fmt(own.retainedWounded??own.wounded)}</b> 人</p>${leaders?'<div class="review-contributions">'+leaders+'</div>':''}${events.length?'<h3>关键战况</h3><ol>'+events.map(m=>'<li>第 '+Math.max(1,battleDays(m.tick))+' 天 · '+esc(text(m))+'</li>').join('')+'</ol>':''}</section>`;
}
