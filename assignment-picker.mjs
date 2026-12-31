import {officerFace} from './page-visuals.mjs';
import {columnHeader} from './column-help.mjs';
import {treasureSlot,treasureInSlot} from './treasure-equipment.mjs';
import {treasureDesign} from './data/design/treasures.mjs';
import {percentText} from './number-rules.mjs';
import {playerFaction} from './player-faction.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {decisionItem} from './decision-items.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {factionLord} from './talent-core.mjs';
import {campaignOfficers,appointmentDuties,appointmentRestriction} from './strategic-roster.mjs';
import {scoutCandidates,scoutOfficerReason,scoutTargets,scoutSightRange,scoutJourney} from './scouting.mjs';
import {scoutPreviewRoute} from './scouting-state.mjs';
import {diplomaticOfficerCandidates,envoyOutlook} from './diplomacy.mjs';
import {strategicTraits} from './strategic-traits.mjs';
import {scoutVisits,scoutOpportunities,envoyReturns,opportunityName,opportunityUse} from './city-opportunities.mjs';
import {scoutMethodName,scoutMethod} from './appointment-methods.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {withPlanningQueries} from './planning-queries.mjs';
import {DIPLOMACY_DIRECTIONS,DIPLOMACY_STAT_NAMES} from './data/design/diplomacy-rules.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {diplomaticTraits,diplomaticTraitProfile} from './diplomatic-traits.mjs';
import {abilityButton} from './ability-reference.mjs';
import {sortRows,sortHeader} from './list-sort.mjs';
import {cityStaffStatus} from './domestic-feedback.mjs';
import {CAMPAIGN_TIME} from './combat-rules.mjs';
import {nodeKindName} from './map-node-data.mjs';
import {treasureBondPreview,treasureRecipient,grantTreasure} from './treasures.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const assignmentField=(id,label,value,{kind,direction='',disabled=false,selection=''}={})=>`<label class="strategy-field">${label}<button type="button" id="${id}" class="button secondary map-target-field" data-action="assignment-picker-open" data-kind="${kind}" data-selected="${esc(selection)}" data-direction="${direction}" aria-haspopup="dialog" ${disabled?'disabled':''}>${selection&&value&&kind.endsWith('officer')?officerFace(selection,value,true):esc(value||'选择'+(kind.endsWith('officer')?'武将':kind.endsWith('target')?'终点':'城市'))}</button></label>`;
function unavailableEnvoy(s,r,faction){
 if(r.army)return '随军';
 if(r.unit.scouting)return '侦察中';
 if(r.unit.mission)return '外出中';
 if(r.unit.id===factionLord(s,faction))return '君主';
 if(r.appointments.includes('太守'))return '太守';
 if(s.campaign.domestic.orders.some(q=>q.officerIds.includes(r.unit.id)))return '待执行';
 return '另有安排';
}
export function assignmentCandidates(s,p){
 const own=playerFaction(s),roster=campaignOfficers(s);
 const eligible=p.kind.startsWith('diplomacy-')?new Set(diplomaticOfficerCandidates(s,own,p.direction).map(o=>o.unit.id)):null;
 function reasonFor(r,city){
  if(!eligible)return scoutOfficerReason(s,city,r.unit.id,own,{reassign:true});
  if(!eligible.has(r.unit.id))return unavailableEnvoy(s,r,own);
  const assignment=diplomaticAssignment(s,r.unit.id);
  return assignment?.projectId?'已有外交项目':assignment?.direction===p.direction?'已在此任职':'';
 }
 if(p.kind.endsWith('city'))return s.cities.filter(c=>c.owner===own).map(c=>{
  const candidates=roster.filter(r=>r.location===c.id&&!reasonFor(r,c.id));
  const idle=new Set(cityStaffStatus(s,c).idle.map(o=>o.unit.id));
  return {id:c.id,name:c.name,people:candidates.length,idle:candidates.filter(r=>idle.has(r.unit.id)).length,reason:''};
 });
 if(p.kind==='scout-target')return scoutCandidates(s,p.city,own,{reassign:true}).some(o=>o.unit.id===p.officer)?scoutTargets(s,p.city).map(n=>{
  const trip=scoutJourney(s,p.city,scoutPreviewRoute(s,p.city,n.id,p.draft));
  return {id:n.id,name:n.name,kind:nodeKindName(n),days:trip?.days??'—',gold:trip?.gold??'—',reason:trip?'':'路线不可达'};
 }):[];
 if(p.kind==='treasure-officer')return roster.map(r=>{
  const preview=treasureBondPreview(s,p.treasureId,r.unit);
  const old=treasureInSlot(r.unit,treasureSlot(p.treasureId));
  return {...r,id:r.unit.id,name:r.unit.name,preview,bondChange:preview?.text,equipment:old?treasureDesign(old,s)?.name:null,
   reason:!treasureRecipient(s,r.unit.id,own)?'随军锁定':grantTreasure(s,p.treasureId,r.unit.id,{checkOnly:true})||''};
 });
 return roster.filter(r=>r.location===p.city).map(r=>{
  const reason=reasonFor(r,p.city);
  const range=scoutSightRange(r.unit);
  return {...r,id:r.unit.id,name:r.unit.name,stat:r.unit[p.kind==='scout-officer'?'intellect':DIPLOMACY_DIRECTIONS[p.direction].stat],duration:`${range.min/CAMPAIGN_TIME.daysPerTurn}–${range.max/CAMPAIGN_TIME.daysPerTurn} 回合`,reason};
 });
}
function envoyDetails(r,direction){
 const fields=[['作风',r.method]];
 if(r.reference)fields.push(['参照',envoyExample[direction]+'示例'],['方案','暂无可办']);
 else fields.push(['拟访',r.other],['拟谈',r.terms],['去程',r.travel+'天'],['预计核阅',r.date]);
 fields.push(['洽谈',r.days+'天'],['接洽费',r.fee+'金']);
 const profile=diplomaticTraitProfile(r.unit,direction);
 if(profile.rate!==1)fields.push(['特性效率',percentText(profile.rate)]);
 if(r.introduction){
  const {unit,amount,people}=r.introduction;
  fields.push([unit==='gold'?'已省接洽费':'已省洽谈时间',amount+(unit==='gold'?'金':'天')],
   ['引荐来源',r.routeIntro?'沿途商路':'商人引荐'],['共用一次',r.routeIntro?'本城出使或开市':'本城下一位出发的使臣']);
  for(const id of people)fields.push(['促成人',OFFICER_BY_ID[id].name]);
 }
 for(const kind of r.returns)fields.push(['履约回礼',opportunityName({kind})]);
 return listDetail(r.name+'的出使预估',['项目','预估'],fields,'项',r.style);
}
const envoyExample={friendship:'赠礼',commerce:'购粮',negotiation:'停战'};
function addOutlooks(s,p,rows){
 const cache=new Map();
 for(const r of rows){
  if(p.kind==='scout-officer'){
   const range=scoutSightRange(r.unit),method=scoutMethod(r.unit),normal=range.min+'–'+range.max;
   r.method=scoutMethodName(r.unit);
   const kinds=scoutOpportunities(r.unit);
   r.market=kinds.some(o=>o.kind==='market')?'✓':'—';
   r.survey=kinds.some(o=>o.kind==='survey')?'✓':'—';
   const visits=scoutVisits(r.unit);
   r.visits=visits?visits+'人':'—';
   r.sites=method==='road'?normal:range.max;
   r.roads=method==='site'?normal:range.max;
   r.specialty=strategicTraits(r.unit).find(t=>['surveyRoad','seekPeers'].includes(t.strategic.effect));
  }
  if(p.kind!=='diplomacy-officer'||r.reason)continue;
  const a={officerId:r.id,homeCity:p.city,direction:p.direction,faction:playerFaction(s)};
  const plan=envoyOutlook(s,a,r.unit,cache);
  Object.assign(r,plan,{returns:envoyReturns(r.unit,p.direction),terms:plan.terms||'暂无可办',date:plan.date?campaignDate(s,{day:plan.date}):'—'});
 }
}
export function assignmentPickerMarkup(s,p){
 const officer=p.kind.endsWith('officer'),treasure=p.kind==='treasure-officer',target=p.kind.endsWith('target');
 const scout=p.kind==='scout-officer',envoy=p.kind==='diplomacy-officer';
 const all=assignmentCandidates(s,p);
 if(scout||envoy)withPlanningQueries(s,()=>addOutlooks(s,p,all));
 const benchmark=envoy&&all.some(r=>r.reference)&&!all.some(r=>r.other);
 const duties=officer?appointmentDuties(s,all):null;
 const columns=officer?[['name','武将']]:target?[['name','终点'],['kind','类型'],['days','用时（天）'],['gold','费用（金）']]:[['name','城市'],['people','可选人数'],['idle','空闲']];
 if(treasure&&all.some(r=>r.equipment))columns.push(['equipment','同类装备']);
 if(treasure&&all.some(r=>r.preview))columns.push(['bondChange','羁绊变化']);
 if(scout)columns.push(['stat','智力'],['method','侦察方式'],['market','商路'],['survey','图志'],['visits','访贤'],...(all.some(r=>r.specialty)?[['specialty','特性']]:[]),['sites','据点视野（天）'],['roads','道路视野（天）']);
 if(envoy)columns.push(['stat',DIPLOMACY_STAT_NAMES[DIPLOMACY_DIRECTIONS[p.direction].stat]]);
 if(envoy&&all.some(r=>r.method)){
  columns.push(['method','出使作风']);
  if(!benchmark)columns.push(['other','拟访'],['terms','预计先谈']);
  if(all.some(r=>r.introduction))columns.push(['introduction','引荐减免']);
  columns.push(['days','洽谈（天）'],['fee','接洽费（金）']);
  if(!benchmark)columns.push(['date','预计核阅']);
  columns.push(['promise','履约回礼']);
  if(all.some(r=>diplomaticTraits(r.unit,p.direction).length))columns.push(['traits','特性']);
 }
 if(treasure)columns.push(['place','所在']);
 if(duties)columns.push(...duties.columns.filter(([key])=>!treasure||key!=='work'||all.some(r=>duties.cell(r.id,key)!=='—')));
 const city=s.cities.find(c=>c.id===p.city);
 const explanations={
  stat:scout?'智力影响侦察留下的视野时长。实际保留多久还要看侦察方式和地点。':envoy?DIPLOMACY_DIRECTIONS[p.direction].name+'使臣的主属性。比较时还要看洽谈天数、接洽费和出使作风。':undefined,
  idle:'尚未受命的武将人数。先从中选人，便可少动原有任命。',
  specialty:'影响侦察视野、带回的机会或访贤人数。点名称可看生效条件。',
  traits:'与本次出使方向有关的特性。点名称可核对费用、效率或履约收益。',
  name:!officer&&!target?'派出执行人的城市。人选来自本城，出发地点也会影响行程。':undefined
 };
 const query=p.query?.trim(),sort=p.sort||(treasure?null:officer?'stat':'name'),direction=p.order||'desc';
 const rows=sortRows(all.filter(r=>!query||[r.name,r.unit?.courtesy].some(n=>n?.includes(query))),sort,direction,(r,k)=>r[k]).sort((a,b)=>Number(!!a.reason)-Number(!!b.reason));
 if(treasure&&!p.sort){
  const gain=r=>r.preview?r.preview.after-r.preview.before:0;
  rows.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||gain(b)-gain(a)||(b.preview?.to||0)-(a.preview?.to||0));
 }
 const selected=all.find(r=>r.id===p.selected&&!r.reason),title=treasure?'选择接收武将':officer?'选择执行人':target?'选择侦察终点':'选择派出城市';
 function cell(r,key){
  if(key==='name'&&officer)return `<button data-action="campaign-person-detail" data-officer="${esc(r.id)}">${officerFace(r.id,r.name,true)}</button>`;
  if(duties&&duties.columns.some(([k])=>k===key))return duties.cell(r.id,key);
  if(key==='specialty')return r.specialty?abilityButton('trait',r.specialty.id,r.specialty.name):'—';
  if(key==='traits')return diplomaticTraits(r.unit,p.direction).map(t=>abilityButton('trait',t.id,t.name)).join('')||'—';
  if(envoy&&key==='method')return r.method?envoyDetails(r,p.direction):'—';
  if(key==='introduction')return r.introduction?'−'+r.introduction.amount+(r.introduction.unit==='gold'?'金':'天'):'—';
  if(key==='promise'&&r.returns?.length){
   const table={title:r.name+'的履约回礼',columns:['回礼','用途'],rows:r.returns.map(kind=>[opportunityName({kind}),opportunityUse({kind})])};
   return '<span class="decision-items">'+r.returns.map((kind,i)=>decisionItem({
    symbol:kind==='letter'?'scroll':'gear',title:table.rows[i][0],facts:[['用途',table.rows[i][1]]],table
   })).join('')+'</span>';
  }
  return esc(r[key]??'—');
 }
 const headers=columns.map(([key,label])=>['name','stat','place','duty','fee','days','kind','gold','people','idle'].includes(key)?sortHeader('assignment',key,label,sort,direction,explanations[key]):columnHeader(label,explanations[key])).join('');
 const intro=all.find(r=>r.routeIntro)||all.find(r=>r.introduction);
 const note=benchmark?`<span class="appointment-note">${envoyExample[p.direction]}示例</span>`:intro?
  listDetail('引荐来源',['项目','内容'],[
   ['来源',intro.routeIntro?'沿途商路':'商人引荐'],...intro.introduction.people.map(id=>['促成人',OFFICER_BY_ID[id].name]),
   ['共用一次',intro.routeIntro?'本城出使或开市':'本城下一位出发的使臣']
  ],'项',intro.routeIntro?'商税法':'商人引荐'):'';
 const body=rows.map(r=>`<tr class="${r.reason?'unavailable':''} ${p.selected===r.id?'selected':''}"><td>${treasure?'<label class="range-hit">':''}<input type="radio" name="assignment-choice" data-assignment-choice="${esc(r.id)}" aria-label="选择${esc(r.name)}" ${p.selected===r.id?'checked':''} ${r.reason?'disabled':''}>${treasure?'</label>':''}${appointmentRestriction(r.reason)}</td>${columns.map(([key])=>`<td>${cell(r,key)}</td>`).join('')}</tr>`).join('');
 return {title,body:`<section class="task-personnel${duties?' post-candidates':''}"><div class="task-personnel-tools">${(scout||envoy)&&city?`<span>所在　${esc(city.name)}</span>`:''}<label>查找<input type="search" data-assignment-query value="${esc(p.query||'')}" placeholder="${officer?'姓名 / 字':'名称'}"></label>${note}</div><div class="task-candidate-list"><table class="personnel-table"><thead><tr>${columnHeader('选择')}${headers}</tr></thead><tbody>${body||`<tr><td colspan="${columns.length+1}">暂无人选或目标</td></tr>`}</tbody></table></div></section>`,footer:`<button class="button secondary" data-action="assignment-picker-cancel">取消</button><button class="button primary" data-action="assignment-picker-confirm" ${selected?'':'disabled'}>确认</button>`};
}
export function selectScoutField(p,field,id){
 if(p[field]===id)return;
 delete p.dispatched;
 p.routeHistory=[];
 if(field==='city')Object.assign(p,{city:id,officer:null,target:null,route:null,waypoints:[],mapUI:null});
 else if(field==='officer')Object.assign(p,{officer:id,target:null,route:null,waypoints:[]});
 else Object.assign(p,{target:id,route:null,waypoints:[]});
}
