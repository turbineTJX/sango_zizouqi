import {cityBudget} from './city-budget.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {transferOfficer} from './campaign-personnel.mjs';
import {personnelRouteDays} from './personnel-journey.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {playerFaction} from './player-faction.mjs';
import {isPlanning} from './campaign-state.mjs';
import {assignmentFor} from './domestic-state.mjs';
import {DIRECTIONS} from './domestic-designs.mjs';
import {metricLabel} from './visual-metrics.mjs';

const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt=n=>Math.floor(n).toLocaleString('zh-CN');
const cargo=grain=>({gold:0,grain,manpower:0});

// Use the same carrier, ownership and road restrictions as ordinary transfers.
export function grainSources(state,target){
 const faction=playerFaction(state);
 if(!isPlanning(state)||state.finished||state.campaign.allAI)return [];
 // A last-known flag in the projected map cannot authorize a transfer.
 const owned=new Set(state.cities.filter(c=>c.owner===faction).map(c=>c.id));
 if(!owned.has(target))return [];
 const s=intelligenceWorld(state);
 const sources=[];
 for(const city of s.cities.filter(c=>owned.has(c.id)&&c.id!==target)){
  const stock=Math.floor(city.grain),route=findCampaignRoute(s,city.id,target,faction);
  const people=[];
  let reason=!stock?'无库存':!route?'道路不通':'';
  if(!reason){
   for(const {unit,army} of cityPersonnel(s,city.id)){
    if(army||unit.cityGuard)continue;
    const error=transferOfficer(s,unit.id,target,{cargo:cargo(1),checkOnly:true});
    if(error){reason=error;continue;}
    const job=assignmentFor(s,unit.id);
    people.push({id:unit.id,name:unit.name,troops:unit.troops,wounded:unit.wounded,job:job?DIRECTIONS[job.direction]:''});
   }
   reason=people.length?'':reason||'无可派武将';
  }
  const days=route?personnelRouteDays(s,{location:city.id,unit:{},destination:target,cargo:cargo(1)},route):Infinity;
  sources.push({id:city.id,name:city.name,stock,days,reason,people});
 }
 return sources.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||a.days-b.days||b.stock-a.stock);
}
export function openGrainRelief(s,target){
 return {target,city:null,officer:null,amount:0,sources:grainSources(s,target)};
}
export function selectGrainSource(s,p,id){
 const source=p.sources.find(c=>c.id===id&&!c.reason);
 if(!source)return;
 const gap=cityBudget(s,s.cities.find(c=>c.id===p.target)).fundingShortages.grain;
 Object.assign(p,{city:id,officer:null,amount:Math.min(source.stock,gap)});
}
export function reliefCommand(s,p){
 const source=grainSources(s,p.target).find(c=>c.id===p.city);
 if(!source||source.reason||!source.people.some(u=>u.id===p.officer))return {error:'粮源或押运武将已不可用，请重新选择'};
 if(!Number.isSafeInteger(p.amount)||p.amount<1||p.amount>source.stock)return {error:'请填写库存范围内的运粮数量'};
 return {command:{kind:'transfer',cityId:p.city,officerIds:[p.officer],target:p.target,cargo:cargo(p.amount)}};
}
export function grainReliefView(s,p){
 const target=s.cities.find(c=>c.id===p.target),source=p.sources.find(c=>c.id===p.city);
 const gap=cityBudget(s,target).fundingShortages.grain;
 const rows=p.sources.map(r=>`<button type="button" data-action="grain-source" data-town="${esc(r.id)}" aria-pressed="${r===source}" ${r.reason?'disabled':''}>
  <b>${esc(r.name)}</b><span>${fmt(r.stock)}</span><span>${r.reason?esc(r.reason):'约 '+r.days+' 天'}</span></button>`).join('');
 const options=source?.people.map(u=>`<option value="${esc(u.id)}" ${p.officer===u.id?'selected':''}>${esc(u.name)} · ${u.job||'未任内政'}${u.troops||u.wounded?' · 随行 '+fmt(u.troops+u.wounded)+' 人':''}</option>`).join('');
 const body=`<section class="grain-relief">
  <div class="grain-destination"><strong>收粮 · ${esc(target.name)}</strong><span>库存 ${fmt(target.grain)}</span><b>预计缺粮 ${fmt(gap)}</b></div>
  <div><div class="grain-columns"><b>调出据点</b><b>库存</b><b>在途时间</b></div>
  <div class="grain-sources">${rows||'没有其他己方据点'}</div></div>
  <div class="grain-dispatch">${source?`<h3>${esc(source.name)} → ${esc(target.name)} · 约 ${source.days} 天</h3>
  <label>押运武将<select data-grain-officer><option value="">选择武将</option>${options}</select></label>
  <span>武将与所部将一同调往${esc(target.name)}。</span>
  <label>${metricLabel('粮草')}<input type="number" data-grain-number value="${p.amount}" min="1" step="1" max="${source.stock}" aria-label="运粮数量"></label>
  <input type="range" data-grain-range min="0" max="${source.stock}" value="${p.amount}" aria-label="调整运粮数量">
  <output data-grain-balance>${grainBalance(source,p.amount)}</output>`:
  p.sources.some(r=>!r.reason)?'请从左侧选择调出粮草的据点。':'暂无可用粮源。请核对库存、道路和驻留武将。'}</div></section>`;
 return {body,footer:`<button class="button secondary" data-action="close">取消</button><button class="button primary" data-action="grain-send" ${source&&p.officer&&validAmount(source,p.amount)?'':'disabled'}>确认运粮</button>`};
}
const validAmount=(source,n)=>Number.isSafeInteger(n)&&n>=1&&n<=source.stock;
export function grainBalance(source,amount){
 return validAmount(source,amount)?source.name+' 调出后剩粮 '+fmt(source.stock-amount):'请输入 1 至 '+fmt(source.stock)+' 的整数';
}
export function updateGrainInput(p,el){
 const source=p.sources.find(c=>c.id===p.city);
 if(!source)return;
 const root=el.closest('.modal');
 if(el.matches('[data-grain-officer]'))p.officer=el.value;
 else {
  p.amount=el.valueAsNumber;
  const other=root.querySelector(el.matches('[data-grain-number]')?'[data-grain-range]':'[data-grain-number]');
  other.value=Number.isFinite(p.amount)?p.amount:0;
  root.querySelector('[data-grain-balance]').textContent=grainBalance(source,p.amount);
 }
 root.querySelector('[data-action="grain-send"]').disabled=!p.officer||!validAmount(source,p.amount);
}
