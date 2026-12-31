import {capacityLine,metricLabel} from './visual-metrics.mjs';
import {turnPlan,officerOpenings} from './turn-planning.mjs';
import {ACTIONS,DIRECTIONS,DIRECTION_STATS} from './domestic-designs.mjs';
import {DOMESTIC_STAT_LABELS} from './domestic-cooperation.mjs';
import {CITY_FOCUS,cityFocus,domesticStaffing} from './domestic-staffing.mjs';
import {domesticDirectionTraits,WORK_TRAITS} from './officer-traits.mjs';
import {currentDomesticWork} from './strategic-orders.mjs';
import {remainingDaysText} from './number-rules.mjs';
import {icon} from './ui-icons.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,label,data='',style='secondary')=>`<button type="button" class="button ${style}" data-action="${action}" ${data}>${label}</button>`;
const portrait=u=>`<span class="domestic-slot-portrait" data-art-portrait="${esc(u.id)}"><span>${esc(u.name.slice(-1))}</span></span>`;
const focusTab=({counts:n})=>n.battles?'battles':n.officers?'officers':n.cities?'cities':n.proposals?'proposals':'officers';
const groups=[
 ['officers','武将','people',n=>n?`${n} 名武将尚未受命`:'武将均已受命'],
 ['cities','据点','city',n=>n?`${n} 处据点尚缺委任`:'各地委任已定'],
 ['battles','战场','sword',n=>n?`${n} 处战场尚候军令`:'无未决战事'],
 ['proposals','提议','scroll',n=>n?`武将提议 ${n} 份`:'暂无提议']
];
const symbol=name=>name==='city'?'<i class="plan-gate" aria-hidden="true"></i>':icon(name);
export function turnPlanBadge(s,ui){
 const plan=turnPlan(s,ui);
 if(!plan)return '';
 const {counts:n,ready}=plan;
 const item=(tab,image,label,value='')=>`<button data-action="turn-plan" data-tab="${tab}" title="${label}" aria-label="${label}" aria-haspopup="dialog">${symbol(image)}${value?`<b>${value}</b>`:''}</button>`;
 const items=groups.filter(([key])=>n[key]).map(([key,,image,title])=>item(key,image,title(n[key]),n[key]));
 if(ready)items.unshift(item('ready','check','本旬诸事已定'));
 return `<nav class="turn-plan-badge" aria-label="本旬安排" data-ready="${ready}" aria-live="polite">${items.join('')}</nav>`;
}
// The player chose a person first. Compare real attributes across posts.
// A trait can apply to a direction without applying to its first task.
export function turnPlanDirectionMarkup(s,cityId,unit){
 const choices=Object.entries(DIRECTIONS).map(([direction,name])=>{
  const slots=domesticStaffing(s,cityId,direction);
  const stat=DIRECTION_STATS[direction];
  const traits=domesticDirectionTraits(unit,Object.values(ACTIONS).filter(d=>d.direction===direction));
  const fields=`<b>${esc(name)}</b><span>${esc(DOMESTIC_STAT_LABELS[stat])} <b>${esc(unit[stat]??'—')}</b></span>
   <span class="plan-needed">${traits.map(id=>`<span>${esc(WORK_TRAITS[id].name)}</span>`).join('')}</span>
   <span>${slots.used} / ${slots.limit} 人${capacityLine(slots.used,slots.limit)}</span>`;
  return button('campaign-command-direction',`<span class="unit-facts">${fields}</span>`,
   `data-direction="${direction}" ${slots.remaining?'':'disabled'}`);
 });
 return `<section class="turn-plan" data-plan-officer="${esc(unit.id)}">
  <div class="plan-tools"><button type="button" class="domestic-slot-person" data-action="campaign-person-detail" data-officer="${esc(unit.id)}" aria-label="${esc(unit.name)}">${portrait(unit)}<b>${esc(unit.name)}</b></button></div>
  <div class="command-choices">${choices.join('')}</div></section>`;
}
function officerList(s,plan,query){
 if(!plan.idle.length)return `<p class="plan-empty">${icon('check')} 武将均已受命</p>`;
 const openings=new Map(plan.cities.filter(r=>r.staff.idle.length).map(({city})=>[city.id,officerOpenings(s,city.id).length]));
 return `<div class="plan-tools"><input type="search" data-plan-search placeholder="武将或据点" aria-label="查找武将" value="${esc(query)}">
  ${button('faction-appoint','统一委任','','primary')}</div>
  <div class="turn-people">${plan.idle.map(({unit,city})=>{
  const data=`data-town="${esc(city.id)}" data-officer="${esc(unit.id)}"`;
  const appoint=openings.get(city.id)?button('turn-plan-pick','委任',data+' data-task="domestic"'):'';
  const transfer=plan.cities.length>1?button('turn-plan-pick','调任',data+' data-task="transfer"'):'';
  const search=[city.name,unit.name,unit.courtesy].join(' ');
  return `<article data-plan-person="${esc(search)}" ${search.includes(query.trim())?'':'hidden'}>${portrait(unit)}<b>${esc(unit.name)}</b><span>${esc(city.name)}</span>${appoint}${transfer}</article>`;
 }).join('')}</div><p class="plan-empty">无人可派</p>`;
}
function cityList(plan){
 return plan.cities.map(({city:c,staff,needsStaff,needsGovernor})=>{
  const town=`data-town="${esc(c.id)}"`;
  const governor=needsGovernor?button('turn-plan-pick','任太守',town+' data-task="governor"','primary'):`<span>${staff.governor?'太守 '+esc(staff.governor.name):c.governor?'太守在任':'暂无人选'}</span>`;
  const status=needsStaff?'内政空缺':c.domestic.focus?CITY_FOCUS[cityFocus(c)]:staff.filled?`内政 ${staff.filled}/${staff.total}`:!staff.governor&&!staff.idle.length?'无人可派':'已委任';
  return `<article class="turn-city"><b>${esc(c.name)}</b>${governor}<span class="${needsStaff?'plan-needed':''}">${status}</span>${button('city-domestic','委任',town,needsStaff?'primary':'secondary')}</article>`;
 }).join('')||'<p class="plan-empty">暂无据点</p>';
}
function battleList(plan){
 return plan.battles.map(r=>{
  const attr=`data-battle="${esc(r.id)}"`;
  const entry=r.awaiting?button('campaign-prepare','应战',attr,'primary'):r.appointment?'':button('campaign-history','战况',attr);
  return `<article class="turn-battle"><b>${esc(r.name)}</b><span class="${r.pending?'plan-needed':''}">${r.status}</span>${entry}</article>`;
 }).join('')||'<p class="plan-empty">本势力暂无交战</p>';
}
function proposals(s,plan){
 return plan.proposals.map(({unit,city,from,direction,reason,key})=>{
  const work=currentDomesticWork(s,unit.id),data=`data-key="${esc(key)}"`;
  return `<article class="turn-advice">${portrait(unit)}<div><b>${esc(unit.name)}</b><p>${esc(city.name)}${esc(reason)}，愿改任${DIRECTIONS[direction]}。</p>
   <div class="plan-cost"><span>将解除${DIRECTIONS[from.direction]}委任</span>${work?`<span>在办　${esc(work.title)}</span><span>剩余 ${remainingDaysText(work.remaining)} 天</span><span>已付 ${metricLabel('金')} ${work.cost}</span>`:''}</div></div>
   <div class="turn-advice-actions">${button('turn-plan-keep','维持原任',data)}${button('turn-plan-pick','查看改任',data,'primary')}</div></article>`;
 }).join('')||'<p class="plan-empty">暂无改任提议</p>';
}
export function turnPlanMarkup(s,ui){
 const plan=turnPlan(s,ui);
 if(!plan)return '';
 const {counts:n}=plan,tab=ui.planTab||focusTab(plan);
 const tabs=groups.map(([id,label,image,title])=>{
  const count=n[id]||(id==='proposals'?'0':icon('check'));
  return `<button data-action="turn-plan-tab" data-tab="${id}" aria-pressed="${tab===id}" title="${title(n[id])}" aria-label="${label}，${title(n[id])}"><span>${symbol(image)}${label}</span><b class="${n[id]?'plan-needed':''}">${count}</b></button>`;
 });
 const body=tab==='officers'?officerList(s,plan,ui.planQuery||''):tab==='cities'?cityList(plan):tab==='battles'?battleList(plan):proposals(s,plan);
 return `<section class="turn-plan">
  <nav aria-label="本旬安排分类">${tabs.join('')}</nav>
  ${body}</section>`;
}
