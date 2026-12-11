import {reportedCityMilitary} from './city-military.mjs';

export const offersScoutLesson=(scenario,faction,allAI)=>scenario==='guandu-200'&&faction==='cao'&&!allAI;
const matchesTask=t=>t.faction==='cao'&&t.homeCity==='xuchang'&&t.targetCity==='chenliu';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Only retain observations made by the actual scout on this introductory trip.
export function finishScoutLesson(s,task){
 if(s.campaign.openingScoutLesson!==true||!matchesTask(task))return;
 const contacts=task.contacts.map(c=>{
  const data=c.report.data;
  const troops=c.kind==='city'?reportedCityMilitary(data).troops:
   ['bandit','army'].includes(c.kind)?data.units.reduce((n,u)=>n+u.troops,0):null;
  return {name:c.name,day:c.report.day,troops,kind:c.kind};
 });
 contacts.sort((a,b)=>Number(b.troops!==null)-Number(a.troops!==null));
 s.campaign.openingScoutLesson={day:s.campaign.day,contacts:contacts.slice(0,3)};
}
export function validScoutLesson(c){
 const lesson=c.openingScoutLesson;
 if(lesson===undefined)return true;
 if(!offersScoutLesson(c.scenarioId,c.playerFaction,c.allAI))return false;
 const day=n=>Number.isSafeInteger(n)&&n>=1&&n<=c.day;
 return lesson===true||!!lesson&&day(lesson.day)&&Array.isArray(lesson.contacts)&&lesson.contacts.length<=3&&
  lesson.contacts.every(r=>r&&day(r.day)&&r.day<=lesson.day&&typeof r.name==='string'&&r.name.length<=100&&
   ['city','node','bandit','army'].includes(r.kind)&&(r.troops===null||Number.isSafeInteger(r.troops)&&r.troops>=0));
}
export function scoutLessonStage(s){
 const c=s.campaign,lesson=c?.openingScoutLesson;
 if(!lesson||s.finished||!offersScoutLesson(c.scenarioId,c.playerFaction,c.allAI))return null;
 if(lesson!==true)return 'report';
 if(s.cities.find(city=>city.id==='xuchang')?.owner!=='cao')return 'lost';
 const task=c.scouting.tasks.find(matchesTask);
 if(task)return task.paused?'paused':'outbound';
 if(c.domestic.orders.some(q=>q.kind==='scout'&&q.cityId==='xuchang'&&q.target==='chenliu'&&q.faction==='cao'))return 'queued';
 return c.phase==='planning'?'dispatch':'wait';
}
export function scoutLessonMarkup(s){
 const stage=scoutLessonStage(s);
 if(!stage)return '';
 const messages={dispatch:'从许昌选一名武将，派斥候前往陈留。',queued:'侦察军令已排定，等待执行人出发。',outbound:'斥候正前往陈留，推进日期等待探报。',paused:'许昌正被围攻，侦察暂停。解围后斥候会继续前进。',lost:'许昌已经易主，收复后可重新安排侦察。',wait:'下旬筹划时可从许昌派出斥候。',report:'许昌派往陈留的斥候已完成侦察。'};
 const open=stage==='dispatch'?'<button data-action="scout-open" data-town="xuchang">安排侦察</button>':
  stage==='report'?'<button data-action="opening-scout-report">查看探报</button>':'';
 return `<aside class="opening-scout-lesson" aria-label="首旬目标"><strong>首旬目标 · 侦察陈留</strong><span>${messages[stage]}</span><div>${open}<button data-action="dismiss-scout-lesson">${stage==='report'?'结束目标':'跳过目标'}</button></div></aside>`;
}
export function scoutLessonReport(lesson,date){
 return `<p>${esc(date(lesson.day))} · 许昌至陈留侦察完成</p>${lesson.contacts.map(r=>
  '<p>'+esc(r.name)+' · '+esc(date(r.day))+(r.troops===null?' · 已查勘':' · '+(r.kind==='bandit'?'守兵':'兵力')+' '+r.troops.toLocaleString('zh-CN')+' 人')+'</p>').join('')||'<p>沿途没有新的接触记录。</p>'}<p>结合沿途情报和许昌兵粮，决定下旬出征或继续整备。</p>`;
}
