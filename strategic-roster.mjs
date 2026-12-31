import {bandIndex,loyaltyText,loyaltyLoss,relationText} from './officer-bands.mjs';
import {opportunityName,opportunityBenefit,opportunityUse} from './city-opportunities.mjs';
import {proposedPay} from './talent-view.mjs';
import {governorDismissalLoss} from './campaign-personnel.mjs';
import {icon} from './ui-icons.mjs';
import {administrationStyle} from './appointment-methods.mjs';
import {supervisionProfile,supervisionLabel,supervisionBonus} from './governor-supervision.mjs';
import {columnHeader,columnHelp} from './column-help.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {cooperationProfile,pairFactor,constructionHelp,progressHelp,compatibilityInfo,cooperationSavingRate,specialistSaving} from './domestic-cooperation.mjs';
import {socialOutlook} from './officer-reactions.mjs';
import {DOMESTIC_COOPERATION_RULES as COOP} from './data/design/domestic-actions.mjs';
import {cityIncomeBreakdown} from './economy.mjs';
import {officerItem} from './decision-items.mjs';
import {remainingDaysText,integerText,signedGainText} from './number-rules.mjs';
import {domesticStaffing,domesticAssignmentError} from './domestic-staffing.mjs';
import {scoutAssignment} from './scouting-state.mjs';
import {abilityButton} from './ability-reference.mjs';
import {mapNode} from './road-network.mjs';
import {DIRECTION_STATS} from './domestic-designs.mjs';
import {playerFaction} from './player-faction.mjs';
import {siegeDefenseCandidates} from './siege-defense.mjs';
import {relationshipInfo} from './relationships.mjs';
import {sortRows,sortHeader,sortButton} from './list-sort.mjs';
import {officerRecommendation,compareRecommendations} from './officer-recommendation.mjs';
import {withPlanningQueries} from './planning-queries.mjs';
import {domesticDirectionTraitCatalog,WORK_TRAITS} from './officer-traits.mjs';
import {missionStatus} from './officer-missions.mjs';
import {isTransport,remainingPersonnelDays} from './personnel-movement.mjs';
import {personnelPosition} from './campaign-info-status.mjs';
import {cityUnitRows} from './city-units.mjs';
import {TROOPS} from './engine.mjs';
import {troopAptitude} from './tactic-learning.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {unitTactics} from './tactics.mjs';
import {currentDomesticWork,strategicOrderLabel} from './strategic-orders.mjs';
import {residentOfficer} from './city-personnel.mjs';
import {cityStaffStatus} from './domestic-feedback.mjs';
import {ACTIONS,DIRECTIONS,actionName,assignmentFor,canTrain,domesticOutlook,domesticConfidence} from './domestic.mjs';
import {isPlanning,armyBattle} from './strategic-campaign.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {DIPLOMACY_DIRECTIONS} from './data/design/diplomacy-rules.mjs';
import {aptitudeColumns,aptitudeGrade} from './aptitude-display.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const OFFICER_STATS=[['leadership','统率'],['force','武力'],['intellect','智力'],['politics','政治'],['charm','魅力']];
import {watchOfficers} from './war-recovery.mjs';
// A count and a full roster must include the same people, including officers
// still returning from a dissolved army. Only the roster needs job descriptions.
function officerGroups(s){
 const own=playerFaction(s);
 const stationed=cityUnitRows(s).filter(o=>o.faction===own);
 const armies=s.armies.filter(a=>a.faction===own&&!a.disbanded);
 const returning=s.armies.filter(a=>a.disbanded).flatMap(a=>a.returningOfficers||[]);
 const idle=[...s.campaign.idle,...returning].filter(o=>o.faction===own);
 return {stationed,armies,idle};
}
export function campaignOfficerCount(s){
 const {stationed,armies,idle}=officerGroups(s);
 const ids=new Set(stationed.map(o=>o.unit.id));
 for(const a of armies)for(const unit of a.units)ids.add(unit.id);
 for(const o of idle)ids.add(o.unit.id);
 return ids.size;
}
export function campaignOfficers(s){
 const {stationed,armies,idle}=officerGroups(s);
 const town=id=>mapNode(s,id)?.name||'—',rows=new Map();
 const guard=new Set(s.cities.filter(c=>c.owner===playerFaction(s)).flatMap(c=>watchOfficers(c,s).map(u=>u.id)));
 const appointments=id=>{const a=assignmentFor(s,id),d=diplomaticAssignment(s,id);return [s.cities.some(c=>c.governor===id)?'太守':'',guard.has(id)&&!a&&!d&&!scoutAssignment(s,id)?'轮值守备':'',a?DIRECTIONS[a.direction]+'负责人':'',scoutAssignment(s,id)?'侦察负责人':'',d?DIPLOMACY_DIRECTIONS[d.direction].name+'使臣':''].filter(Boolean);};
 for(const o of stationed){
  const jobs=appointments(o.unit.id);
  rows.set(o.unit.id,{...o,home:o.unit.homeCity,place:town(o.location),status:'驻城部队',duty:jobs.join(' · ')||'—',appointments:jobs});
 }
 for(const a of armies)for(const unit of a.units){
  const moving=!!a.travel,battle=armyBattle(s,a.id);
  const roles=[a.leader===unit.id?'军团长':'',a.advisor===unit.id?'军师':''].filter(Boolean);
  const jobs=appointments(unit.id);
  rows.set(unit.id,{unit,location:moving?null:a.location,home:unit.homeCity,place:moving?`${town(a.travel.from)} → ${town(a.travel.to)}`:town(a.location),status:battle?'交战':moving?'行军':a.route.length?'待出征':'驻军',duty:[roles.join(' / ')||'随军',a.name,...jobs].join(' · '),appointments:jobs,army:a});
 }
 for(const o of idle){
  const duty=assignmentFor(s,o.unit.id),governor=s.cities.find(c=>c.governor===o.unit.id),returning=!s.campaign.idle.includes(o);
  const place=o.journey?.blocked?personnelPosition(o,town):o.destination?`${town(o.location)} → ${town(o.destination)}（${remainingPersonnelDays(s,o)}天）`:town(o.location);
  rows.set(o.unit.id,{unit:o.unit,location:o.destination||o.retreating||returning?null:o.location,home:o.unit.homeCity,place,status:returning?'待返城':o.retreating?(o.journey?.blocked||'撤离'):o.destination?(isTransport(o)?'运输':'调任'):governor?'太守':duty?'内政':'待命',duty:[governor?'太守':'',duty?DIRECTIONS[duty.direction]+'负责人':''].filter(Boolean).join(' · ')||'—',appointments:appointments(o.unit.id),idle:o,returning});
 }
 for(const r of rows.values())if(r.unit.mission){const m=r.unit.mission;r.location=m.route.length?null:m.location;r.place=town(m.location)+(m.route.length?' → '+town(m.route[0]):'');r.status=missionStatus(m);r.duty=m.type==='diplomacy'?'外交事务':'外出人才任务';}
 for(const r of rows.values()){const t=scoutAssignment(s,r.unit.id);if(t){r.status='工作中 · 侦察';r.duty='侦察负责人 · '+town(t.targetCity);}}
 const idleIds=new Set(s.cities.filter(c=>c.owner===playerFaction(s)).flatMap(c=>cityStaffStatus(s,c).idle.map(o=>o.unit.id)));
 for(const r of rows.values()){
  r.availableIdle=idleIds.has(r.unit.id);
  if(r.unit.mission||r.unit.scouting||r.army)continue;
  if(r.returning)r.duty='返城';
  else if(r.idle?.destination||r.idle?.retreating){
   const kind=r.idle.retreating?'撤离':isTransport(r.idle)?'运输':'调任';
   r.duty=r.idle.journey?.blocked?kind+' · '+r.idle.journey.blocked:kind;
  }
  else r.duty=r.appointments.join(' · ')||(r.availableIdle?'空闲':[s.campaign.domestic,s.campaign.diplomacy].some(d=>d.orders.some(q=>q.officerIds.includes(r.unit.id)))?'待执行命令':'待出征');
 }
 return [...rows.values()];
}
export function pickerReason(s,row,pick){
 if(s.finished)return '本局已结束';
 if(!isPlanning(s)&&pick.task!=='defense')return '执行中';
 if(row.returning)return '待返城';
 if(row.unit.scouting&&pick.task!=='expedition')return '侦察中';
 if(pick.task==='domestic'&&pick.direction){const error=domesticAssignmentError(s,pick.city,pick.direction,[...new Set([...(pick.selected||[]),row.unit.id])]);if(error)return error;}
 if(row.unit.mission){if(!['transfer','domestic','expedition'].includes(pick.task))return '外出中';return row.unit.mission.homeCity===pick.city?'':'不属于本城';}
 if(row.idle?.retreating)return '撤离途中';
 if(row.idle?.destination)return '调任途中';
 if(row.location!==pick.city)return '不在本城';
 const c=s.cities.find(c=>c.id===pick.city);
 if(c?.owner!==playerFaction(s))return '非己方据点';
 if(!residentOfficer(s,row.unit.id)&&!(pick.task==='defense'&&row.army?.defense))return row.status+'中';
 if(pick.task==='transfer'&&row.army)return '随军中';
 if(pick.task==='transfer'&&s.cities.some(c=>c.governor===row.unit.id))return '须先解除太守';
 if(pick.task==='draft'){
  if(row.army||row.cityUnit)return '已编制部队';
  if(s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===c.id))return '围城期间不可编制';
  if(!canTrain(c,row.unit.type))return '本城未解锁兵种';
 }
 if(pick.task==='defense'&&row.army&&!siegeDefenseCandidates(s,pick.city).some(o=>o.unit.id===row.unit.id))return '已参加守城编组';
 if(pick.task==='expedition'){if(row.army)return '已在军团中';if(s.campaign.domestic.orders.some(q=>q.kind==='expedition'&&q.officerIds.includes(row.unit.id)))return '已编入待出征命令';}
 if(pick.task==='domestic'&&assignmentFor(s,row.unit.id)?.direction===pick.direction)return '已在此任职';
 if(pick.task==='governor'&&c.governor===row.unit.id)return '现任太守';
 return '';
}
export const pickerTitle=p=>({governor:'任命太守',domestic:'委任'+DIRECTIONS[p.direction]+'负责人',defense:'战前编制守城部队',draft:'守城编制',transfer:'调任武将',expedition:'编组出征'}[p.task]);
export function officerWorkMarkup(s,id){
 if(!s.campaign?.domestic)return '—';
 const work=currentDomesticWork(s,id),order=s.campaign.domestic.orders.find(q=>q.officerIds.includes(id));
 return (work?`${esc(work.title)}<small>还需 ${remainingDaysText(work.remaining)} 天${work.paused?' · 暂停':''}</small>`:'—')+(order?`<small class="queued-duty">待执行：${esc(strategicOrderLabel(s,order))}</small>`:'');
}
export function appointmentRestriction(reason){
 if(!reason)return '';
 const short={'已在此任职':'在任','现任太守':'现任','已有外交项目':'出使中','已在军团中':'随军',
  '须先结束外交事务':'外交中','已有军事计划':'军务中','本局已结束':'已结束','不属于本城':'异地'};
 return `<span class="appointment-limit" aria-label="${esc(reason)}">${esc(short[reason]||reason)}</span>`;
}
// Use one field per fact for all strategic appointment lists. Empty time,
// pause and follow-up columns are omitted when nobody has work in progress.
export function appointmentDuties(s,rows){
 const byId=new Map();
 for(const r of rows){
  const u=r.unit,id=u.id,work=currentDomesticWork(s,id),order=s.campaign.domestic.orders.find(q=>q.officerIds.includes(id));
  const fields={duty:esc(r.duty||'空闲'),work:'—'};
  if(u.scouting){
   fields.duty='侦察';
   const scout=scoutAssignment(s,id);
   if(scout)fields.work=esc(mapNode(s,scout.targetCity)?.name||'—');
  }else if(r.army&&!u.mission){
   const jobs=[['军团',r.army.name],...r.appointments.map(name=>['任职',name])];
   const roles=[r.army.leader===id?'军团长':'',r.army.advisor===id?'军师':''].filter(Boolean);
   for(const role of roles)jobs.push(['军职',role]);
   fields.duty=[listDetail(u.name+'的任职',['类别','名称'],jobs,'项',roles[0]||'随军'),...roles.slice(1),...r.appointments.map(esc)].join('<br>');
  }else if(!u.mission&&r.appointments?.length>1){
   fields.duty=r.appointments.map(esc).join('<br>');
  }
  if(work){
   const town=s.cities.find(c=>c.id===work.cityId);
   fields.work=esc(actionName(town,work.key));
   fields.remaining=remainingDaysText(work.remaining)+'天';
   if(work.paused)fields.state='暂停';
   else if(u.mission)fields.state=esc(missionStatus(u.mission));
  }
  if(order)fields.queued=esc(strategicOrderLabel(s,order));
  byId.set(id,fields);
 }
 const columns=[['duty','任职'],['work','事务'],['remaining','剩余'],['state','状态'],['queued','待执行']]
  .filter(([key])=>key==='duty'||key==='work'||rows.some(r=>byId.get(r.unit.id)[key]));
 return {columns,cell:(id,key)=>byId.get(id)[key]??'—'};
}
const bonusText=points=>points==null?'—':signedGainText(points)+'%';
function cooperationDetail(s,partner,helper,profile,direction){
 const chance=Math.round(profile.chance*100)+'%',factor=pairFactor(profile);
 const example={...profile,success:true},{distance,growth}=compatibilityInfo(partner,helper);
 const tie=socialOutlook(s,partner.id,helper.id,'cooperation',growth);
 const tasks=Object.values(ACTIONS).filter(d=>d.direction===direction);
 const progress=direction==='technology'?'研究':direction==='military'?'修缮':'';
 const rows=[
  ['经办',partner.name],['协助',helper.name],['交情',relationText(profile.relation)],['相性',distance==null?'未载':profile.affinity+'（距离'+distance+'）'],
  ['协作',chance],
  ['增进',tie.delta?'协作带来实效后，有'+tie.chance+'%的机会增进交情。每对每旬判定一次。':'当前交情无法通过协作提高。'],
  ...(tasks.some(d=>d.cooperation==='quantity')?[['成果',factor>1?'本次按'+factor+'倍计算':'本次增加'+Math.round(profile.gain*100)+'%']]:[]),
  ['施工','额外推进最多'+integerText(constructionHelp(example,100))+'天'],
  ...(factor>1&&tasks.some(d=>['build','research'].includes(d.kind))?[['节支','建设或研究首次实际提速，按多做的工程比例节省，最多为已付费用的'+cooperationSavingRate(profile)+'%。同一笔费用只算一次。']]:[]),
  ...(direction==='military'?[['整补','最多补足本次计划人数。缺额已满时不会多补兵，也不另发奖励。']]:[]),
  ...(progress?[[progress,'当日进度增加'+Math.round(progressHelp(example)*100)+'%']]:[]),
  ...(tasks.some(d=>d.cooperation==='chance')?[['把握','最多增加'+integerText(profile.chanceGain*100)+'个百分点']]:[]),
  ['合拍','两人主属性都达到'+COOP.similarAbility+'、交情尚可且相性距离不超过'+COOP.similarDistance+'，就能加强协作。'],
  ['亲近','交情亲密时，两人主属性达到'+COOP.matchedAbility+'且距离不超过'+COOP.matchedDistance+'也可加强。两人达到'+COOP.excellentAbility+'且距离不超过'+COOP.excellentDistance+'时效果最强。'],
  ['结算','两人实际配对后才判定，每城每方向每旬最多一次。受产能、仓容和剩余工作量限制。']
 ];
 return listDetail('同岗协作预估',['项目','预估'],rows,'项',chance);
}
const workPercent=p=>p===1?'100%':p<.001?'不足0.1%':p>.999?'超过99.9%':Number((p*100).toFixed(1))+'%';
function workChoiceDetail(u,plan){
 if(!plan.alternatives?.length)return null;
 const rows=plan.alternatives.map(p=>[p.label,workPercent(p.probability),p.traits.map(id=>WORK_TRAITS[id].name).join('、')||'—']);
 return listDetail(u.name+(plan.work.urgent?'的紧急事务':'的可办事务'),['事务','先办概率','适用特性'],rows,'项',rows[0][1]);
}
// Keep the comparison cell to the task name. Detail rows use the same read-only estimate.
function outlookDetail(s,u,plan){
 const rows=[['事务',plan.label]];
 if(plan.alternatives?.length)rows.push(['先办概率',workPercent(plan.alternatives[0].probability)+(plan.work.urgent?'（急务优先）':'')]);
 for(const id of plan.traits||[])rows.push([WORK_TRAITS[id].name,WORK_TRAITS[id].description]);
 if(plan.traits?.includes('architect')&&ACTIONS[plan.key]?.kind==='build')rows.push(['完工可省','最多'+specialistSaving(plan.cost)+'金，含协作和完工节省合计不超过已付费用的一半。']);
 if(plan.supervision)rows.push(['太守',OFFICER_BY_ID[plan.supervision.officerId].name],['太守加成',supervisionLabel(plan.supervision,plan.work)]);
 if(plan.approval)rows.push(['审批','待裁']);
 if(plan.needsClue)rows.push(['条件','视当地线索而定']);
 if(plan.amount)rows.push([plan.work.recruitMode?'兵力':plan.key==='buy'?'拟购':'拟售',plan.amount+(plan.work.recruitMode?'人':'粮')]);
 if(plan.chance!=null)rows.push(['办成把握',domesticConfidence(plan.chance)]);
 if(plan.progress!=null)rows.push(['成功推进',plan.progress+'点']);
 const offer=proposedPay(s,plan.work);
 if(offer)rows.push(['拟授官阶',offer[0]],['签约后月俸',offer[1]]);
 if(plan.days!=null)rows.push(['基准工期',remainingDaysText(plan.days)+'天']);
 if(plan.savedDays)rows.push(['已缩短',plan.savedDays+'天']);
 if(plan.cost!=null)rows.push(['支出',plan.cost+'金']);
 const lead=plan.opportunity;
 if(lead)rows.push(['城中机会',opportunityName(lead)],['来源',OFFICER_BY_ID[lead.people.at(-1)].name],['效果',opportunityBenefit(lead)]);
 if(lead?.viaTech)rows.push(['共用一次','也可用于'+opportunityUse(lead)]);
 if(plan.research){
  const {effect,link,cause}=plan.research;
  if(cause)rows.push(['研制缘由',cause.officer+'促成'+cause.name+'，机会还剩'+cause.days+'天']);
  rows.push(['本城研成后',effect]);
  if(link)rows.push(['可用机会',link]);
  if(cause)rows.push(['期限','研制不预留机会。若已另用或过期，须等下次机会。']);
 }
 if(plan.benefit)rows.push(['可能收获',plan.benefit]);
 return rows.length===1?esc(plan.label):listDetail(u.name+'的拟办事务',['项目','预估'],rows,'项',plan.label);
}
export function contactEstimate(plan,s){
 const offer=s&&proposedPay(s,plan.work);
 return `<span class="contact-estimate"><span>预计${esc(plan.label)}</span><span>推进 <b>+${esc(plan.progress)}</b></span><span>把握 <b>${domesticConfidence(plan.chance)}</b></span>${offer?`<span>拟授 ${offer[0]}</span><span>月俸 ${offer[1]}</span>`:''}</span>`;
}
export function officerLineup(s,rows){
 return '<span class="decision-items officer-lineup">'+rows.map(({unit,place,duty,status})=>{
  const work=s&&currentDomesticWork(s,unit.id);
  return officerItem(unit,[['所在',place],['任职',duty],['状态',work?.paused?'暂停':status],
   ['事务',work?.title],['目标',work?.target],['剩余',work?remainingDaysText(work.remaining)+' 天':null],['兵力',unit.troops]]);
 }).join('')+'</span>';
}
export function taskPickerMarkup(s,ui,pick,rows,recs,sort,adapter={}){
 const military=['draft','expedition','defense'].includes(pick.task),main=military&&pick.single,appointment=['domestic','governor'].includes(pick.task),transfer=pick.task==='transfer';
 const keys=pick.task==='domestic'?[DIRECTION_STATS[pick.direction]]:pick.task==='governor'?['politics']:transfer?OFFICER_STATS.map(([key])=>key):military?['leadership','force','intellect']:[],labels=Object.fromEntries(OFFICER_STATS);
 const source=adapter.rows||adapter.roster||campaignOfficers(s),chosen=source.filter(r=>pick.selected.includes(r.unit.id)),multi=!pick.single&&['draft','domestic','expedition','defense'].includes(pick.task);
 const traits=pick.task==='domestic'?domesticDirectionTraitCatalog(Object.values(ACTIONS).filter(d=>d.direction===pick.direction)):appointment?[...new Map(source.filter(r=>r.location===pick.city||r.unit.mission?.homeCity===pick.city).flatMap(r=>officerRecommendation(s,r.unit,pick).traits).map(t=>[t.id,t])).values()]:[];
 const direction=ui.personnel?.direction||'desc',scope=adapter.sortScope||'personnel',context=!adapter.rows,located=context&&(appointment||transfer)&&new Set(rows.map(r=>r.place)).size>1,showTroops=military&&!main;
 const fixedPlace=context&&(appointment||transfer)&&!located&&rows[0]?.place;
 const showTraits=!appointment&&rows.some(r=>recs.get(r.unit.id)?.traits.length);
 const carried=transfer?['troops','wounded'].filter(key=>rows.some(r=>r.unit[key]>0)):[];
 const staffing=pick.task==='domestic'?domesticStaffing(s,pick.city,pick.direction,{replacing:pick.selected}):null;
 const duties=appointment&&context?appointmentDuties(s,rows):null;
 const posts=duties?.columns??(context?[['duty','任职'],['work','事务']]:[]);
 const used=staffing?new Set([...staffing.officerIds,...pick.selected]).size:chosen.length,limit=staffing?.limit??(pick.single||pick.task==='governor'?1:pick.task==='expedition'?(adapter.limit||10):null);
 const count=`<span class="task-personnel-count${limit!==null&&used>=limit?' full':''}" aria-live="polite">${staffing?'人数':'已选'} <b>${used}${limit===null?'':'/'+limit}</b></span>`;
 const city=appointment&&s.cities.find(c=>c.id===pick.city);
 const jobs=pick.task==='governor'?s.campaign.domestic.assignments.filter(a=>a.cityId===city.id&&a.action&&!a.action.paused):[];
 function supervisionTable(u){
  const examples=['fair','cultivate','recruit','exercise','research','reassure'].map(key=>({action:{key,cost:ACTIONS[key].cost,chance:0,recruitMode:'reserve'}}));
  let focus='—',best=null;
  const rows=(jobs.length?jobs:examples).map(({officerId,action})=>{
   const def=ACTIONS[action.key],profile=supervisionProfile(s,city,officerId,action,u);
   const points=supervisionBonus(profile,action);
   if(points!=null&&(best==null||points>best)){
    best=points;
    focus=jobs.length?def.name:DIRECTIONS[def.direction];
   }
   const label=officerId===u.id?'本人办理':supervisionLabel(profile,action);
   return [DIRECTIONS[def.direction],def.name,...(jobs.length?[OFFICER_BY_ID[officerId].name]:[]),label];
  });
  const title=jobs.length?'的在办事务加成':'的加成示例（交情泛泛）';
  const examplesLink=listDetail(u.name+title,['方向','事务',...(jobs.length?['经办人']:[]),'全程加成'],rows,'项',best==null?'明细':bonusText(best));
  return {focus,examples:examplesLink};
 }
 const incumbent=staffing&&s.campaign.domestic.assignments.find(a=>a.cityId===pick.city&&a.direction===pick.direction);
 const partnerId=staffing&&(pick.selected[0]||incumbent?.officerId);
 const partner=partnerId&&source.find(r=>r.unit.id===partnerId&&!r.unit.mission)?.unit;
 const loss=pick.task==='governor'?governorDismissalLoss(s,city):0;
 let selectionEffect=loss?`<span>撤换${esc(OFFICER_BY_ID[city.governor].name)}，${loyaltyLoss(s.campaign.domestic.loyalty[city.governor]??85,loss)}</span>`:'';
 const reason=adapter.reason||(r=>pickerReason(s,r,pick));
 const preview=appointment?withPlanningQueries(s,()=>new Map(rows.map(r=>{
  const u=r.unit,unavailable=reason(r);
  if(unavailable&&unavailable!=='现任太守')return [u.id,null];
  if(pick.task==='governor'){
   const gains=cityIncomeBreakdown(s,city,u).governor;
   const style=administrationStyle(u);
   const policyRows=[['施政倾向',style?.description||'按城中所需']];
   if(recs.get(u.id)?.traits.some(t=>t.id==='architect'))policyRows.push(['营造','图志可加快施工，工匠可协助研究']);
   const policy=listDetail(u.name+'的施政',['项目','效果'],policyRows,'项',style?.name||'因地制宜');
   return [u.id,{policy,...supervisionTable(u),gold:'+'+gains.gold,grain:'+'+gains.grain,manpower:'+'+gains.manpower}];
  }
  const plan=domesticOutlook(s,city,u,pick.direction);
  const skills=plan.traits?.map(id=>traits.find(t=>t.id===id)?.name).filter(Boolean);
  if(chosen.length===1&&chosen[0].unit.id===u.id&&plan.chance!==undefined){
   const time=plan.savedDays?`<span>省时 <b>${plan.savedDays}天</b></span>`:'';
   selectionEffect=(plan.progress==null?`<span>把握 <b>${domesticConfidence(plan.chance)}</b></span>`:'')+time;
  }
  const profile=partner&&u.id!==partner.id&&!u.mission&&cooperationProfile(s,partner,u,{stat:DIRECTION_STATS[pick.direction]});
  const fields={
   work:outlookDetail(s,u,plan),probability:workChoiceDetail(u,plan),cooperation:profile?cooperationDetail(s,partner,u,profile,pick.direction):null,
   supervision:bonusText(supervisionBonus(plan.supervision,plan.work)),skills:skills?.join('、')||'—',
   days:plan.days==null?plan.days:remainingDaysText(plan.days),cost:plan.cost
  };
  if(plan.progress!=null)Object.assign(fields,{progress:'+'+plan.progress,confidence:domesticConfidence(plan.chance)});
  if(plan.opportunity)fields.opportunity=opportunityName(plan.opportunity);
  if(plan.amount)fields.amount=plan.amount+(plan.work.recruitMode?'人':'粮');
  if(plan.approval)fields.approval='待裁';
  return [u.id,fields];
 }))):null;
 const hasField=key=>rows.some(r=>{
  const value=preview.get(r.unit.id)?.[key];
  return value!=null&&value!=='—';
 });
 const columnsForPost=pick.task==='governor'?
  [['policy','施政倾向'],['focus',jobs.length?'在办事务':'示例方向'],['examples','最高加成'],['gold','每旬增金'],['grain','每旬增粮'],['manpower','每旬增兵']]:
  staffing?[
   ['work','预计先办'],
   ...(hasField('progress')?[['progress','推进'],['confidence','把握']]:[]),
   ...(hasField('opportunity')?[['opportunity','机会']]:[]),
   ...(hasField('amount')?[['amount','数量']]:[]),
   ...(hasField('probability')?[['probability','先办概率']]:[]),
   ...([['cooperation','协作'],['supervision','太守加成'],['skills','可用特性'],['days','基准工期（天）'],['cost','支出（金）']].filter(([key])=>hasField(key))),
   ...(hasField('approval')?[['approval','审批']]:[])
  ]:[];
 function outlookCells(id){
  const fields=preview?.get(id);
  return columnsForPost.map(([key])=>{
   const value=fields?.[key]??'—';
   return `<td class="appointment-outlook" data-outlook="${key}">${['work','policy','examples','probability','cooperation'].includes(key)?value:esc(value)}</td>`;
  }).join('');
 }
 const current=incumbent?.direction==='talent'&&source.find(r=>r.unit.id===incumbent.officerId)?.unit;
 const plan=current&&domesticOutlook(s,city,current,'talent');
 const estimate=['hire','persuade'].includes(plan?.key)?'<span>现任 <b>'+esc(current.name)+'</b></span>'+contactEstimate(plan,s):'';
 const compare=partner&&chosen.length!==1&&(!estimate||partner.id!==current.id)?'<span>协作参考 <b>'+esc(partner.name)+'</b></span>':'';
 const recommendationHelp=appointment?'按本职主属性和相关特性排序。相关特性只加一次推荐分，不改变武将属性。对比拟办事务和现职后再决定。':transfer?'按调任或运输速度推荐，有未完成事务时会降低推荐顺位。':'综合统率、武力或智力、兵种适性、兵力和战法数推荐。还要查看自己阵容缺少的兵种和羁绊。';
 const statsHelp=pick.task==='domestic'?DIRECTIONS[pick.direction]+'负责人的主属性。数值越高，越有利于办理本方向事务。比较时还要看预计先办的事项和适用特性。':undefined;
 const heads=columnHeader('任用')+sortHeader(scope,'name','武将',sort,direction)
  +keys.map(k=>sortHeader(scope,k,labels[k],sort,direction,statsHelp)).join('')
  +columnsForPost.map(([,name])=>columnHeader(name)).join('')
  +(main?columnHeader('兵种适性')+columnHeader('带兵上限'):'')
  +(showTroops?sortHeader(scope,'troops','兵力',sort,direction):'')
  +carried.map(k=>sortHeader(scope,k,k==='troops'?'现役':'伤兵',sort,direction,k==='troops'?'调任时随这名武将离城的现役兵。带兵会按运输速度行进，留意原城守备。':'随武将一起转移的伤兵。仅带伤兵也按运输速度行进。')).join('')
  +(located?columnHeader('所在'):'')+posts.map(([,title])=>columnHeader(title)).join('')
  +(showTraits?columnHeader('特性',transfer?'这次运输可用的特性。点名称核对生效条件，其他任职和战斗特性不列在这里。':'这名武将的战斗特性。点名称核对适用的兵种、位置和触发条件。'):'')
  +traits.map(t=>`<th scope="col">${abilityButton('trait',t.id,t.name)}</th>`).join('');
 const cells=rows.map(r=>{
  const u=r.unit,recommendation=recs.get(u.id),unavailable=reason(r);
  const capacityError=staffing&&domesticAssignmentError(s,pick.city,pick.direction,[...new Set([...pick.selected,u.id])]),hint=capacityError===unavailable?'':unavailable;
  const aptitudes=aptitudeColumns(u).map(([id,label])=>esc(label)+' '+aptitudeGrade(troopAptitude(u,id)));
  return `<tr class="${unavailable?'unavailable':''} ${pick.selected.includes(u.id)?'selected':''}"><td>${staffing&&multi?'<label class="range-hit">':''}<input type="${multi?'checkbox':'radio'}" name="personnel-choice" ${adapter.choiceAttribute||'data-personnel-choice'}="${u.id}" aria-label="选择${esc(u.name)}" ${pick.selected.includes(u.id)?'checked':''} ${unavailable?'disabled':''}>${staffing&&multi?'</label>':''}${appointment?appointmentRestriction(hint):''}</td><td><button data-action="${adapter.detailAction||'campaign-person-detail'}" data-officer="${u.id}">${esc(u.name)}</button>${!appointment&&hint?`<small>${esc(hint)}</small>`:''}${military&&!main?`<small>${TROOPS[u.type].name} · ${aptitudeGrade(troopAptitude(u,u.type))}</small>`:''}</td>${keys.map(k=>`<td>${u[k]??OFFICER_BY_ID[u.id]?.[k]??'—'}</td>`).join('')}${outlookCells(u.id)}${main?`<td class="picker-aptitudes">${aptitudes.slice(0,2).join(' · ')}<small>${aptitudes.slice(2,4).join(' · ')}</small>${aptitudes.length>4?`<small>${aptitudes.slice(4).join(' · ')}</small>`:''}</td><td>${troopCapacity(u)}</td>`:''}${showTroops?`<td>${u.troops}</td>`:''}${carried.map(k=>'<td>'+(u[k]??0)+'</td>').join('')}${located?`<td>${esc(r.place||s.cities.find(c=>c.id===r.location)?.name||'—')}</td>`:''}${duties?posts.map(([key])=>'<td>'+duties.cell(u.id,key)+'</td>').join(''):context?`<td>${esc(r.duty||'空闲')}</td><td>${officerWorkMarkup(s,u.id)}</td>`:''}${showTraits?`<td class="picker-relevant-traits">${recommendation.traits.map(t=>abilityButton('trait',t.id,t.name)).join('')||'—'}</td>`:''}${traits.map(t=>`<td class="task-trait-cell">${recommendation.traits.some(x=>x.id===t.id)?`<button type="button" data-action="ability-reference" data-kind="trait" data-id="${esc(t.id)}" aria-label="${esc(u.name)}：${esc(t.name)}，查看效果">●</button>`:''}</td>`).join('')}</tr>`;
 }).join('');
 const columns=2+keys.length+columnsForPost.length+(main?2:0)+Number(showTroops)+carried.length+Number(located)+posts.length+Number(showTraits)+traits.length;
 return `<section class="task-personnel${appointment?' post-candidates':''}"${staffing&&multi?' data-range-selection':''}><div class="task-personnel-heading">${fixedPlace?`<span>所在　${esc(fixedPlace)}</span>`:adapter.title?`<span>${esc(adapter.title)}</span>`:''}${estimate||compare?`<span class="appointment-note">${estimate}${compare}</span>`:''}${count}</div>
 <div class="task-personnel-tools"><label>查找武将<input type="search" ${adapter.queryAttribute||'data-personnel-filter'}="query" value="${esc(ui.personnel?.query||'')}" placeholder="姓名 / 字"></label><span>${sortButton(scope,'recommended','任务推荐',sort,direction)}${columnHelp('任务推荐',recommendationHelp,true)}</span></div>
 <div class="task-selected selection-lineup"><b>${multi?'已选':'人选'}</b>${chosen.length?officerLineup(context?s:null,chosen):staffing&&multi?'<p>拖过任用列框选，或按 Shift 连选</p>':'<p>尚未选定</p>'}${selectionEffect}</div><div class="task-personnel-layout"><div class="task-candidate-list" aria-label="本任务候选武将"><table class="personnel-table"><thead><tr>${heads}</tr></thead><tbody>${cells||`<tr><td colspan="${columns}">没有符合条件的武将。</td></tr>`}</tbody></table></div></div></section>`;
}

