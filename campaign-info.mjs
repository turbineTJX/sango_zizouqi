import {prefectureIncome} from './city-income.mjs';
import {metricLabel,capacityLine,factionFlag,trend} from './visual-metrics.mjs';
import {bandIndex,loyaltyText,relationText,strategyRows,OFFICER_BANDS} from './officer-bands.mjs';
import {strategyTraits} from './officer-strategy.mjs';
import {remainingDaysText,attributeText} from './number-rules.mjs';
import {administrationKnown,cityInformation} from './information-display.mjs';
import {cityFinanceMarkup,factionFinanceMarkup} from './finance-view.mjs';
import {cityBudget} from './city-budget.mjs';
import {gradeLabel,officerPayrollMarkup} from './payroll-view.mjs';
import {officerGrade,gradeSalary} from './officer-salaries.mjs';
import {equippedTreasureIds} from './treasure-equipment.mjs';
import {domesticWorkDetails} from './domestic-governance-view.mjs';
import {scoutAssignment} from './scouting-state.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {DIPLOMACY_DIRECTIONS} from './data/design/diplomacy-rules.mjs';
import {isTransport} from './personnel-journey.mjs';
import {missionStatus} from './officer-missions.mjs';
import {gateDurability} from './building-durability.mjs';
import {treasureUnitMarkup} from './treasure-view.mjs';
import {equipmentNames} from './troop-equipment.mjs';
import {withServingPeopleQueries} from './serving-people.mjs';
import {withIntelligenceQueries,intelligenceWorld,cityVisible,intelligenceLabel,visionEnabled} from './strategic-vision.mjs';
import {unitVisualSummary} from './army-inspection.mjs';
import {citySizeName,metropolitanSiteName} from './city-classification.mjs';
import {buildingLimit,metropolitanCenter,metropolitanMembers,metropolitanMemberCounts} from './metropolitan-areas.mjs';
import {abilityButton} from './ability-reference.mjs';
import {mapNode,isJunction} from './road-network.mjs';
import {armyDetailSections,armyInfoCounts,armySupplyInfo} from './army-details.mjs';
import {playerFaction} from './player-faction.mjs';
import {isCampaignPlanning} from './ai-turn.mjs';
import {activityArtScene} from './officer-art-scenes.mjs';
import {ACTIONS} from './domestic-designs.mjs';
import {officerActivities} from './officer-activity.mjs';
import {sortRows,sortHeader} from './list-sort.mjs';
import {traitChips} from './trait-display.mjs';
import {personalBondsMarkup} from './bond-display.mjs';
import {aptitudesMarkup,aptitudeGrade} from './aptitude-display.mjs';
import {familyRows} from './officer-kinship.mjs';
import {factionLord} from './faction-lord.mjs';
import {relationshipInfo} from './relationships.mjs';
import {meritNeeded} from './progression.mjs';
import {icon} from './ui-icons.mjs';
import {ransomCost} from './officer-fates.mjs';
import {campaignCurrentStatus,factionBattles,armyDestinationLabel,personnelPosition} from './campaign-info-status.mjs';
import {officerActivityMarkup,siteActivityMarkup} from './officer-activity-view.mjs';
import {unitAttributes,ATTRIBUTE_LABELS} from './unit-stats.mjs';
import {FACTIONS,TROOPS} from './engine.mjs';
import {OFFICER_BY_ID,officerTemplate} from './officer-catalog.mjs';
import {officerYear} from './officer-library-data.mjs';
import {OFFICER_STATS} from './strategic-roster.mjs';
import {personalTactic,unitTactics} from './tactics.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {LEARNING_TROOPS,troopAptitude} from './tactic-learning.mjs';
import {STRATAGEMS,officerStratagems} from './stratagems.mjs';
import {currentDomesticWork,strategicOrderLabel} from './strategic-orders.mjs';
import {DIRECTIONS,cityMilitary,assignmentFor,actionName} from './domestic.mjs';
import {besieged} from './domestic-state.mjs';
import {CITY_FOCUS,cityFocus,domesticWaitingStatus} from './domestic-staffing.mjs';
import {armyBattle,dailyConsumption,isPlanning} from './strategic-campaign.mjs';
const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>Number.isFinite(v)?Math.round(v).toLocaleString('zh-CN'):'—';
export const INFO_TYPES={city:'据点',army:'军团',unit:'部队',officer:'武将',faction:'势力'};
export function campaignInfoMenu(scope='self'){
 const tabs=[['self','本势力'],['all','天下'],['other','典籍']];
 const items=scope==='other'?[['trait','特性'],['tactic','战法'],['bond','羁绊'],['stratagem','军略']]:[['faction','势力'],['city','据点'],['army','军团'],['officer','武将'],['unit','部队']];
 return {title:'情报',body:`<div class="intelligence-menu"><nav class="intelligence-tabs" aria-label="情报范围">${tabs.map(([key,label])=>`<button class="button ${scope===key?'primary':'secondary'}" data-action="info-menu-scope" data-scope="${key}" aria-pressed="${scope===key}">${label}</button>`).join('')}</nav><div class="intelligence-grid">${items.map(([key,label])=>`<button class="button secondary" data-action="${scope==='other'?'info-reference':'info-menu-list'}" data-kind="${key}">${label}</button>`).join('')}</div></div>`};
}
export const infoLink=(type,id,label,page=null)=>`<button class="personnel-name" data-action="campaign-info-detail" data-kind="${type}" data-id="${esc(id)}"${page?` data-page="${esc(page)}"`:""}>${esc(label)}</button>`;
// Only instantiated campaign people are indexed; undiscovered talent is not exposed.
export function campaignInfoIndex(s){
 return withIntelligenceQueries(s,()=>indexWorld(intelligenceWorld(s)).index);
}
function indexWorld(s){
 const armies=s.armies.filter(a=>!a.disbanded),people=new Map(),strength=new Map();
 for(const c of s.cities.filter(c=>cityVisible(s,c.id)))for(const unit of c.units.filter(u=>!u.mission||c.owner===playerFaction(s)))people.set(unit.id,{unit,faction:unit.mission?.faction||c.owner,city:unit.mission?(unit.mission.route.length?null:unit.mission.location):c.id,stationedCity:c.id,prepared:true});
 for(const a of armies){
  const counts=armyInfoCounts(s,a);
  strength.set(a,counts);
  for(const member of counts.members){
   const unit={...member.unit,troops:member.soldiers,wounded:member.wounded};
   people.set(unit.id,{unit,faction:a.faction,city:a.travel?null:a.location,army:a,prepared:unit.troops>0||unit.wounded>0});
  }
 }
 function includeOfficer(o,returning){
  if(people.has(o.unit.id))return;
  const {unit}=o,city=unit.mission?(unit.mission.route.length?null:unit.mission.location):o.destination||o.retreating?null:o.location;
  people.set(unit.id,{unit,faction:o.faction,city,prepared:unit.troops>0||unit.wounded>0,idle:o,returning});
 }
 for(const o of s.campaign.idle)includeOfficer(o,false);
 for(const a of s.armies)if(a.disbanded)for(const o of a.returningOfficers||[])includeOfficer(o,true);
 for(const p of s.campaign.domestic.people.filter(p=>p.fate&&(p.fate.originalFaction===playerFaction(s)||p.fate.captor===playerFaction(s))))people.set(p.id,{unit:p.unit,faction:p.fate.originalFaction,city:p.cityId,personFate:p});
 const officer=[...people.values()];
 const factions=new Set([...s.cities.filter(c=>cityInformation(s,c.id).state!=='unknown').map(c=>c.owner),...armies.map(a=>a.faction),...officer.map(r=>r.faction)]);
 const index={city:s.cities,army:armies,unit:officer.filter(r=>r.prepared),officer,faction:[...factions].filter(Boolean).map(id=>({id,name:FACTIONS[id]?.name||id}))};
 return {index,people,strength};
}
const movementMarks={'驻扎待命':'hourglass','驻城任太守':'seal','驻城备战':'defend','战后休整':'camp','沿道路行军':'route','办理内政事务':'decree','内政事务暂停':'pause','调任途中':'transfer'};
const shortMovement={'驻扎待命':'待命','驻城任太守':'任太守','驻城备战':'备战','驻城待命':'待命','战后休整':'休整','沿道路行军':'行军中','办理内政事务':'办内政','内政事务暂停':'暂停','调任途中':'调任中'};
const stateIcon=(name,label)=>`<span class="info-state-icon" role="img" title="${esc(label)}" aria-label="${esc(label)}">${icon(name)}</span>`;
const siegeMark='<svg class="icon siege-mark" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 20V10h4v3h3v-3h2v3h3v-3h4v10H4ZM10 20v-3a2 2 0 0 1 4 0v3M2 2l6 5H4m4 0V3m14-1-6 5h4m-4 0V3"/></svg>';
const fields=(items,css='info-fields')=>`<dl class="${css}">${items.map(([label,value,mark])=>`<div><dt>${mark?mark+esc(label):css==='info-fields'?metricLabel(label,esc(label)):esc(label)}</dt><dd>${value??'—'}</dd></div>`).join('')}</dl>`;
const facts=items=>fields(items,'officer-facts');
function officerTitle(s,r){
 const {unit:u,personFate:p,army}=r;
 if(p)return p.status==='DEAD'?'已故':'俘虏';
 if(factionLord(s,r.faction)===u.id)return '君主';
 if(s.cities.some(c=>c.governor===u.id))return '太守';
 if(army?.leader===u.id)return '军团长';
 if(army?.advisor===u.id)return '军师';
 return '武将';
}
// One live affiliation row. A commander can hold a civilian post while the
// unit stays in garrison. Each link targets its own record, never a snapshot.
function officerAffiliation(s,r){
 const {unit:u,army,city,idle,personFate:p}=r,id=u.id;
 const name=key=>mapNode(s,key)?.name;
 const items=[];
 const link=(kind,key,label,page)=>items.push(infoLink(kind,key,label,page));
 const known=administrationKnown(s,r.faction);
 const job=known&&assignmentFor(s,id),scout=known&&scoutAssignment(s,id),envoy=known&&diplomaticAssignment(s,id);
 if(p){
  const place=name(p.cityId);
  if(p.status==='CAPTIVE')link('custody',id,p.custody?'押送途中':(place||'异地')+' · 被俘');
  else items.push(esc(place||'—'));
 }else{
  if(u.mission&&known)link('journey',id,missionStatus(u.mission));
  else if(idle?.destination||idle?.retreating||r.returning){
   const label=idle?.retreating?'撤离队':isTransport(idle)?'运输队':idle?.returningHome||r.returning?'返城途中':idle?.movementReason||'调任途中';
   if(known)link('journey',id,label);
   else items.push('在途');
  }else if(army)link('army',army.id,army.name);
  else if(city&&name(city)&&!isJunction(s,city))link('city',city,name(city));
  if(scout)link('scout',id,'侦察');
  if(envoy&&!u.mission)link('envoy',id,DIPLOMACY_DIRECTIONS[envoy.direction].name+'使臣');
  if(job){
   const c=s.cities.find(c=>c.id===job.cityId),pick=job.action||job.proposal?.pick;
   if(c)link('work',id,'内政 · '+(pick?actionName(c,pick.key):DIRECTIONS[job.direction]));
  }
  if(r.prepared)link('unit',id,u.name+'队');
  if(known&&s.campaign.domestic.orders.some(q=>q.officerIds.includes(id)))link('order',id,'待执行命令');
 }
 return `<span class="affiliation-label">${icon('pennant')}所属</span><div class="affiliation-links">${items.join('')||esc(name(city)||'—')}</div>`;
}
// Resolve the destination again against the same intelligence-filtered index
// as the roster. Read-only details share ordinary history and back navigation.
function officerObject(s,data,{type,id}){
 const r=data.people.get(id),missing={title:'详情',body:'<p class="muted">当前无可查记录</p>'};
 if(!r)return missing;
 const {unit:u,personFate:p}=r,own=r.faction===playerFaction(s);
 const record=(title,html)=>({title,body:`<div class="officer-object" data-info-kind="${type}">${html}</div>`});
 const table=rows=>`<table class="posting-table"><tbody>${rows.map(([k,v])=>`<tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;
 const person=infoLink('officer',id,u.name);
 if(type==='custody'&&p?.status==='CAPTIVE'){
  const detail=infoSections(s,data,'officer',id);
  return record('俘虏 · '+u.name,campaignInfoSections(detail,{sections:['status','custody']}));
 }
 if(p)return missing;
 if(type==='treasures')return record(u.name+' · 宝物',treasureUnitMarkup(u,{manage:own&&isPlanning(s)}));
 if(type==='stipend'&&own)return record(u.name+' · 官阶与月俸',officerPayrollMarkup(s,id));
 if(!administrationKnown(s,r.faction))return missing;
 const assignment=assignmentFor(s,id);
 if(type==='work'&&assignment){
  const c=s.cities.find(c=>c.id===assignment.cityId);
  if(!c)return missing;
  const detail=domesticWorkDetails(s,c,assignment);
  const heading='内政 · '+(detail?.title||DIRECTIONS[assignment.direction]);
  const rows=[['任职',infoLink('city',c.id,c.name+' · '+DIRECTIONS[assignment.direction],'武将与内政')]];
  if(detail){
   for(const [key,,value] of detail.rows)rows.push([key,key==='办理人'?person:esc(value??'—')]);
  }else rows.push(['负责人',person],['状态',esc(domesticWaitingStatus(assignment.waiting))]);
  return record(heading,table(rows));
 }
 if(type==='order'){
  const q=s.campaign.domestic.orders.find(o=>o.officerIds.includes(id));
  if(q){
   const conditions=[];
   if(q.waits?.length)conditions.push('等候事务完成');
   if(q.notBeforeDay>s.campaign.day)conditions.push('第'+n(q.notBeforeDay)+'日出发');
   return record('待执行命令',table([['武将',person],['命令',esc(strategicOrderLabel(s,q))],['执行条件',conditions.join('，')||'等待执行']]));
  }
 }
 if(type==='envoy'){
  const d=diplomaticAssignment(s,id);
  if(d)return record('外交任职',table([['使臣',person],['方向',esc(DIPLOMACY_DIRECTIONS[d.direction].name)],['状态',esc(d.waiting||'待命')]]));
 }
 const scout=type==='scout'&&scoutAssignment(s,id);
 if(scout||type==='journey'&&(u.mission||r.idle?.destination||r.idle?.retreating||r.returning)){
  const title=scout?'侦察':u.mission?u.mission.type==='diplomacy'?'出使':'赴访':r.idle.retreating?'撤离队':isTransport(r.idle)?'运输队':'调任与返城';
  const rows=[[scout?'负责人':'武将',person]];
  for(const [key,value] of campaignCurrentStatus(s,'officer',r,data.index))rows.push([key,esc(value)]);
  if(r.prepared&&!scout&&!u.mission)rows.push(['部队',infoLink('unit',id,u.name+'队')]);
  return record(title,`<section data-info-section="status">${table(rows)}</section>`);
 }
 return missing;
}
function officerRatings(s,r,own){
 const u=r.unit,profile=OFFICER_BY_ID[u.id];
 const scores=OFFICER_STATS.map(([key,label])=>[label,u[key]??profile?.[key]]);
 // Keep the scale identical across officers. Labels are HTML so resizing the plot never scales text.
 const point=(index,value)=>{
  const angle=index*2*Math.PI/scores.length-Math.PI/2,radius=Math.min(100,Math.max(0,value||0));
  return [Math.round(Math.cos(angle)*radius),Math.round(Math.sin(angle)*radius)];
 };
 const ring=value=>scores.map(([,score],i)=>point(i,value??score).join(',')).join(' ');
 const radar=`<div class="officer-ratings">
  <svg viewBox="-100 -104 200 190" aria-hidden="true" fill="none" stroke="currentColor">
   ${[25,50,75,100].map(v=>`<polygon points="${ring(v)}"/>`).join('')}
   ${scores.map((_,i)=>`<path d="M0 0L${point(i,100)}"/>`).join('')}
   <polygon class="rating-polygon" points="${ring()}"/>
  </svg>
  <dl aria-label="武将能力">${scores.map(([label,value])=>`<div><dt>${label}</dt><dd>${n(value)}</dd></div>`).join('')}</dl>
 </div>`;
 const merit=u.merit,cost=meritNeeded(u.level);
 const personal=facts(strategyRows(strategyTraits(profile)));
 const growth=`<div class="officer-merit"><strong>等级 ${n(u.level)}</strong>
  <span>功绩 ${n(merit)}${cost?' / '+n(cost):''}</span>
  ${cost?`<progress aria-label="本级功绩" value="${merit}" max="${cost}"></progress>`:'<span>已满级</span>'}
 </div>`;
 const links=[];
 if(own&&!r.personFate){
  const grade=officerGrade(s,u.id);
  links.push('<span>官阶 <b>'+esc(gradeLabel(grade))+'</b></span>',infoLink('stipend',u.id,'月俸 '+n(gradeSalary(grade))+' 金'));
 }
 const count=equippedTreasureIds(u).length;
 if(!r.personFate&&(count||own&&isPlanning(s)))links.push(infoLink('treasures',u.id,count?'宝物 '+count:'宝物'));
 return `${radar}${growth}${personal}${links.length?`<div class="personal-links">${links.join('')}</div>`:''}`;
}
function officerRelationships(s,id,others,{query='',sort,direction}){
 const columns=[['name','姓名','查看对方的武将详情。'],['faction','势力','对方目前所属的势力。'],['label','关系','两人当前的亲属或结义关系。'],['score','交情','从疏到亲依次为'+OFFICER_BANDS.relationship.labels.join('、')+'。']];
 const search=query.trim(),rows=[];
 let total=0;
 for(const {unit,faction} of others){
  if(unit.id===id)continue;
  total++;
  const {type,score}=relationshipInfo(id,unit.id,s.relationshipScores,s.relationshipTypes);
  const owner=FACTIONS[faction]?.name||faction||'—';
  const label=({spouse:'夫妻',parent:'亲子',sworn:'结义'})[type]||'—';
  if(search&&![unit.name,owner,label,relationText(score)].some(text=>text.includes(search)))continue;
  rows.push({id:unit.id,name:unit.name,faction:owner,label,score:bandIndex('relationship',score)});
 }
 // A ruler's full name also matches their faction. Keep the person easy to find.
 const base=bandIndex('relationship',50);
 const byCloseness=(a,b)=>Number(b.name===search)-Number(a.name===search)||
  Math.abs(b.score-base)-Math.abs(a.score-base)||b.score-a.score;
 const ordered=columns.some(([key])=>key===sort)?sortRows(rows,sort,direction,(r,key)=>r[key]):rows.sort(byCloseness);
 const body=ordered.map(r=>{
  const tone=r.score>base?'friendly':r.score<base?'distant':'';
  return `<tr><td>${infoLink('officer',r.id,r.name)}</td><td>${esc(r.faction)}</td><td>${esc(r.label)}</td><td class="numeric"><span class="relation-score ${tone}">${OFFICER_BANDS.relationship.labels[r.score]}</span></td></tr>`;
 }).join('');
 return `<div class="relationship-tools"><label>${icon('search')}<input type="search" aria-label="查找交情" id="officer-relationship-query" placeholder="姓名、势力或交情" value="${esc(query)}"></label><span>${rows.length} / ${total} 人</span></div>
  <div class="personnel-table-wrap relationship-list" tabindex="0" aria-label="已知武将"><table class="personnel-table" aria-label="武将交情"><thead><tr>${columns.map(([key,label,help])=>sortHeader('info',key,label,sort,direction,help)).join('')}</tr></thead>
  <tbody>${body||`<tr><td colspan="4">${search?'没有匹配的武将':'暂无其他已知武将'}</td></tr>`}</tbody></table></div>`;
}
const postResources=(c,military)=>fields([['现役兵',n(military.troops)],['预备兵',n(c.manpower)],['伤兵',n(military.wounded)],...cityGrainFields(c),['交战方式','野战']]);
const cityGrainFields=c=>[['存粮',n(c.grain)],...(c.pendingArmyGrain?[['待入仓军粮',n(c.pendingArmyGrain)]]:[])];
function cityEconomy(s,c){
 const b=cityBudget(s,c);
 const balance=key=>{
  // Reserves reduce spendable funds, but are not expenses.
  const amount=b.income[key]-b.costs[key];
  const tone=amount<0?'loss':amount>0?'gain':'';
  return `<span class="flow-change ${tone}">${trend(amount)}<strong class="${tone}">${amount>0?'+':''}${n(amount)}</strong></span>`;
 };
 const gaps=[['gold','金'],['grain','粮']].filter(([key])=>b.fundingShortages[key])
  .map(([key,name])=>[name+'缺口',`<strong class="loss">${n(b.fundingShortages[key])}</strong>`]);
 const [grain,...pending]=cityGrainFields(c),bonus=prefectureIncome(s,c);
 const money=fields([['本城金',n(c.gold)+balance('gold')],[grain[0],grain[1]+balance('grain')],...gaps,...pending,...(bonus.gold||bonus.grain?[['府每旬上缴',n(bonus.gold)+' 金 · '+n(bonus.grain)+' 粮']]:[])]);
 const levels=[['commerce','市场'],['farm','农田'],['barracks','兵营']].map(([key,label])=>{
  const level=c[key],limit=buildingLimit(s,c,key);
  return `<div><dt>${label}</dt><dd><span>${n(level)} / ${n(limit)}</span><progress aria-hidden="true" value="${level}" max="${limit}"></progress></dd></div>`;
 }).join('');
 return `<div class="city-economy"><h3>钱粮<small>现存 · 未来一旬净收支</small>${infoLink('city',c.id,'收支预算','收支预算')}</h3>${money}
  <h3>设施等级<small>已建 / 上限</small></h3><dl class="city-levels">${levels}</dl>
  <h3>兵力与城防${infoLink('city',c.id,'查看驻军','驻军')}</h3></div>`;
}
// Tabs need every section's identity, but only the selected tab needs its markup.
// These callbacks are consumed synchronously inside the current observation.
const section=(id,title,render)=>({id,title,get html(){return render();}});
function armyOverviewStatus(s,army){
 if(armyBattle(s,army.id))return '交战中';
 return army.travel&&army.route.length?'行军中':army.task||'驻扎';
}
const links=(rows,fn)=>rows.map(fn).join(' ')||'<p class="muted">暂无记录</p>';
function officerTactics(u){
 const skill=t=>abilityButton('tactic',t.id,t.name);
 const rows=LEARNING_TROOPS.map(type=>{
  const learned=u.tacticLearning?.byTroop?.[type]?.order||[];
  return `<tr><th scope="row">${esc(TROOPS[type].name)}</th><td>${aptitudeGrade(troopAptitude(u,type))}</td><td>${learned.map(id=>skill(personalTactic(u,id))).join(' ')||'—'}</td></tr>`;
 }).join('');
 return `<div class="officer-sheet"><div class="officer-row"><b>携带</b><div>${links(unitTactics(u),skill)}</div></div>
  <table class="officer-tactics" aria-label="各兵种战法"><thead><tr><th scope="col">兵种</th><th scope="col">适性</th><th scope="col">战法</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function metropolisMarkup(s,c){
 const center=metropolitanCenter(s,c),members=metropolitanMembers(s,c),counts=metropolitanMemberCounts(s,c);
 return fields([['府',n(counts.prefecture)],['港口',n(counts.port)],['关卡',n(counts.gate)]]).replace('class="info-fields"','class="info-fields metropolitan-counts"')+`<table class="personnel-table metropolitan-table"><thead><tr><th>名称</th><th>类型</th></tr></thead><tbody>${members.map(node=>`<tr data-metropolitan-member="${esc(node.id)}"><td>${esc(node.name)}</td><td>${metropolitanSiteName(node,center)}</td></tr>`).join('')}</tbody></table>`;
}
function cityWorkTable(s,c,local,person){
 // A visiting officer may be away from the city that owns the assignment.
 const jobs=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
 const assigned=new Map(jobs.map(a=>[a.officerId,a]));
 const residents=new Map(local.map(r=>[r.unit.id,r]));
 const ids=new Set([...jobs.filter(a=>a.action).map(a=>a.officerId),...assigned.keys(),...residents.keys()]);
 const rows=[],others=[];
 for(const id of ids){
  const a=assigned.get(id),w=a?.action&&currentDomesticWork(s,id);
  if(!a&&!residents.get(id)?.unit.scouting){others.push(person(id));continue;}
  const duty=a?DIRECTIONS[a.direction]:'侦察';
  const waiting=a?domesticWaitingStatus(a.waiting):'';
  const status=w?w.paused?stateIcon('pause','暂停'):'办理中':a?.proposal?'待裁决':waiting==='待命'?stateIcon('hourglass','待命'):esc(waiting);
  rows.push(`<tr><td>${person(id)}</td><td>${esc(duty)}</td><td>${w?esc(w.title):''}</td><td>${w?esc(remainingDaysText(w.remaining))+' 天':''}</td><td>${status}</td></tr>`);
 }
 const table=rows.length?`<div class="personnel-table-wrap"><table class="personnel-table"><thead><tr><th>武将</th><th>任职</th><th>事务</th><th>剩余</th><th>状态</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`:'';
 const roster=others.length?`<details class="city-unassigned"><summary>未任内政　${others.length} 人</summary><div>${others.join('')}</div></details>`:'';
 return table+roster||'<p class="muted">无武将</p>';
}
function factionArmyTable(s,armies){
 if(!armies.length)return '<p class="muted">无</p>';
 return `<div class="personnel-table-wrap"><table class="personnel-table"><thead><tr><th>军团</th><th>动向</th></tr></thead><tbody>${armies.map(a=>{
  const status=campaignCurrentStatus(s,'army',a).find(([key])=>key==='动向')[1];
  return `<tr><td>${infoLink('army',a.id,a.name)}</td><td>${esc(status)}</td></tr>`;
 }).join('')}</tbody></table></div>`;
}
export function campaignInfoDetail(s,type,id,options={}){
 return withIntelligenceQueries(s,()=>withServingPeopleQueries(()=>{
  const world=intelligenceWorld(s),detail=infoSections(world,indexWorld(world),type,id,options);
  // Public callers may retain a report after the simulation resumes.
  const selected=options.sections?detail.sections.filter(row=>options.sections.includes(row.id)):detail.sections;
  return {title:detail.title,sections:selected.map(({id,title,html})=>({id,title,html})).filter(row=>row.html)};
 }));
}
function infoSections(s,{index:ix,people,strength},type,id,options={},dossier=false){
 const {activityBefore=null,finance=true}=options;
 const officerPage=dossier&&type==='officer';
 const entry=ix[type]?.find(x=>(x.unit?.id||x.id)===id);
 if(!entry)return {title:'已离开名册',sections:[]};
 let statusRows;
 const status=()=>statusRows??=campaignCurrentStatus(s,type,entry,ix);
 const person=id=>id?infoLink('officer',id,people.get(id)?.unit.name||OFFICER_BY_ID[id]?.name||id):'未任命';
 const town=id=>mapNode(s,id)?.name||'—',faction=id=>factionFlag(FACTIONS[id])+infoLink('faction',id,FACTIONS[id]?.name||id),city=(id,label=town(id))=>id?(isJunction(s,id)?esc(label):infoLink('city',id,label)):'途中';
 const units=(rows,{withWounded=false}={})=>rows.length?`<div class="personnel-table-wrap"><table class="personnel-table"><thead><tr><th>部队</th><th>兵种</th><th>${withWounded?'现役兵':'兵力'}</th>${withWounded?'<th>伤兵</th>':''}</tr></thead><tbody>${rows.map(r=>`<tr><td>${infoLink('unit',r.unit.id,r.unit.name)}</td><td>${esc(TROOPS[r.unit.type]?.name)}</td><td class="numeric">${n(r.unit.troops)}</td>${withWounded?`<td class="numeric">${n(r.unit.wounded)}</td>`:''}</tr>`).join('')}</tbody></table></div>`:'<p class="muted">暂无部队</p>';
 const title=dossier&&type==='unit'?entry.unit.name+'队':entry.name||entry.unit?.name,sections=[];
 const add=(id,title,render)=>sections.push(section(id,title,render));
 if(type==='city'&&!cityVisible(s,id)){
  const c=entry,i=cityInformation(s,id);
  add('status','情报状态',()=>`<p>${esc(intelligenceLabel(s,id))}</p>`);
  add('metropolis','都市圈',()=>metropolisMarkup(s,c));
  add('overview','据点概况',()=>fields([[i.state==='unknown'?'势力':'最后获知势力',i.state==='unknown'?'未知':faction(c.owner)],['地域',esc(c.province)],['类型',esc(citySizeName(c))]]));
  add('resources','最后侦察结果',()=>{
   if(!i.data)return '<p class="muted">未知</p>';
   const {military}=i,durability=gateDurability(c);
   if(c.citySize==='small')return postResources(c,military);
   return '<p class="muted">兵力不含主将外出留城兵</p>'+fields([['现役兵',n(military.troops)],['预备兵',n(c.manpower)],['伤兵',n(military.wounded)],['城防耐久',n(durability.hp)+' / '+n(durability.maxHp)+capacityLine(Math.round(durability.hp),Math.round(durability.maxHp))],['本城金',n(c.gold)],...cityGrainFields(c),['城墙等级',n(c.walls)]]);
  });
  return {title,sections};
 }
 const ownCity=dossier&&type==='city'&&finance&&entry.owner===playerFaction(s);
 const showStatus=()=>{
  // A standalone status card needs its own location. The dossier has linked
  // locations in the overview. Keep distinct locations during siege or custody.
  const show=([label])=>{
   if(!dossier)return true;
   if(label==='行军目的地'&&type==='army'||label==='部队驻地')return false;
   if(label!=='位置'||entry.personFate||entry.returning)return true;
   const army=type==='army'?entry:entry.army;
   return army&&armyBattle(s,army.id)?.kind==='siege';
  };
  const rows=status().filter(show).map(([label,value,page])=>{
   const mark=label==='被围'?siegeMark:'';
   const short=dossier&&label==='动向'?shortMovement[value]:null;
   const symbol=short&&movementMarks[value];
   return [label,(symbol?icon(symbol,'movement-mark'):'')+(page?infoLink(type,id,value,page):esc(short||value)),mark];
  });
  if(ownCity&&entry.citySize!=='small')rows.push(['内政重心',CITY_FOCUS[cityFocus(entry)]]);
  return rows.length?fields(rows):'';
 };
 const statusFirst=!ownCity||besieged(s,id);
 if(statusFirst&&!officerPage)add('status','状态',showStatus);
 if(type==='city'){
  const c=entry,local=()=>ix.officer.filter(r=>r.city===id&&!r.personFate);
  const absentTroops=c.units.filter(u=>u.mission).reduce((sum,u)=>sum+u.troops,0);
  const resources=()=>{
   const military=cityMilitary(s,c),durability=gateDurability(c);
   if(c.citySize==='small')return postResources(c,military);
   return (ownCity?cityEconomy(s,c):'')+fields([['现役兵',n(military.troops)],['预备兵',n(c.manpower)],['伤兵',n(military.wounded)],['城防耐久',n(durability.hp)+' / '+n(durability.maxHp)+capacityLine(Math.round(durability.hp),Math.round(durability.maxHp))],
    ...(absentTroops?[['其中主将外出留城兵',n(absentTroops)]]:[]),...(ownCity?[]:[['本城金',n(c.gold)],...cityGrainFields(c)]),
    ['城墙等级',n(c.walls)],['粮仓等级',n(c.granary)],...(!ownCity||c.domestic?.reserved?[['已预留兵员',n(c.domestic?.reserved)]]:[])]);
  };
  if(ownCity)add('resources',c.citySize==='small'?'驻军与存粮':'城防与资源',resources);
  add('overview','据点概况',()=>fields([['势力',faction(c.owner)],['地域',esc(c.province)],['类型',esc(c.kind==='city'?citySizeName(c):({gate:'关隘',port:'港口'})[c.kind]||c.kind||'城池')],...(c.citySize==='small'?[]:[['太守',person(c.governor)]])]));
  if(!ownCity)add('resources',c.citySize==='small'?'驻军与存粮':'城防与资源',resources);
  if(!statusFirst)add('status','城务',showStatus);
  let stationed;
  const garrison=()=>stationed??=ix.army.filter(a=>!a.travel&&a.location===id);
  add('units','驻城部队',()=>{
   const troops=ix.unit.filter(r=>(r.stationedCity||r.city)===id&&!r.army);
   const note=absentTroops?`<p class="muted">主将外出留城兵 ${n(absentTroops)} · 暂不可参战</p>`:'';
   if(troops.length)return note+units(troops);
   if(note||garrison().length)return note;
   return '<p class="muted">无驻军</p>';
  });
  add('armies','驻扎军团',()=>garrison().map(a=>infoLink('army',a.id,a.name)).join(' '));
  if(c.citySize==='small')add('officers','驻军武将',()=>links(local(),r=>person(r.unit.id)));
  else if(administrationKnown(s,c.owner))add('work','内政',()=>cityWorkTable(s,c,local(),person));
  else{
   add('officers','驻城武将',()=>links(local(),r=>person(r.unit.id)));
   add('work','内政',()=>'<p class="muted">未知</p>');
  }
  add('metropolis','都市圈',()=>metropolisMarkup(s,c));
 }else if(type==='army'){
  const a=entry;
  add('overview','军团概况',()=>{
   const destination=administrationKnown(s,a.faction)?(a.target?city(a.target,armyDestinationLabel(s,a)):null):'未知';
   const task=armyOverviewStatus(s,a);
   const duplicate=dossier&&status().some(([key,value])=>key==='动向'&&(value===task||shortMovement[value]===task||task==='驻城'&&value==='驻扎待命'));
   return fields([['势力',faction(a.faction)],['位置',a.travel?`${city(a.travel.from)} → ${city(a.travel.to)}`:city(a.location)],...(duplicate?[]:[['状态',esc(task)]]),...(destination?[['目的地',destination]]:[])]);
  });
  sections.push(...armyDetailSections(a,{
   person,...strength.get(a),
   get consumption(){return dailyConsumption(s,a);},
   get supplyLabel(){return armySupplyInfo(s,a)?.label;}
  },section));
  // indexWorld has already projected current battlefield strength and wounds.
  add('units','所属部队',()=>units(ix.unit.filter(r=>r.army?.id===id),{withWounded:true}));
 }else if(type==='unit'||type==='officer'){
  const r=entry,u=r.unit,isUnit=type==='unit';
  const own=r.faction===playerFaction(s),ledger=s.campaign.domestic.loyalty;
  const known=own||r.personFate?.fate.captor===playerFaction(s)||Object.hasOwn(ledger,id);
  const loyalty=known&&r.personFate?.status!=='DEAD'?[['忠诚',loyaltyText(ledger[id]??u.loyalty??85)]]:[];
  if(isUnit)add('visual','部队能力',()=>unitVisualSummary(u));
  add('overview','归属',()=>{
   if(officerPage){
    const courtesy=u.courtesy||OFFICER_BY_ID[u.id]?.courtesy;
    return facts([['势力',faction(r.faction)],['身份',esc(officerTitle(s,r))],...loyalty,...(courtesy&&courtesy!=='未载'?[['字',esc(courtesy)]]:[])]);
   }
   const stationed=isUnit&&u.mission&&r.stationedCity;
   const position=stationed?city(r.stationedCity):u.mission?`${city(u.mission.location)}${u.mission.route.length?' → '+city(u.mission.route[0]):''}`:r.army?.travel?`${city(r.army.travel.from)} → ${city(r.army.travel.to)}`:r.idle?.destination?personnelPosition(r.idle,id=>city(id)):city(r.city);
   const place=stationed?'部队驻地':'所在';
   const identity=[['势力',faction(r.faction)],[place,position],...(!isUnit?loyalty:[])];
   const army=r.army?infoLink('army',r.army.id,r.army.name):r.idle?.returningHome?'未编入军团':r.prepared?(r.idle?.retreating?'撤离队':r.idle?.destination?'运输队随行部队':u.mission?'城内独立部队 · 主将外出':'城内独立部队'):'未编制';
   return fields([...identity,
    ['军团',army],
    ...(isUnit?[['主将',person(id)]]:r.prepared?[['所领部队',infoLink('unit',id,u.name+'部队')]]:army==='未编制'?[]:[['所领部队','未编制']])]);
  });
  if(officerPage){
   add('status','所属',()=>officerAffiliation(s,r));
   add('ratings','能力概览',()=>officerRatings(s,r,own));
   add('relationships','交情',()=>officerRelationships(s,id,ix.officer,options));
  }
  if(!officerPage)add('attributes','能力',()=>{
   const traits=strategyTraits(OFFICER_BY_ID[id]);
   return fields([...OFFICER_STATS.map(([k,label])=>[label,n(u[k]??OFFICER_BY_ID[id]?.[k])]),['等级',n(u.level)],['功绩',n(u.merit)],...strategyRows(traits),...loyalty]);
  });
  add('aptitudes','兵种适性',()=>aptitudesMarkup(u));
  add('traits','特性',()=>traitChips(u));
  add('bonds','羁绊',()=>personalBondsMarkup(u));
  if(!officerPage&&(isUnit||r.prepared))add('troops','兵力与兵种',()=>fields([
   ['兵种',esc(TROOPS[u.type]?.name)],['适性',aptitudeGrade(troopAptitude(u,u.type))],['现役',n(u.troops)],['伤兵',n(u.wounded)],['兵力上限',n(troopCapacity(u))],['携带装备',esc(equipmentNames(u))]
  ]));
  if(isUnit)add('combat','部队属性',()=>{
   const stats=unitAttributes(u);
   return fields(Object.entries(ATTRIBUTE_LABELS).map(([key,label])=>[label,attributeText(key,stats[key])]));
  });
  add('tactics','战法',()=>officerPage&&own?officerTactics(u):links(unitTactics(u),t=>abilityButton('tactic',t.id,t.name)));
  add('stratagems','军略',()=>links(officerStratagems(id),key=>abilityButton('stratagem',key,STRATAGEMS[key].name)));
  if(!officerPage)add('work','任职与命令',()=>{
   const hidden=!administrationKnown(s,r.faction),work=currentDomesticWork(s,id),order=s.campaign.domestic.orders.find(o=>o.officerIds.includes(id));
   const governed=s.cities.filter(c=>c.governor===id);
   const rows=[];
   if(governed.length)rows.push(['太守',links(governed,c=>city(c.id))]);
   if(hidden)rows.push(['内政','未知'],['命令','未知']);
   else{
    const roles=s.campaign.domestic.assignments.filter(a=>a.officerId===id).map(a=>DIRECTIONS[a.direction]);
    if(roles.length)rows.push(['任职',esc(roles.join('、'))]);
    if(work)rows.push(['事务',esc(work.title)],['剩余',remainingDaysText(work.remaining)+' 天'+(work.paused?stateIcon('pause','暂停'):'')]);
    if(order)rows.push(['待执行',esc(strategicOrderLabel(s,order))]);
   }
   return rows.length?fields(rows):'';
  });
 }else {
  const cities=ix.city.filter(c=>c.owner===id&&cityInformation(s,c.id).state!=='unknown'),armies=ix.army.filter(a=>a.faction===id),people=ix.officer.filter(r=>r.faction===id&&!r.personFate),troops=ix.unit.filter(r=>r.faction===id);
  const partial=!administrationKnown(s,id),grain=cities.some(c=>Number.isFinite(c.grain))?cities.reduce((sum,c)=>sum+(c.grain??0),0):null;
  add('overview','势力概况',()=>fields([...(id===playerFaction(s)?[['君主',person(factionLord(s,id))]]:[]),[partial?'已知据点':'据点',n(cities.length)],[partial?'可见军团':'军团',armies.length?infoLink('faction',id,n(armies.length),'城池与军团'):'0'],[partial?'可见部队':'部队',n(troops.length)],[partial?'可见武将':'武将',n(people.length)],[partial?'可见现役兵':'现役兵力',n(troops.reduce((sum,r)=>sum+r.unit.troops,0))],[partial?'已知存粮':'据点存粮',grain===null?'未知':n(grain)]]));
  add('cities',partial?'已知据点':'所属据点',()=>links(cities,c=>city(c.id)));
  add('armies',partial?'可见军团':'出征军团',()=>factionArmyTable(s,armies));
  add('units',partial?'可见部队':'所属部队',()=>units(troops));
  add('officers',partial?'可见武将':'麾下武将',()=>links(people,r=>person(r.unit.id)));
  const battles=factionBattles(s,id);
  if(battles.length)sections.unshift(section('battles','当前战事',()=>'<ul>'+battles.map(b=>'<li>'+esc(b.name)+'</li>').join('')+'</ul>'));
 }
 if(type==='city'&&entry.owner===playerFaction(s))add('finance','收支预算',()=>finance?cityFinanceMarkup(s,entry):'');
 if(type==='faction'&&id===playerFaction(s))add('finance','收支预算',()=>finance?factionFinanceMarkup(s,id):'');
 if(!officerPage&&type==='officer'&&entry.faction===playerFaction(s)&&!entry.personFate)add('payroll','官阶与月俸',()=>officerPayrollMarkup(s,id));
 if(type==='unit'||!officerPage&&type==='officer')add('treasure','宝物',()=>treasureUnitMarkup(entry.unit,{manage:isPlanning(s)&&entry.faction===playerFaction(s)&&!entry.personFate}));
 if((type==='unit'||type==='officer')&&OFFICER_BY_ID[id]?.s11Dates){
  add('historicalProfile','人物资料',()=>{
   const o=OFFICER_BY_ID[id],profile=officerTemplate(id);
   const advice=profile?.deed?'<p class="s11-role"><b>'+esc(profile.role+' · '+profile.posting)+'</b>　'+esc(profile.deed)+'。'+esc(profile.advice)+'</p>':'';
   return advice+fields([
    ['字',esc(o.courtesy||'未载')],['性别',o.sex===1?'女':o.sex===0?'男':'未载'],
    ['相性',esc(o.compatibility)],
    ['常用兵种',esc(TROOPS[o.type]?.name)],['出生年',officerYear(o,'birthYear')],['死亡年',officerYear(o,'deathYear')]
   ])+'<details><summary>人物生平</summary><p class="catalog-biography">'+esc(o.biography)+'</p></details>';
  });
 }else if(officerPage){
  add('historicalProfile','列传',()=>{
   const o=OFFICER_BY_ID[id]||entry.unit;
   const data=[['字',o.courtesy],['性别',o.sex===1?'女':o.sex===0?'男':null],['出生年',officerYear(o,'birthYear')],['死亡年',officerYear(o,'deathYear')]].filter(([,v])=>v&&v!=='未载');
   return fields(data.map(([key,v])=>[key,esc(v)]))+'<p class="catalog-biography">'+esc(o.biography||'暂无生平记录')+'</p>';
  });
 }
 if(type==='officer')add('family','血缘家谱',()=>fields(familyRows(id).map(([label,names])=>[label,esc(names)])));
 if(type==='officer'&&(!visionEnabled(s)||entry.faction===playerFaction(s)))add('activity','动态',()=>officerActivityMarkup(s,id,activityBefore));
 if(type==='city'&&(!visionEnabled(s)||entry.owner===playerFaction(s)))add('activity','动态',()=>siteActivityMarkup(s,id,activityBefore));
 if(!officerPage&&entry.personFate?.status==='CAPTIVE'){
  const p=entry.personFate,place=p.custody?'正在押送至'+town(p.custody.destination):'关押于'+town(p.cityId);
  const terms=p.diplomaticLock?'按已签署的外交条款交接':'赎金 '+ransomCost(p);
  const canDecide=!p.custody&&!p.diplomaticLock&&!s.campaign.allAI&&isCampaignPlanning(s);
  const ransom=p.fate.originalFaction===playerFaction(s);
  const button=canDecide?`<button class="button secondary" data-action="personnel-${ransom?'ransom':'release'}" data-id="${esc(p.id)}">${ransom?'赎回':'释放'}</button>`:'';
  add('custody','俘虏处置',()=>`<p>${esc(place)+' · '}${esc(terms)}</p>${button}`);
 }
 return {title,sections};
}
// Consumers may choose section IDs without copying the detail renderer or campaign rules.
export function campaignInfoSections(detail,{sections=null,omitTitle=null}={}){
 return detail.sections.filter(s=>!sections||sections.includes(s.id)).map(({id,title,html})=>{
  if(!html)return '';
  const heading=title===omitTitle||title===dossierPageLabels[omitTitle]||(omitTitle&&title==='状态')||id==='treasure'||id==='bonds'?'':`<h3>${esc(title)}</h3>`;
  return `<section class="info-section" data-info-section="${id}">${heading}${html}</section>`;
 }).join('');
}
const dossierPageLabels={'当前动态':'动态','所属部队':'部队','所属武将':'武将','指挥与军略':'指挥','武将与内政':'内政'};
const dossierPages={
 city:[['基本',['status','overview','resources']],['都市圈',['metropolis']],['收支预算',['finance']],['驻军',['units','armies']],['武将与内政',['officers','work']],['当前动态',['activity']]],
 army:[['基本',['status','overview','supply']],['所属部队',['units','followers']],['指挥与军略',['command','strategy','bonds']]],
 unit:[['基本',['visual','status','overview','troops','custody','treasure']],['能力',['combat']],['战法',['tactics']],['军略',['stratagems']],['特性',['traits']],['羁绊',['bonds']],['所属武将',['attributes','aptitudes','work','historicalProfile']]],
 officer:[['基本',['overview','status','ratings']],['兵种适性',['aptitudes']],['特性',['traits']],['战法',['tactics']],['军略',['stratagems']],['交情',['relationships']],['家谱',['family']],['羁绊',['bonds']],['列传',['historicalProfile']],['当前动态',['activity']]],
 faction:[['基本',['status','overview']],['收支预算',['finance']],['城池与军团',['battles','cities','armies']],['部队与武将',['units','officers']]]
};
function officerSheet(detail,ids){
 const content=ids.filter(id=>id!=='overview').map(id=>{
  const section=detail.sections.find(item=>item.id===id),html=section?.html;
  if(!html)return '';
  return `<section class="officer-row" aria-label="${section.title}" data-info-section="${id}">${html}</section>`;
 }).join('');
 return `<div class="officer-sheet">${content}</div>`;
}
function officerTabs(pages,page){
 const groups=[['基本',['基本']],['技能',['兵种适性','特性','战法','军略']],['交情',['交情','家谱','羁绊']],['列传',['列传']],['动态',['当前动态']]];
 const button=(label,key,active)=>`<button class="button ${active?'primary':'secondary'}" data-action="campaign-info-page" data-page="${key}" aria-pressed="${active}">${label}</button>`;
 const choices=groups.filter(([,keys])=>pages.some(([key])=>keys.includes(key)));
 const primary=choices.map(([label,keys])=>button(label,label==='技能'?label:keys[0],keys.includes(page))).join('');
 const [,children]=choices.find(([,keys])=>keys.includes(page));
 const secondary=children.length===1?'':`<div class="officer-subtabs">${children.map(key=>button(key==='交情'?'交情表':key,key,page===key)).join('')}</div>`;
 return `<div class="officer-tabs">${primary}</div>${secondary}`;
}
function dossierMarkup(s,type,view,ix,detail){
 const entry=ix[type].find(r=>(r.unit?.id||r.id)===view.id);
 if(!entry)return '<p class="muted">对象已离开名册</p>';
 const pages=dossierPages[type].filter(([,ids])=>ids.some(id=>detail.sections.some(section=>section.id===id))),chosen=type==='officer'?({'技能':'兵种适性','交情表':'交情'}[view.page]||view.page):view.page,page=pages.some(([key])=>key===chosen)?chosen:pages[0][0];
 const faction=entry.faction||entry.owner,portrait=entry.unit||(type==='army'?entry.units.find(u=>u.id===entry.leader):null);
 let siblings=view.objectOnly?[]:ix[type].filter(r=>type==='faction'||(r.faction||r.owner)===faction);
 if(type==='officer'&&view.rosterIds&&!view.objectOnly){
  const visible=new Map(siblings.map(r=>[r.unit.id,r]));
  siblings=view.rosterIds.map(id=>visible.get(id)).filter(Boolean);
 }
 const officer=type==='officer',basic=officer&&page==='基本',ids=pages.find(([key])=>key===page)[1];
 const jump=type==='unit'?infoLink('officer',entry.unit.id,'主将'):basic?`<div data-info-section="overview">${detail.sections.find(r=>r.id==='overview').html}</div>`:'';
 const content=basic?officerSheet(detail,ids):campaignInfoSections(detail,{sections:ids,omitTitle:page});
 const tabs=officer?officerTabs(pages,page):pages.map(([key])=>{
  const label=dossierPageLabels[key]||key;
  return `<button class="button ${page===key?'primary':'secondary'}" data-action="campaign-info-page" data-page="${key}" aria-pressed="${page===key}">${label}</button>`;
 }).join('');
 return `<div class="info-dossier ${view.objectOnly?'info-single-object':''}" data-info-kind="${type}" data-info-page="${page}">${view.objectOnly?'':`<aside class="info-object-list" aria-label="${INFO_TYPES[type]}名册">${view.rosterIds?'':`<h3>${INFO_TYPES[type]}名册 <small>${siblings.length}</small></h3>`}${siblings.map(r=>{const id=r.unit?.id||r.id;return `<button class="info-object ${id===view.id?'selected':''}" data-action="campaign-info-peer" data-kind="${type}" data-id="${esc(id)}" aria-current="${id===view.id?'true':'false'}">${esc(r.unit?.name||r.name)}</button>`;}).join('')}</aside>`}<aside class="info-identity"${portrait?'':' hidden'}>${portrait?`<button type="button" class="info-portrait" data-action="campaign-info-detail" data-kind="officer" data-id="${esc(portrait.id)}" aria-label="查看${esc(portrait.name)}武将详情" data-art-portrait="${esc(portrait.id)}" data-art-scene="${officer&&(view.rosterIds||page!=='当前动态')?'portrait':type==='city'?'domestic':['army','unit'].includes(type)?'command':page==='当前动态'?activityArtScene(officerActivities(s).get(portrait.id),ACTIONS[s.campaign.domestic.assignments.find(a=>a.officerId===portrait.id)?.action?.key]):'detail'}"><span>${esc(portrait.name)}</span></button>`:''}${portrait&&!['officer','unit'].includes(type)?`<p>${type==='city'?'太守':type==='army'?'军团长':'主将'} · ${esc(portrait.name)}</p>`:''}${jump}</aside><div class="info-dossier-content"><nav class="info-tabs" aria-label="详情分类">${tabs}</nav>${type==='unit'&&page==='所属武将'?`<div class="info-member-link">${jump}</div>`:''}${content}</div></div>`;
}
// Keep each list's filters in UI memory, independently of object details and saves.
export function rememberInfoDirectory(ui){
 const view=ui.infoView;if(!view||view.id)return;
 ui.infoDirectories??={};ui.infoDirectories[(view.scope||'self')+':'+view.type]={...view};
}
export function selectInfoDirectory(ui,type,scope=ui.infoView?.scope||ui.infoScope||'self'){
 rememberInfoDirectory(ui);ui.infoDirectories??={};
 ui.infoView={...ui.infoDirectories[scope+':'+type],type,scope};
 ui.infoScope=scope;ui.infoHistory=[];
 return ui.infoView;
}
export function campaignInfoMarkup(s,view={}){
 return withIntelligenceQueries(s,()=>withServingPeopleQueries(()=>renderInfo(intelligenceWorld(s),view)));
}
function renderInfo(s,view){
 const type=INFO_TYPES[view.type]?view.type:'city',data=indexWorld(s),{index:ix,strength}=data;
 if(view.id){
  if(['journey','work','envoy','scout','stipend','treasures','custody','order'].includes(view.type))return officerObject(s,data,view);
  const detail=infoSections(s,data,type,view.id,view,true);
  return {title:detail.title,body:dossierMarkup(s,type,view,ix,detail)};
 }
 const faction=r=>type==='city'&&cityInformation(s,r.id).state==='unknown'?'未知':FACTIONS[r.faction||r.owner]?.name||'—',town=id=>mapNode(s,id)?.name||'途中';
 const armyLocation=a=>a.travel?town(a.travel.from)+' → '+town(a.travel.to):town(a.location);
 const memberLocation=r=>r.army?armyLocation(r.army):r.idle?.journey?.blocked?personnelPosition(r.idle,town):town(r.city);
 const numericKeys=new Set(['gold','grain','manpower','gateHp','troops','units','supply','morale','wounded','leadership','force','intellect','politics','charm','level','cities','armies','officers']);
 const col=(key,label,value)=>({key,label,value,numeric:numericKeys.has(key)});
 const name=col('name',type==='officer'?'姓名':INFO_TYPES[type],r=>r.name||r.unit?.name),owner=col('faction','势力',faction);
 const columns={
 city:[name,owner,col('intel','情报',r=>intelligenceLabel(s,r.id)),col('province','地域',r=>r.province),col('gold','金',r=>r.gold),col('grain','存粮',r=>r.grain),col('troops','现役兵',r=>cityInformation(s,r.id).military?.troops),col('manpower','预备兵',r=>r.manpower),col('gateHp','耐久',r=>r.buildings?gateDurability(r).hp:null)],
 army:[name,owner,col('location','所在',armyLocation),col('status','状态',r=>armyOverviewStatus(s,r)),col('troops','兵力',r=>strength.get(r).soldiers),col('units','部队',r=>strength.get(r).unitCount),col('supply','携粮',r=>r.supply),col('morale','士气',r=>r.morale)],
 unit:[name,owner,col('city','所在',r=>r.unit.mission&&r.stationedCity?town(r.stationedCity):memberLocation(r)),col('army','军团',r=>r.army?.name||(r.unit.mission?'城内独立部队 · 主将外出':'城内独立部队')),col('type','兵种',r=>TROOPS[r.unit.type]?.name),col('troops','兵力',r=>r.unit.troops),col('wounded','伤兵',r=>r.unit.wounded),col('level','等级',r=>r.unit.level)],
 officer:[name,owner,col('city','所在',memberLocation),...OFFICER_STATS.map(([key,label])=>col(key,label,r=>r.unit[key]??OFFICER_BY_ID[r.unit.id]?.[key])),col('level','等级',r=>r.unit.level)],
 faction:[name,col('cities','据点',r=>ix.city.filter(c=>c.owner===r.id&&cityInformation(s,c.id).state!=='unknown').length),col('armies','军团',r=>ix.army.filter(a=>a.faction===r.id).length),col('officers','武将',r=>ix.officer.filter(o=>o.faction===r.id&&!o.personFate).length),col('troops','兵力',r=>ix.unit.filter(o=>o.faction===r.id).reduce((sum,o)=>sum+o.unit.troops,0))]
 }[type];
 const help=type==='faction'?{
  name:'势力名称。他势力的合计只统计已知对象，不能据此断定其全部实力。',
  cities:'已知由该势力控制的据点数，未探明归属的据点不计入。',
  armies:'当前情报中该势力的军团数。视野外还可能有其他军团。',
  officers:'已知的在仕武将人数。未掌握情报的人选不计入。',
  troops:'已知部队的兵力合计。视野外还可能有兵力，预备兵和伤兵另计。'
 }:type==='army'?{name:'核对要查看的军团，再结合位置、兵力和携粮判断能否支援。',status:'军团正在驻守、移动还是交战，影响能否接到新命令。',units:'军团中的部队数。比较兵力时还需留意兵员集中在几支队伍。'}:{};
 const sort=columns.some(c=>c.key===view.sort)?view.sort:'name',direction=view.direction||'asc',query=(view.query||'').trim();
 const scoped=key=>ix[key].filter(r=>view.scope!=='self'||(key==='faction'?r.id:r.faction||r.owner)===playerFaction(s));
 const all=scoped(type),searchColumns=columns.filter(c=>['name','faction','city','location','province','army','status','type'].includes(c.key));
 const matches=query?all.filter(r=>searchColumns.some(c=>String(c.value(r)??'').includes(query))):all;
 const records=matches.map(r=>({id:r.unit?.id||r.id,values:columns.map(c=>c.value(r))}));
 const rows=sortRows(records,columns.findIndex(c=>c.key===sort),direction,(r,index)=>r.values[index]);
 const cell=(r,c,i)=>{
  const value=r.values[i];
  return `<td${c.numeric?' class="numeric"':''}>${c.key==='name'?infoLink(type,r.id,value):typeof value==='number'?n(value):esc(value)}</td>`;
 };
 return {title:INFO_TYPES[type]+'情报',body:`<section class="information-directory">${type==='faction'&&view.scope!=='self'&&visionEnabled(s)?'<p class="muted">他势力仅计已知数</p>':''}<nav class="directory-tabs" aria-label="情报分类">${Object.entries(INFO_TYPES).map(([key,label])=>`<button data-action="campaign-info-tab" data-kind="${key}" aria-pressed="${type===key}">${label} ${scoped(key).length}</button>`).join('')}</nav><div class="directory-toolbar"><label class="strategy-field">查找<input id="campaign-info-query" type="search" value="${esc(view.query||'')}" placeholder="名称 / 势力 / 所在"></label><div class="info-scope-filter" aria-label="情报范围">${[['self','本势力'],['all','天下']].map(([key,label])=>`<button data-action="campaign-info-scope" data-scope="${key}" aria-pressed="${(view.scope==='self'?'self':'all')===key}">${label}</button>`).join('')}</div><p class="personnel-count">${rows.length} / ${all.length} 项</p>${query?'<button class="button secondary" data-action="campaign-info-clear">清空</button>':''}</div><div class="personnel-table-wrap" tabindex="0" aria-label="${INFO_TYPES[type]}情报列表"><table class="personnel-table info-directory"><thead><tr>${columns.map(c=>sortHeader('info',c.key,c.label,sort,direction,help[c.key])).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${columns.map((c,i)=>cell(r,c,i)).join('')}</tr>`).join('')||`<tr><td colspan="${columns.length}">${query?'没有符合条件的记录。':'暂无'+INFO_TYPES[type]+'。'}</td></tr>`}</tbody></table></div></section>`};
}
