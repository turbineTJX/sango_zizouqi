import {percentText} from './number-rules.mjs';
import {playerFaction} from './player-faction.mjs';
import {campaignOfficers,officerWorkMarkup} from './strategic-roster.mjs';
import {scoutCandidates,scoutOfficerReason,scoutTargets,scoutSightRange,scoutJourney} from './scouting.mjs';
import {scoutPreviewRoute} from './scouting-state.mjs';
import {diplomaticOfficerCandidates,envoyOutlook} from './diplomacy.mjs';
import {strategicTraits} from './strategic-traits.mjs';
import {scoutVisits} from './city-opportunities.mjs';
import {scoutMethodName,scoutMethod} from './appointment-methods.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {withPlanningQueries} from './planning-queries.mjs';
import {DIPLOMACY_DIRECTIONS} from './data/design/diplomacy-rules.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {diplomaticTraits,diplomaticTraitProfile} from './diplomatic-traits.mjs';
import {abilityButton} from './ability-reference.mjs';
import {sortRows,sortHeader} from './list-sort.mjs';
import {cityStaffStatus} from './domestic-feedback.mjs';
import {CAMPAIGN_TIME} from './combat-rules.mjs';
import {nodeKindName} from './map-node-data.mjs';
import {treasureRecipient,grantTreasure} from './treasures.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const assignmentField=(id,label,value,{kind,direction='',disabled=false,selection=''}={})=>`<label class="strategy-field">${label}<button type="button" id="${id}" class="button secondary map-target-field" data-action="assignment-picker-open" data-kind="${kind}" data-selected="${esc(selection)}" data-direction="${direction}" aria-haspopup="dialog" ${disabled?'disabled':''}>${esc(value||'选择'+(kind.endsWith('officer')?'武将':kind.endsWith('target')?'终点':'城市'))}</button></label>`;
export function assignmentCandidates(s,p){
 const own=playerFaction(s),roster=campaignOfficers(s);
 if(p.kind.endsWith('city'))return s.cities.filter(c=>c.owner===own).map(c=>({id:c.id,name:c.name,people:roster.filter(r=>r.location===c.id).length,idle:cityStaffStatus(s,c).idle.length,reason:''}));
 if(p.kind==='scout-target')return scoutCandidates(s,p.city,own,{reassign:true}).some(o=>o.unit.id===p.officer)?scoutTargets(s,p.city).map(n=>{
  const trip=scoutJourney(s,p.city,scoutPreviewRoute(s,p.city,n.id,p.draft));
  return {id:n.id,name:n.name,kind:nodeKindName(n),days:trip?.days??'—',gold:trip?.gold??'—',reason:trip?'':'路线不可达'};
 }):[];
 if(p.kind==='treasure-officer')return roster.map(r=>({...r,id:r.unit.id,name:r.unit.name,reason:!treasureRecipient(s,r.unit.id,own)?'随军锁定':grantTreasure(s,p.treasureId,r.unit.id,{checkOnly:true})||''}));
 const eligible=p.kind==='diplomacy-officer'?new Set(diplomaticOfficerCandidates(s,own,p.direction).map(o=>o.unit.id)):null;
 return roster.filter(r=>r.location===p.city).map(r=>{
  const assignment=diplomaticAssignment(s,r.unit.id),reason=p.kind==='scout-officer'?scoutOfficerReason(s,p.city,r.unit.id,own,{reassign:true}):!eligible.has(r.unit.id)?'当前无法委任':assignment?.projectId?'已有外交项目':assignment?.direction===p.direction?'已在此任职':'';
  const range=scoutSightRange(r.unit);
  return {...r,id:r.unit.id,name:r.unit.name,stat:r.unit[p.kind==='scout-officer'?'intellect':DIPLOMACY_DIRECTIONS[p.direction].stat],duration:`${range.min/CAMPAIGN_TIME.daysPerTurn}–${range.max/CAMPAIGN_TIME.daysPerTurn} 回合`,reason};
 });
}
function addOutlooks(s,p,rows){
 const cache=new Map();
 for(const r of rows){
  if(p.kind==='scout-officer'){
   const range=scoutSightRange(r.unit),method=scoutMethod(r.unit),normal=range.min+'–'+range.max;
   r.method=scoutMethodName(r.unit);
   r.finding=method==='both'?'商路与图志，不访贤':method==='road'?'探明商路':scoutVisits(r.unit)>1?'绘制图志、入城可访两人':'绘制图志、入城访贤';
   r.sites=method==='road'?normal:range.max;
   r.roads=method==='site'?normal:range.max;
   r.specialty=strategicTraits(r.unit).find(t=>['surveyRoad','seekPeers'].includes(t.strategic.effect));
  }
  if(p.kind!=='diplomacy-officer'||r.reason)continue;
  const a={officerId:r.id,homeCity:p.city,direction:p.direction,faction:playerFaction(s)};
  const plan=envoyOutlook(s,a,r.unit,cache);
  Object.assign(r,plan,{introduction:plan.introEffect,terms:plan.terms||'暂无可办',date:plan.date?campaignDate(s,{day:plan.date}):'—'});
 }
}
export function assignmentPickerMarkup(s,p){
 const officer=p.kind.endsWith('officer'),treasure=p.kind==='treasure-officer',target=p.kind.endsWith('target'),stat=officer&&!treasure?(p.kind==='scout-officer'?'智力':({politics:'政治',charm:'魅力',intellect:'智力',leadership:'统率',force:'武力'})[DIPLOMACY_DIRECTIONS[p.direction].stat]):null;
 const columns=officer?[['name','武将'],...(stat?[['stat',stat]]:[]),...(p.kind==='scout-officer'?[['method','侦察方式'],['finding','抵达时可办'],['specialty','特性'],['sites','据点视野持续（天）'],['roads','道路视野持续（天）']]:p.kind==='diplomacy-officer'?[['method','出使作风'],['promise','履约后可得'],['other','拟访'],['terms','预计先谈'],['days','洽谈（天）'],['fee','接洽费（金）'],['date','预计核阅']]:[]),['place','所在'],['duty','任职'],['work','事务'],...(p.kind==='diplomacy-officer'?[['traits','特性']]:[])]:target?[['name','终点'],['kind','类型'],['days','用时（天）'],['gold','费用（金）']]:[['name','城市'],['people','武将'],['idle','空闲']];
 const all=assignmentCandidates(s,p);
 if(['scout-officer','diplomacy-officer'].includes(p.kind))withPlanningQueries(s,()=>addOutlooks(s,p,all));
 const benchmark=all.some(r=>r.reference)&&!all.some(r=>r.other);
 if(benchmark)for(const key of ['other','terms','date'])columns.splice(columns.findIndex(c=>c[0]===key),1);
 const usesRoad=all.some(r=>r.routeIntro);
 if(p.kind==='diplomacy-officer'&&all.some(r=>r.introduction))columns.splice(columns.findIndex(c=>c[0]==='promise'),0,['introduction',usesRoad?'出使引荐':'商人引荐']);
 const source=all.find(r=>usesRoad?r.routeIntro:r.introSource)?.introSource;
 const note=benchmark?`暂无合适方案，以${({friendship:'赠礼',commerce:'购粮',negotiation:'停战'})[p.direction]}为例，洽谈不含路程`:usesRoad?source+' · 本城出使与开市共用一次':source?source+' · 仅供本城下一位出发的使臣使用':'预计核阅日期含去程，签约须双方批准';
 const query=p.query?.trim(),sort=p.sort||(officer&&!treasure?'stat':'name'),direction=p.order||'desc';
 const rows=sortRows(all.filter(r=>!query||[r.name,r.unit?.courtesy].some(n=>n?.includes(query))),sort,direction,(r,k)=>r[k]).sort((a,b)=>Number(!!a.reason)-Number(!!b.reason));
 const selected=all.find(r=>r.id===p.selected&&!r.reason),title=treasure?'选择接收武将':officer?'选择执行人':target?'选择侦察终点':'选择派出城市';
 return {title,body:`<section class="task-personnel"><div class="task-personnel-tools"><label>查找<input type="search" data-assignment-query value="${esc(p.query||'')}" placeholder="${officer?'姓名 / 字':'名称'}"></label>${p.kind==='diplomacy-officer'?`<span class="appointment-note">${note}</span>`:''}</div><div class="task-candidate-list"><table class="personnel-table"><thead><tr><th>选择</th>${columns.map(([key,label])=>['work','traits','method','terms','other','date','sites','roads','promise','finding','specialty','introduction'].includes(key)?`<th>${label}</th>`:sortHeader('assignment',key,label,sort,direction)).join('')}</tr></thead><tbody>${rows.map(r=>`<tr class="${r.reason?'unavailable':''} ${p.selected===r.id?'selected':''}"><td><input type="radio" name="assignment-choice" data-assignment-choice="${esc(r.id)}" aria-label="选择${esc(r.name)}" ${p.selected===r.id?'checked':''} ${r.reason?'disabled':''}></td>${columns.map(([key])=>`<td>${key==='work'?officerWorkMarkup(s,r.id):key==='specialty'?(r.specialty?abilityButton('trait',r.specialty.id,r.specialty.name):'—'):key==='traits'?(diplomaticTraits(r.unit,p.direction).map(t=>abilityButton('trait',t.id,t.name)).join(' · ')+(diplomaticTraits(r.unit,p.direction).length?`<small>办理 ${percentText(diplomaticTraitProfile(r.unit,p.direction).rate)}</small>`:''))||'—':key==='name'&&officer?`<button data-action="campaign-person-detail" data-officer="${esc(r.id)}">${esc(r.name)}</button>${r.reason?`<small>${esc(r.reason)}</small>`:''}`:esc(r[key]??'—')}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${columns.length+1}">暂无人选或目标</td></tr>`}</tbody></table></div></section>`,footer:`<button class="button secondary" data-action="assignment-picker-cancel">取消</button><button class="button primary" data-action="assignment-picker-confirm" ${selected?'':'disabled'}>确认</button>`};
}
export function selectScoutField(p,field,id){
 if(p[field]===id)return;
 p.routeHistory=[];
 if(field==='city')Object.assign(p,{city:id,officer:null,target:null,route:null,waypoints:[],mapUI:null});
 else if(field==='officer')Object.assign(p,{officer:id,target:null,route:null,waypoints:[]});
 else Object.assign(p,{target:id,route:null,waypoints:[]});
}