export function cityRosterMarkup(s,ui,cityId){
 return campaignRosterMarkup(s,ui,null,{cityId});
}
export function campaignRosterMarkup(s,ui,pick=null,scope=null,roster=campaignOfficers(s)){
 const all=scope?roster.filter(r=>r.location===scope.cityId):roster,filter=scope?{...ui.personnel,city:scope.cityId}:ui.personnel||{};
 const dutyFilter=filter.status==='待命'?'空闲':filter.status;
 let rows=all.filter(r=>(!filter.city||r.location===filter.city||pick&&r.unit.mission?.homeCity===filter.city)&&(!dutyFilter||(dutyFilter==='空闲'?r.availableIdle:dutyFilter==='随军'?!!r.army:dutyFilter==='内政'?r.appointments.some(x=>x.endsWith('负责人')&&x!=='侦察负责人'):r.duty.includes(dutyFilter)))&&(!filter.query||[r.unit.name,r.unit.courtesy,...(OFFICER_BY_ID[r.unit.id]?.aliases||[])].some(n=>n?.includes(filter.query.trim()))));
 const sort=filter.sort==='recommended'&&!pick?'politics':filter.sort==='status'?'duty':filter.sort||(pick?'recommended':'politics'),direction=filter.direction||'desc';
 const recommend=()=>new Map(rows.map(r=>[r.unit.id,officerRecommendation(s,r.unit,pick)]));
 const recommendations=pick?.task==='domestic'?withPlanningQueries(s,recommend):pick?recommend():new Map();
 const value=(r,key)=>key==='recommended'?recommendations.get(r.unit.id)?.score:key==='traits'?recommendations.get(r.unit.id)?.traits.length:key==='loyalty'?bandIndex(key,s.campaign.domestic.loyalty[r.unit.id]??r.unit.loyalty??85):['place','duty'].includes(key)?r[key]:r.unit[key]??OFFICER_BY_ID[r.unit.id]?.[key];
 rows=sort==='recommended'&&pick?[...rows].sort((a,b)=>compareRecommendations({unit:a.unit,recommendation:recommendations.get(a.unit.id)},{unit:b.unit,recommendation:recommendations.get(b.unit.id)})*(direction==='asc'?-1:1)):sortRows(rows,sort,direction,value);
 if(pick){
  const reasons=new Map(rows.map(r=>[r,pickerReason(s,r,pick)])),reason=row=>reasons.get(row);
  rows.sort((a,b)=>Number(!!reason(a))-Number(!!reason(b)));
  return taskPickerMarkup(s,ui,pick,rows,recommendations,sort,{roster,reason});
 }
 const idle=all.filter(r=>r.availableIdle).length;
 return `<div class="personnel-summary"><b>${scope?esc(s.cities.find(c=>c.id===scope.cityId)?.name)+'武将':'麾下武将'} ${all.length}</b><span class="idle-mark" title="尚未受命">${icon('people')}<strong class="idle-officer-count">${idle}</strong></span><span class="idle-mark" title="已有任命或军令">${icon('check')}${all.length-idle}</span></div>
 <div class="personnel-toolbar"><label>姓名<input type="search" data-personnel-filter="query" value="${esc(filter.query||'')}" placeholder="姓名 / 字"></label>${scope?'':`<label>所在据点<select data-personnel-filter="city"><option value="">全部据点（含途中）</option>${s.cities.filter(c=>c.owner===playerFaction(s)||all.some(r=>r.location===c.id)).map(c=>`<option value="${c.id}" ${filter.city===c.id?'selected':''}>${esc(c.name)}（${all.filter(r=>r.location===c.id).length} 人）</option>`).join('')}</select></label>`}<label>任职<select data-personnel-filter="status"><option value="">全部任职</option>${['空闲','内政','太守','侦察','外交','随军','军团长','军师','调任','运输','返城','撤离','待执行命令','待出征'].map(x=>`<option ${dutyFilter===x?'selected':''}>${x}</option>`).join('')}</select></label></div>
 <div class="personnel-table-wrap"><table class="personnel-table"><thead><tr>${sortHeader('personnel','name','武将',sort,direction)}${sortHeader('personnel','place','所在',sort,direction)}${sortHeader('personnel','duty','任职',sort,direction)}${columnHeader('事务')}${OFFICER_STATS.map(([k,n])=>sortHeader('personnel',k,n,sort,direction)).join('')}${sortHeader('personnel','level','等级',sort,direction)}${sortHeader('personnel','loyalty','忠诚',sort,direction)}</tr></thead><tbody>${rows.map(r=>{const u=r.unit,work=currentDomesticWork(s,u.id),queued=s.campaign.domestic.orders.find(q=>q.officerIds.includes(u.id));return `<tr><td><button class="personnel-name" data-action="campaign-person-detail" data-officer="${u.id}">${esc(u.name)} ↗</button></td><td>${esc(r.place)}<small>归属 ${esc(s.cities.find(c=>c.id===r.home)?.name||'—')}</small></td><td>${esc(r.duty)}</td><td>${work?`${esc(work.title)}<small>还需 ${remainingDaysText(work.remaining)} 天${work.paused?' · 暂停':''}</small>`:'—'}${queued?`<small class="queued-duty">待执行：${esc(strategicOrderLabel(s,queued))}</small>`:''}</td>${OFFICER_STATS.map(([k])=>`<td>${u[k]??OFFICER_BY_ID[u.id]?.[k]??'—'}</td>`).join('')}<td>${u.level}</td><td>${loyaltyText(s.campaign.domestic.loyalty[u.id]??u.loyalty??85)}</td></tr>`;}).join('')||'<tr><td colspan="11">没有符合筛选条件的武将。</td></tr>'}</tbody></table></div><p class="personnel-count">显示 ${rows.length} / ${all.length} 人</p>`;
}

export function canPrepareSiegeDefense(s,r){
 if(!r?.awaiting||r.settled||r.kind!=='siege'||s.cities.find(c=>c.id===r.cityId)?.owner!==playerFaction(s))return false;
 return siegeDefenseCandidates(s,r.cityId).length>0;
}
