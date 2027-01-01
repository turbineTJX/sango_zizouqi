import {metropolitanCenter} from './metropolitan-areas.mjs';
import {marchSummary} from './campaign-info-status.mjs';
import {bandIndex,loyaltyText} from './officer-bands.mjs';
import {columnHeader} from './column-help.mjs';
import {icon} from './ui-icons.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {prisonerLink} from './court-view.mjs';
import {talentPanel} from './talent-view.mjs';
import {payrollDirectory} from './payroll-view.mjs';
import {cityStaffStatus} from './domestic-feedback.mjs';
import {playerFaction} from './player-faction.mjs';
import {campaignOfficerCount,campaignOfficers,OFFICER_STATS,officerWorkMarkup} from './strategic-roster.mjs';
import {campaignInfoIndex} from './campaign-info.mjs';
import {mapNode} from './road-network.mjs';
import {armyBattle,isPlanning} from './strategic-campaign.mjs';
import {armyInfoCounts} from './army-details.mjs';
import {sortRows,sortHeader} from './list-sort.mjs';
import {traitChips} from './trait-display.mjs';
import {unitTactics} from './tactics.mjs';
import {officerStratagems,STRATAGEMS} from './stratagems.mjs';
import {abilityButton} from './ability-reference.mjs';
import {ALL_APTITUDES,aptitudeGrade} from './aptitude-display.mjs';
import {hasEquipmentAptitude,troopAptitude} from './tactic-learning.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {personalBondsMarkup} from './bond-display.mjs';
const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const FACTION_DIRECTORIES={city:'据点',army:'军团',officer:'人才',unit:'部队',battle:'战场'};
export const FACTION_DIRECTORY_TITLES={city:'据点一览',army:'军团一览',officer:'人才名册',unit:'部队一览',battle:'战场一览'};
const OFFICER_PAGES={status:'任职',payroll:'薪册',abilities:'能力',aptitudes:'兵种适性',traits:'特性',bonds:'羁绊',tactics:'战法',stratagems:'军略'};
function officerDirectoryMarkup(s,filter){
 const tab=Object.hasOwn(OFFICER_PAGES,filter.tab)?filter.tab:'status',query=(filter.query||'').trim();
 const tabs=`<nav class="directory-tabs" aria-label="人才名册分类">${Object.entries(OFFICER_PAGES).map(([key,label])=>`<button type="button" data-action="officer-directory-tab" data-tab="${key}" aria-pressed="${tab===key}">${label}</button>`).join('')}</nav>`;
 if(tab==='payroll')return `<section class="faction-directory officer-directory" data-directory-kind="officer">${tabs}${payrollDirectory(s,filter)}</section>`;
 const all=campaignOfficers(s),aptitudes=ALL_APTITUDES.filter(([k])=>!TROOP_DESIGNS[k].equipmentSlot||all.some(r=>hasEquipmentAptitude(r.unit,k)));
 const columns={status:[['name','姓名'],['place','所在'],['duty','任职'],['work','事务']],abilities:[['name','姓名'],...OFFICER_STATS,['level','等级'],['loyalty','忠诚']],aptitudes:[['name','姓名'],...aptitudes],traits:[['name','姓名'],['traits','特性']],bonds:[['name','姓名'],['bonds','羁绊']],tactics:[['name','姓名'],['tactics','战法']],stratagems:[['name','姓名'],['stratagems','军略']]}[tab];
 const rows=all.filter(r=>[r.unit.name,r.unit.courtesy,r.place,r.duty].some(v=>String(v||'').includes(query)));
 const sort=columns.some(([k])=>k===filter.sort)?filter.sort:'name',direction=filter.direction||'asc';
 const value=(r,k)=>aptitudes.some(([id])=>id===k)?(TROOP_DESIGNS[k].equipmentSlot&&!hasEquipmentAptitude(r.unit,k)?null:troopAptitude(r.unit,k)):k==='loyalty'?bandIndex('loyalty',s.campaign.domestic.loyalty[r.unit.id]??r.unit.loyalty??85):k==='name'?r.unit.name:r[k]??r.unit[k];
 const cell=(r,k)=>{
  const u=r.unit;
  if(k==='name')return `<button class="personnel-name" data-action="faction-object" data-kind="officer" data-id="${esc(u.id)}"><span class="directory-portrait" data-art-portrait="${esc(u.id)}" data-art-scene="roster" aria-hidden="true"><span>${esc(u.name.slice(-1))}</span></span>${esc(u.name)}</button>`;
  if(k==='loyalty')return loyaltyText(s.campaign.domestic.loyalty[u.id]??u.loyalty??85);
  if(k==='traits')return traitChips(u);
  if(k==='bonds')return personalBondsMarkup(u,null,{compact:true});
  if(tab==='aptitudes')return aptitudeGrade(value(r,k));
  if(k==='tactics')return unitTactics(u).map(t=>abilityButton('tactic',t.id,t.name)).join('')||'—';
  if(k==='stratagems')return officerStratagems(u.id).map(id=>abilityButton('stratagem',id,STRATAGEMS[id].name)).join('')||'—';
  if(k==='work')return officerWorkMarkup(s,u.id);
  return esc(value(r,k));
 };
 return `<section class="faction-directory officer-directory" data-directory-kind="officer">
 ${tabs}
 <div class="directory-toolbar"><label class="strategy-field">查找人才<input id="faction-directory-query" type="search" value="${esc(filter.query||'')}" placeholder="姓名 / 字 / 所在 / 任职"></label>${prisonerLink(s)}<p class="personnel-count" aria-live="polite">${query?`显示 ${rows.length} / ${all.length} 人`:`共 ${all.length} 人`}</p></div>
 <div class="personnel-table-wrap"><table class="personnel-table" data-officer-page="${tab}"><thead><tr>${columns.map(([k,label])=>['work','traits','bonds','tactics','stratagems'].includes(k)?columnHeader(label):sortHeader('faction-directory',k,label,sort,direction,tab==='aptitudes'&&k!=='name'?k==='ship'?'配船后在水面生效。舰船适性越高，攻防和航速越高。上桥或登岸恢复陆军适性。':label+'适性从高到低为 卓绝、精通、熟练、生疏。按计划使用的兵种比较人选。':undefined)).join('')}</tr></thead><tbody>${sortRows(rows,sort,direction,value).map(r=>`<tr>${columns.map(([k])=>`<td${typeof value(r,k)==='number'?' class="numeric"':''}>${cell(r,k)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${columns.length}">没有符合条件的人才。</td></tr>`}</tbody></table></div>
 ${tab==='status'?talentPanel(s):''}</section>`;
}
const cityWorkClass=r=>r.idle>0?'city-needs-work':'city-fully-assigned';
function directoryCities(s){
 const own=playerFaction(s);
 return s.cities.filter(c=>c.owner===own).map(c=>{
  const x=cityStaffStatus(s,c),post=c.citySize==='small';
  return {id:c.id,name:c.name,post,type:post?'府':'主城',troops:c.units.reduce((n,u)=>n+(u.mission?0:u.troops),0),place:post?'属'+metropolitanCenter(s,c).name:c.province,staff:post?'—':x.filled+'/'+x.total,idle:x.idle.length,idleNames:x.idle.map(o=>o.unit.name),governor:post?'—':x.governor?.name||'未任命',grain:c.grain,manpower:c.manpower};
 });
}
function directoryArmies(s){
 const own=playerFaction(s);
 return s.armies.filter(a=>a.faction===own&&!a.disbanded&&!a.defense);
}
function directoryBattles(s){
 const own=playerFaction(s);
 return s.campaign.battles.filter(r=>!r.settled&&r.battle.sides.some(x=>x.faction===own));
}
function directoryUnits(s){
 const own=playerFaction(s);
 return campaignInfoIndex(s).unit.filter(r=>r.faction===own&&!r.personFate);
}
// Only share data within this render of one faction's intelligence view.
export function mapDirectoryData(s){
 const cities=directoryCities(s),armies=directoryArmies(s),battles=directoryBattles(s);
 return {
  cities,armies,battles,
  counts:{city:cities.length,army:armies.length,battle:battles.length},
  idleCities:cities.filter(c=>c.idle>0).length
 };
}
export function factionDirectoryCounts(s,directory){
 return {...directory.counts,officer:campaignOfficerCount(s),unit:directoryUnits(s).length};
}
function fieldRows(s,kind,directory){
 const town=id=>mapNode(s,id)?.name||'途中';
 if(kind==='army')return (directory?.armies??directoryArmies(s)).map(a=>{
  const {soldiers,unitCount}=armyInfoCounts(s,a);
  const status=armyBattle(s,a.id)?'交战':a.cooldownDay>s.campaign.day?'休整':a.travel&&a.route.length?(a.banditTarget?'讨伐':'行军'):a.task;
  return {id:a.id,name:a.name,place:a.travel?town(a.travel.from)+' → '+town(a.travel.to):town(a.location),mission:marchSummary(s,a),status,troops:soldiers,count:unitCount,supply:a.supply};
 });
 if(kind==='battle')return (directory?.battles??directoryBattles(s)).map(r=>({id:r.id,name:r.name,place:r.cityId?town(r.cityId):'野战',status:r.awaiting?'待布阵':r.battle.reinforcementCouncil?'援军待部署':s.campaign.allAI?'交战中':r.control==='manual'?'亲自指挥':'委托作战',day:r.startedDay}));
 return [];
}
export function factionDirectoryRows(s,kind){
 if(kind==='city'){
  const counts=new Map();
  for(const {location} of campaignOfficers(s))counts.set(location,(counts.get(location)||0)+1);
  return directoryCities(s).map(c=>({...c,count:counts.get(c.id)||0}));
 }
 if(kind==='officer')return campaignOfficers(s).map(r=>({id:r.unit.id,name:r.unit.name,place:r.place,status:r.status,duty:r.duty,...Object.fromEntries(OFFICER_STATS.map(([k])=>[k,r.unit[k]]))}));
 const town=id=>mapNode(s,id)?.name||'途中';
 if(kind==='unit')return directoryUnits(s).map(r=>({id:r.unit.id,name:r.unit.name,place:r.army?.travel?town(r.army.travel.from)+' → '+town(r.army.travel.to):town(r.unit.mission&&r.stationedCity?r.stationedCity:r.city),army:r.army?.name||(r.unit.mission?'城内独立部队 · 主将外出':'城内独立部队'),type:TROOP_DESIGNS[r.unit.type]?.name,aptitude:troopAptitude(r.unit),troops:r.unit.troops,wounded:r.unit.wounded}));
 return fieldRows(s,kind);
}
const COLUMNS={city:[['name','据点'],['type','类型'],['place','地域'],['troops','驻军'],['count','武将'],['governor','太守'],['staff','内政分工'],['idle','空闲武将'],['grain','粮草'],['manpower','预备兵']],army:[['name','军团'],['place','所在'],['status','状态'],['mission','行军目标'],['count','部队'],['troops','兵力'],['supply','携粮']],officer:[['name','武将'],['place','所在'],['duty','任职'],...OFFICER_STATS],unit:[['name','部队'],['type','兵种'],['aptitude','适性'],['place','所在'],['army','军团'],['troops','兵力'],['wounded','伤兵']],battle:[['name','战场'],['place','地点'],['status','状态'],['day','开战']]};
export function factionDirectoryMarkup(s,kind,filter={}){
 if(kind==='officer')return officerDirectoryMarkup(s,filter);
 const help={
  city:{troops:'该据点驻军的现役兵力，不含外出部队。府归所属主城管理。',count:'当前位于本城的武将数，包括已有职务的武将。能立即补缺的人数请看空闲武将。'},
  army:{mission:'军令的最终目标、下一处途经地和预计剩余天数。讨伐只攻所选贼寨。',name:'本方军团的名称。结合所在和携粮选择要调度的军团。',count:'这支军团拥有的部队数，可用来衡量分兵或合并的余地。',status:'当前的行军、交战或驻守情况，影响能否整军或改派。'},
  battle:{status:'区分等待部署、亲自指挥和委托作战。需要布阵的战场应优先处理。'}
 }[kind];
 const columns=COLUMNS[kind]||COLUMNS.city,all=factionDirectoryRows(s,kind),query=(filter.query||'').trim(),sort=columns.some(([k])=>k===filter.sort)?filter.sort:'name',direction=filter.direction||'asc';
 const rows=sortRows(all.filter(r=>[r.name,r.type,r.place,r.mission,r.status,r.duty,r.army].some(v=>String(v||'').includes(query))),sort,direction,(r,k)=>r[k]);
 const button=(r)=>'<button class="personnel-name" data-action="faction-object" data-kind="'+kind+'" data-id="'+esc(r.id)+'">'+esc(r.name)+'</button>';
 return '<section class="faction-directory" data-directory-kind="'+kind+'"><div class="directory-toolbar"><label class="strategy-field">查找<input id="faction-directory-query" type="search" value="'+esc(filter.query||'')+'" placeholder="名称 / 所在 / 状态"></label><p class="personnel-count">'+rows.length+' / '+all.length+' 项</p></div>'+'<div class="personnel-table-wrap"><table class="personnel-table"><thead><tr>'+columns.map(([k,n])=>sortHeader('faction-directory',k,n,sort,direction,help?.[k])).join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr '+(kind==='city'?'class="'+cityWorkClass(r)+'" data-idle-count="'+r.idle+'"':'')+'>'+columns.map(([k])=>'<td'+(typeof r[k]==='number'&&k!=='day'?' class="numeric"':'')+'>'+(k==='name'?button(r):esc(k==='day'?campaignDate(s,{day:r[k]}):k==='aptitude'?aptitudeGrade(r[k]):r[k]))+'</td>').join('')+'</tr>').join('')+(rows.length?'':'<tr><td colspan="'+columns.length+'">暂无'+FACTION_DIRECTORIES[kind]+'。</td></tr>')+'</tbody></table></div></section>';
}

const idleOfficers=(count,label=count)=>`<span class="idle-mark" title="${count} 名武将尚未受命">${icon('people')}${label}</span>`;
function quickRowContent(s,kind,r){
 if(kind==='city')return `<span class="city-row-top"><b>${esc(r.name)}</b><strong class="city-work-status">${idleOfficers(r.idle)}</strong></span>
  <span class="quick-row-fields"><span>${esc(r.place)}</span><span>${r.post?'府 · 驻军 '+r.troops+' · 粮 '+r.grain:'主城 · 内政 '+r.staff}</span></span>`;
 const details=kind==='army'
  ?`<span>${r.count} 队</span><span>${r.troops.toLocaleString('zh-CN')} 人</span>`
  :`<span>开战 ${campaignDate(s,{day:r.day})}</span>`;
 return `<span class="city-row-top"><b>${esc(r.name)}</b><strong class="city-work-status">${esc(r.status)}</strong></span>
  <span class="quick-row-fields"><span>${esc(r.place)}</span></span>
  ${r.mission?'<span class="quick-row-fields">'+esc(r.mission)+'</span>':''}
  <span class="quick-row-fields">${details}</span>`;
}

export function mapQuickDirectory(s,ui,directory=mapDirectoryData(s)){
 const kind=['city','army','battle'].includes(ui.mapQuickKind)?ui.mapQuickKind:'city',query=ui.mapQuickQueries?.[kind]||'',idleOnly=kind==='city'&&ui.mapCityFilter==='idle';
 const all=kind==='city'?directory.cities:fieldRows(s,kind,directory),term=query.trim();
 const rows=all.filter(r=>(!idleOnly||r.idle>0)&&(!term||[r.name,r.place,r.mission,r.status,...(r.idleNames||[])].some(v=>String(v||'').includes(term))));
 if(kind==='city')rows.sort((a,b)=>Number(b.idle>0)-Number(a.idle>0)||b.idle-a.idle||a.name.localeCompare(b.name,'zh-CN'));
 const selected=kind==='city'?ui.city:kind==='army'?ui.army:ui.directoryBattle;
 const current=rows.find(r=>String(r.id)===String(selected)),battle=kind==='battle'&&current?s.campaign.battles.find(r=>r.id===current.id):null;
 const manage=current&&isPlanning(s)?`<button class="button secondary" data-action="map-quick-manage" data-kind="${kind}" data-id="${esc(current.id)}">管理</button>`:'';
 const appoint=current&&!current.post&&kind==='city'&&isPlanning(s)?`<button class="button primary" data-action="city-idle-assign" data-town="${esc(current.id)}">委任</button>`:'';
 const resume=battle&&isPlanning(s)&&battle.control==='manual'&&s.campaign.resumeId===battle.id;
 const enter=!battle||s.campaign.allAI?'':resume?
  '<span>旬初暂停 · 续战将推进全局</span><button class="button primary" data-action="campaign-begin">开始本旬并续战</button>':
  '<button class="button primary" data-action="campaign-focus" data-battle="'+esc(battle.id)+'" '+(isPlanning(s)?'disabled':'')+'>'+(isPlanning(s)?'旬初暂停，进行后可进入':battle.awaiting?'战前布阵':'进入战场')+'</button>';
 const quick=current?'<div class="map-quick-actions"><b>'+esc(current.name)+'</b>'+(kind==='battle'?enter+'<button class="button secondary" data-action="campaign-history" data-battle="'+esc(current.id)+'">每日战况</button>':'<button class="button primary" data-action="campaign-info-detail" data-kind="'+kind+'" data-id="'+esc(current.id)+'">详情</button>'+manage)+'</div>':'';


 const staff=kind==='city'&&current?`<div class="map-quick-staff"><b>${esc(current.name)}</b>${idleOfficers(current.idle,current.idle?listDetail(current.name+'尚未受命的武将',['序号','姓名'],current.idleNames.map((name,i)=>[i+1,name]),'人',current.idle):0)}<div class="map-staff-actions">${appoint}${manage}<button class="button secondary" data-action="campaign-info-detail" data-kind="city" data-id="${esc(current.id)}">详情</button></div></div>`:'';
 const filters=kind==='city'?`<div class="city-work-filter" aria-label="武将筛选"><button data-action="map-city-filter" data-filter="all" aria-pressed="${!idleOnly}">全部</button><button data-action="map-city-filter" data-filter="idle" title="只看有武将尚未受命的城池" aria-label="只看有武将尚未受命的城池" aria-pressed="${idleOnly}"><span class="idle-mark">${icon('people')}${directory.idleCities}/${all.length}</span></button></div>`:'';
 const row=r=>`<button class="city-directory-item ${kind==='city'?cityWorkClass(r):''} ${String(selected)===String(r.id)?'selected':''}" data-action="map-quick-select" data-kind="${kind}" data-id="${esc(r.id)}" ${kind==='city'?`data-idle-count="${r.idle}"`:''} aria-pressed="${String(selected)===String(r.id)}">${quickRowContent(s,kind,r)}</button>`;
 return '<section class="city-directory map-quick-directory" aria-label="'+(kind==='city'?'自辖据点':'本势力快速选择')+'"><header><h2>'+(kind==='city'?'据点':FACTION_DIRECTORIES[kind])+'</h2><button data-action="map-directory-toggle" aria-label="收起快速选择">×</button></header><nav aria-label="快速选择分类">'+['city','army','battle'].map(k=>'<button data-action="map-quick-open" data-kind="'+k+'" aria-pressed="'+(kind===k)+'">'+(k==='city'?'据点':FACTION_DIRECTORIES[k])+' '+directory.counts[k]+'</button>').join('')+'</nav>'+filters+'<label>查找<input id="map-quick-query" type="search" value="'+esc(query)+'" placeholder="'+(kind==='city'?'城名或武将名':'名称、地点或状态')+'"></label><div class="city-directory-list">'+rows.map(row).join('')+(rows.length?'':'<p>暂无符合条件的'+(kind==='city'?'据点':FACTION_DIRECTORIES[kind])+'。</p>')+'</div>'+staff+(kind==='city'?'':quick)+'<button class="button secondary" data-action="faction-directory" data-kind="'+kind+'">列表</button></section>';
}
