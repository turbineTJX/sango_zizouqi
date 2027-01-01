import {isMainCity} from './city-classification.mjs';
import {metricLabel} from './visual-metrics.mjs';
import {attributeValue,columnFace} from './page-visuals.mjs';
import {relationChange} from './officer-bands.mjs';
import {gradeLabel} from './payroll-view.mjs';
import {gradeSalary} from './officer-salaries.mjs';
import {teamworkCard,teamworkFacts,harvestTeamwork} from './teamwork-feedback.mjs';
import {technologyUseText} from './technology-opportunities.mjs';
import {opportunityPanel} from './city-opportunities-view.mjs';
import {CITY_EVENTS} from './data/design/events.mjs';
import {completeDaysText,gainText} from './number-rules.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {TRAIT_DESIGNS} from './data/design/traits.mjs';
import {campaignReportMarkup} from './battle-report-view.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {DOMESTIC_INCIDENTS} from './data/design/domestic-incidents.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {ACTIONS,BUILDINGS} from './domestic-designs.mjs';
import {FACTIONS} from './engine.mjs';
import TECHNOLOGIES from './data/design/technologies.mjs';
import {mapNode} from './map-node-data.mjs';
import {playerFaction} from './player-faction.mjs';
import {scoutAssignments,scoutJourney} from './scouting-state.mjs';
import {reportText} from './report-presentation.mjs';
import {reportArtScene} from './officer-art-scenes.mjs';
import {townSprite} from './town-art.mjs';

import {DIPLOMACY_ACTIONS} from './data/design/diplomacy-rules.mjs';
import {canReviewDiplomaticReport,diplomaticOfferTitle} from './diplomatic-labels.mjs';
import {treasureCatalog} from './treasure-catalog.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('zh-CN');
const signed=n=>(n>0?'+':'')+fmt(n);
const resources=[['gold','金'],['grain','粮'],['manpower','预备兵']];
const attrs=[['leadership','统率'],['force','武力'],['intellect','智力'],['politics','政治'],['charm','魅力']];
const link=(action,label,extra='')=>`<button class="dispatch-link" data-action="${action}" ${extra}>${label}</button>`;
export function reportTone(e){
 if(e.result?.revolt==='mandate')return 'notice';
 if(e.phase==='merit'&&e.result?.growth){const growth=e.result.growth;return growth.after<growth.before?'concern':'notice';}
 if(e.phase==='incident'&&DOMESTIC_INCIDENTS[e.result?.incident?.code]?.relationDelta<0)return 'concern';
 if(e.result?.lost||e.result?.loss>0||e.category==='occupation'&&e.phase==='lost'||e.category==='battle'&&e.phase==='settled'&&e.result?.winner!=null&&e.result.winner!==e.faction)return 'concern';
 if(e.result?.reward)return 'reward';
 if(['discovered','project-resumed','loyalty-restored'].includes(e.phase))return 'notice';
 return ['budget-warning','failure','pause','cancel','offer-paused','revolt-warning','departed','loyalty-low','resigned','changed-side','DEAD','CAPTIVE','TRANSPORT_LOST'].includes(e.phase)||e.result?.lost?'concern':'notice';
}
// Only recorded outcomes belong here. Never reconstruct an old result from
// current stocks, personnel, hidden city information or a running project.
export function outcomeReportData(s,e){
 const r=e.result||{},reward=r.reward,person=OFFICER_BY_ID[e.officerId]?.name||'',place=id=>mapNode(s,id)?.name||'未知地点',faction=id=>id==='neutral'?'中立':FACTIONS[id]?.name||'未知势力',task=ACTIONS[e.key],facts=[];
 const add=(label,value)=>{if(value!==undefined&&value!==null&&value!=='')facts.push({label,value:String(value)});};
 const number=(label,n,suffix='')=>{if(Number.isFinite(n))add(label,fmt(n)+suffix);};
 let title='事项通知';
 if(e.phase==='merit'&&r.growth){
  const {before,after}=r.growth;
  title=person+(after===before?'功绩结算':after>before?'等级提升':'等级下降');
 }else if(reward?.kind==='building'){
  title=BUILDINGS[reward.buildingKey].name+(reward.mode==='repair'?'修复':reward.beforeLevel?'扩建完成':'建成');
  add('建设地点',place(reward.siteId));add('设施等级',`${reward.beforeLevel} → ${reward.afterLevel}级`);
  if(Number.isFinite(reward.afterHp))add('耐久',`${fmt(reward.beforeHp)} → ${fmt(reward.afterHp)} / ${fmt(reward.maxHp)}`);
  for(const [key,label]of resources)if(reward.incomeDelta[key])add('基础'+label+'产出',signed(reward.incomeDelta[key])+'／旬');
  if(!Object.values(reward.incomeDelta).some(Boolean))add('设施用途',BUILDINGS[reward.buildingKey].description);
 }else if(reward?.kind==='technology'){
  const tech=TECHNOLOGIES.records.find(t=>t.id===reward.technologyId);title=(tech?.name||'技术')+'研究完成';add('解锁效果',tech?.parameters.description);add('本城配合',technologyUseText(reward.technologyId));
 }else if(reward?.kind==='officer'){
  title=person+'加入本方';add('签约地点',place(reward.location));add('赴任状态',reward.destination?'赴任途中':'已在本城');if(reward.destination)add('赴任目的地',place(reward.destination));
  if(r.signing)add('促成签约',r.signing);
  if(r.grade){add('签约官阶',gradeLabel(r.grade));number('月俸',gradeSalary(r.grade),'金');}
  number('接洽次数',r.attempts,'次');number('接洽总费用',r.cost,'金');number('接洽用时',r.elapsed,'天');
 }else if(e.phase==='budget-warning'&&r.budget){
  const b=r.budget,gap=b.fundingShortages||b.shortages;title=place(e.cityId)+'钱粮不足';
  for(const [key,label]of resources.slice(0,2))if(gap?.[key]>0)add(label+'缺口','约 '+fmt(gap[key]));
  if(Number.isFinite(b.fundingDaysSupply))add('现粮可维持','约 '+completeDaysText(b.fundingDaysSupply)+'天');
  for(const [key,label]of resources.slice(0,2)){
   number('报事时存'+label,b.stocks?.[key]);number(`未来${b.days}天预计${label}收入`,b.income?.[key]);number(`未来${b.days}天预计${label}支出`,b.costs?.[key]);number('已预留'+label,b.reserve?.[key]);
  }
 }else if(e.phase==='bandit-loot'&&r.banditLoot){
  title='讨贼缴获';number('缴获金',r.banditLoot.gold,'金');number('缴获粮',r.banditLoot.grain,'粮');
 }else if(e.phase==='bandit-delivery'){
  title='战利品入库';number('实际入库金',r.gold,'金');number('实际入库粮',r.grain,'粮');
 }else if(e.category==='battle'&&e.phase==='settled'){
  title=r.winner===null?'双方收兵':r.winner===e.faction?'本方获胜':'本方败退';
  for(const [key,label]of [['remaining','本方余兵'],[r.stats?.retainedWounded===undefined?'wounded':'retainedWounded',r.stats?.retainedWounded===undefined?'本方伤兵':'本方收回伤兵'],['killed','本方阵亡'],['initial','本方参战'],['escaped','本方逃散']])number(label,r.stats?.[key],'人');
 }else if(e.category==='occupation'){
  if(r.revolt==='mandate'){
   title=person+'奉诏分镇';add('交接地点',place(e.cityId));
  }else title=place(e.cityId)+(r.revolt?(e.phase==='lost'?'发生反叛':'举兵自立'):e.phase==='lost'?'失守':'已占领');
  add('归属',faction(r.previous)+' → '+faction(r.owner));
  const receiver=e.phase==='lost'?faction(r.owner)+'军':'';
  for(const [key,label]of resources)if(r.resources){number(receiver+'接收'+label,r.resources.retained?.[key]);number('散失'+label,r.resources.lost?.[key]);}
 }else if(e.phase==='incident'&&r.incident){
  const incident=r.incident;title=DOMESTIC_INCIDENTS[incident.code]?.name||'内政纪事';
  for(const [key,label]of resources)if(incident.resources?.delta[key])add(label+'变化',`${fmt(incident.resources.before[key])} → ${fmt(incident.resources.after[key])}（${signed(incident.resources.delta[key])}）`);
  if(incident.relationship)add('交情',`${OFFICER_BY_ID[incident.sourceOfficerId]?.name}与${OFFICER_BY_ID[incident.otherOfficerId]?.name}：${relationChange(incident.relationship)}`);
 }else if(e.phase==='event'&&Number.isFinite(r.loss)){
  title=r.hazard?CITY_EVENTS[r.hazard].name+'结束':r.loss?'粮食受损':'灾情结束';
  number(r.hazard==='disaster'?'实际少收':'实际损失',r.loss,'粮');
  if(r.prevented)number('处置保住',r.prevented,'粮');
 }else if(e.category==='talent'&&e.phase==='revolt-warning'&&r.revolt==='mandate'){
  title=person+'将奉诏分镇';
 }else if(e.category==='talent'){
  title=person+({discovered:'已发现','career-request':({post:'求任',growth:'求历练',rank:'求晋阶',command:'请领军',governor:'请任太守',district:'请督两城'}[r.requestKind]||'提出诉求'),'revolt-warning':'有自立之意？',departed:'结伴出走','loyalty-low':'忠诚偏低',resigned:'离职','changed-side':'离开本方','offer-paused':'签约暂停','project-closed':'接洽结束',displaced:'离城'}[e.phase]||'人才消息');
 }else if(e.category==='personnel'){
  title=person+({SUCCESSION:'继任君主',DEAD:e.text?.includes('处决')?'被处决':'战死',CAPTIVE:'被俘',ESCAPED:'脱身',TRANSPORT_LOST:'运输受损',RANSOM:'获赎',RELEASE:'获释',SCOUT_INTEL:'侦察发现'}[e.phase]||'人员消息');
 }else if(e.category==='domestic'){
  title=(task?.name||'事务')+({complete:'完成',failure:r.result==='部分达成'?'部分达成':'受阻',pause:'暂停',cancel:'中止','order-cancel':'取消',merit:'功绩结算',event:'消息'}[e.phase]||'');
  if(e.phase==='event'&&r.opportunity)title=CITY_EVENTS[r.opportunity]?.name||title;
 }else if(e.category==='diplomacy'){
  title={pending:'外交方案待批准',signed:'外交方案已签署',fulfilled:'条约已履行',blocked:'外交履约受阻',failed:'外交失败',war:'战事变化',city:'领土交接',prisoner:'俘虏交接',aid:'援军消息','aid-end':'援军结束',withdrawal:'退兵消息',effective:'条约生效',expired:'条约到期',expiring:'条约即将到期'}[e.phase]||'外交消息';
  const p=[...(s.campaign.diplomacy?.proposals||[]),...(s.campaign.diplomacy?.contracts||[])].find(p=>p.id===r.proposalId&&p.version===r.version&&p.factions.includes(e.faction));
  if(p){
   if(e.phase==='pending')title=diplomaticOfferTitle(p,e.faction,faction(p.factions.find(f=>f!==e.faction)));
   add('对方',p.factions.filter(f=>f!==e.faction).map(faction).join('、'));
   // Signed/approved terms preserve the offer before any deliveries. Pending
   // terms are read only for the exact reported version, never a new quote.
   const saved=p.signedTerms||Object.values(p.approvals||{}).find(a=>a.version===r.version)?.terms;
   let clauses=p.clauses;if(saved){try{const terms=JSON.parse(saved);if(terms.version===r.version)clauses=terms.clauses;}catch{}}
   for(const c of clauses.filter(c=>!r.clauseId||c.id===r.clauseId)){
    const side=(c.from===e.faction?'本方':'对方')+(e.phase==='pending'?'拟':'约定'),action=c.resettlement?'安置军民':DIPLOMACY_ACTIONS[c.kind]||'履行';
    if(['gold','grain','manpower','supply'].includes(c.kind))number(side+action,c.amount,c.kind==='gold'?'金':c.kind==='manpower'?'人':'粮');
    else if(c.kind==='submission')add(side+action,c.territory.map(place).join('、'));
    else if(c.cityId||c.targetId)add(side+action,place(c.cityId||c.targetId));
    else if(c.officerId)add(side+action,OFFICER_BY_ID[c.officerId]?.name||'未知武将');
    else if(c.enemy)add(side+action,faction(c.enemy));
    else add(side+'义务',action);
    if(c.kind==='deploy')number(side+'援军兵力',c.troops,'人');
    if(c.duration)number(action+'期限',c.duration,'天');
    if(c.quota){number(action+'总额度',c.quota,'粮');if(Number.isFinite(c.unitPrice))add(action+'单价',c.unitPrice+'金／粮');}
    if(c.deferred)add(action+'偿付时间','签署后第'+c.dueOffset+'天');
    if(c.milestone)add(action+'支付条件','援军抵达');
    if(c.after?.length)add(action+'生效条件','前置交付完成');
   }
  }
 }else if(e.category==='treasure'){
  title=e.phase==='delivered'?'宝物已送达':'获得宝物';
  const catalog=treasureCatalog(s);for(const id of r.treasureIds||[r.treasureId])if(catalog[id]){add('宝物',catalog[id].name);add('效果',catalog[id].description);}
 }
 if(e.phase==='signed'&&r.grade&&reward?.kind!=='officer'){add('签约官阶',gradeLabel(r.grade));number('月俸',gradeSalary(r.grade),'金');}
 if(e.key==='buy')number('预付费用',r.prepaid,'金');
 if(e.key==='sell'&&r.saleGross!==undefined){
  number('售出粮食',r.actual,'粮');number('货款',r.saleGross,'金');number('扣除手续费',r.spent,'金');
 }
 if(r.resourceCredit)for(const [key,label]of resources)if(r.resourceCredit[key]||key===({cash:'gold',grain:'grain',recruit:'manpower'}[task?.kind]))number('实际入库'+label,r.resourceCredit[key]);
 if(!reward&&['heal','repair'].includes(task?.kind))number(task.kind==='heal'?'恢复伤兵':'恢复耐久',r.actual,task.kind==='heal'?'人':'');
 if(reward?.kind!=='officer'&&r.saleGross===undefined)number('本次净费用',r.spent,'金');
 number('退回费用',r.refund,'金');
 if(r.growth){add('功绩',signed(r.growth.gained));add('等级',`${r.growth.before} → ${r.growth.after}级`);for(const name of r.growth.unlocked||[])add('新获能力',name);}
 return {title,facts};
}
function reportFactsMarkup(facts,compact=false){
 if(!facts.length)return '';
 return `<dl class="report-facts ${compact?'report-facts-compact':''}">${facts.map(({label,value})=>`<div><dt>${metricLabel(label,esc(label))}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}
function reportContextMarkup(s,e){
 return `<dl class="report-context"><div><dt>${metricLabel('日期')}</dt><dd>${esc(campaignDate(s,{day:e.day}))}</dd></div>${e.siteId?`<div><dt>${metricLabel('地点')}</dt><dd>${esc(mapNode(s,e.siteId)?.name||'未知地点')}</dd></div>`:''}</dl>`;
}
function reportActions(s,e,detail=false,battleId=e.result?.battleId){
 const ownCity=s.cities.find(c=>c.id===e.cityId)?.owner===playerFaction(s),r=e.result||{};
 return (detail&&r.reward?.kind==='officer'?link('campaign-info-detail','查看武将',`data-kind="officer" data-id="${esc(r.reward.officerId)}"`):'')+
 (e.category==='talent'&&e.phase==='career-request'&&e.faction===playerFaction(s)&&s.campaign.stipends[e.officerId]?.faction===e.faction&&
  s.campaign.stipends[e.officerId].career.request?.opened===e.day?link('faction-directory','查看诉求','data-kind="officer" data-petitions'):'')+
 (e.category==='diplomacy'&&e.phase==='pending'&&canReviewDiplomaticReport(s,e)?`<button class="button primary" data-action="diplomacy-review" data-proposal="${r.proposalId}">核阅方案</button>`:'')+
 (e.category==='battle'&&s.campaign.battles.some(b=>b.id===battleId&&b.settled)?link('campaign-replay','战场回放',`data-battle="${esc(battleId)}"`):'')+
 (ownCity&&(detail||!r.reward||r.reward.kind==='building')?link('campaign-info-detail','查看'+esc(mapNode(s,e.cityId).name),`data-kind="city" data-id="${esc(e.cityId)}"`):'');
}
export function activityReportMarkup(s,e){
 if(!e||e.faction!==playerFaction(s))return '<p class="muted">事项已结束</p>';
 const battle=settledReportRecord(s,e);
 if(battle)return battleDispatch(s,e,battle,true);
 const {title,facts}=outcomeReportData(s,e),names=(e.officerIds||[]).map(id=>OFFICER_BY_ID[id]?.name).filter(Boolean);
 const reward=e.result?.reward,person=reward?.kind==='officer'?`<dl class="reward-attributes">${attrs.map(([key,label])=>`<div><dt>${columnFace(label)}</dt><dd>${attributeValue(reward.stats[key])}</dd></div>`).join('')}</dl>${reward.traits.length?`<div class="reward-traits">${reward.traits.map(t=>link('ability-reference',esc(t.name),`data-kind="trait" data-id="${esc(t.id)}"`)).join('')}</div>`:''}`:'';
 return `<section class="activity-report-detail" data-activity-node="${esc(e.id)}"><h3>${esc(title)}</h3>${reportContextMarkup(s,e)}${person}${reportFactsMarkup(facts)}<p class="report-narrative">${reportText(e.text,names)}</p><div class="report-actions">${reward?.kind==='building'?link('reward-show-building','查看设施',`data-node="${esc(e.id)}"`):''}${reportActions(s,e,true)}</div></section>`;
}
function rewardFields(fields){
 return `<dl class="reward-expenses">${fields.map(([label,value])=>`<div><dt>${metricLabel(label,esc(label))}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}
function rewardBody(s,e){
 const r=e.result?.reward;if(!r)return '';
 if(r.kind==='officer'){
  const u=OFFICER_BY_ID[r.officerId],home=mapNode(s,e.cityId),place=mapNode(s,r.location);
  return `<span class="reward-kicker">新入麾下</span><h3>${esc(u.name)}${u.courtesy?`<small>字 ${esc(u.courtesy)}</small>`:''}</h3><div class="reward-arrival">${r.destination?`签约时在${esc(place?.name)}，沿路前往${esc(home?.name)}赴任`:`签约时已在${esc(home?.name)}`}</div><dl class="reward-attributes">${attrs.map(([k,label])=>`<div><dt>${columnFace(label)}</dt><dd>${attributeValue(r.stats[k])}</dd></div>`).join('')}</dl>${r.traits.length?`<div class="reward-traits">${r.traits.map(t=>link('ability-reference',esc(t.name),`data-kind="trait" data-id="${esc(t.id)}"`)).join('')}</div>`:''}${e.result.signing?`<div class="reward-cost">${esc(e.result.signing)}</div>`:''}${rewardFields([...(e.result.grade?[['官阶',gradeLabel(e.result.grade)],['月俸',fmt(gradeSalary(e.result.grade))+'金']]:[]),...(e.result.signing?[['接洽',fmt(e.result.attempts)+'次']]:[]),['投入',fmt(e.result.cost)+'金'],['耗时',fmt(e.result.elapsed)+'天']])}${link('campaign-info-detail','查看武将',`data-kind="officer" data-id="${esc(r.officerId)}"`)}${s.campaign.phase==='planning'&&s.cities.find(c=>c.id===e.cityId)?.owner===playerFaction(s)?link('domestic-alert-city','人员安排',`data-town="${esc(e.cityId)}"`):''}`;
 }
 if(r.kind==='building'){
  const b=BUILDINGS[r.buildingKey],site=mapNode(s,r.siteId);
  const delta=resources.filter(([k])=>r.incomeDelta[k]>0).map(([k,label])=>[label,'+'+fmt(r.incomeDelta[k])+'／旬']);
  return `<span class="reward-kicker">${r.mode==='repair'?'设施修复':r.beforeLevel?'设施扩建':'新设施建成'}</span><h3>${esc(b.name)}<small>${esc(site?.name)}</small></h3><div class="reward-level"><span>${r.mode==='repair'?fmt(r.beforeHp)+' / '+fmt(r.maxHp):r.beforeLevel+'级'}</span><i>→</i><strong>${r.mode==='repair'?fmt(r.afterHp)+' / '+fmt(r.maxHp):r.afterLevel+'级'}</strong></div>${delta.length?`<div class="reward-effect">城市基础产出${rewardFields(delta)}</div>`:`<div class="reward-effect">${esc(b.description)}</div>`}${rewardFields([...(e.result.spent===undefined?[]:[['实际花费',fmt(e.result.spent)+'金']]),['经办',OFFICER_BY_ID[e.officerId]?.name||mapNode(s,e.cityId)?.name]])}${link('reward-show-building','查看设施',`data-node="${esc(e.id)}"`)}`;
 }
 if(r.kind==='technology'){
  const tech=TECHNOLOGIES.records.find(t=>t.id===r.technologyId);
  return `<h3>${esc(tech?.name)}</h3><div class="reward-effect">${esc(mapNode(s,e.cityId)?.name)}：${esc(tech?.parameters.description)}${esc(technologyUseText(r.technologyId))}</div>${link('campaign-info-detail','查看城市',`data-kind="city" data-id="${esc(e.cityId)}"`)}`;
 }
 return '';
}
function settledReportRecord(s,e){
 if(e.category!=='battle'||e.faction!==playerFaction(s))return null;
 const id=e.phase==='settled'?e.result?.battleId:e.result?.banditLoot?.battleId;
 return id&&s.campaign.battles?.find(b=>b.id===id&&b.settled&&b.report);
}
function battleDispatch(s,e,battle,detail){
 const actions=reportActions(s,e,detail,battle.id);
 return `<article class="battle-dispatch" data-report-node="${esc(e.id)}">${reportContextMarkup(s,e)}${campaignReportMarkup(s,battle)}<div class="report-actions">${detail?'':link('activity-alert-record','查看事项 ↗',`data-node="${esc(e.id)}"`)}${actions}</div></article>`;
}
export function outcomeReportMarkup(s,e){
 const battle=settledReportRecord(s,e);
 if(battle)return battleDispatch(s,e,battle,false);
 const officer=OFFICER_BY_ID[e.officerId],name=officer?.name||'纪事',reward=e.result?.reward,body=rewardBody(s,e),data=outcomeReportData(s,e);
 const portrait=reward?.kind==='building'?`<svg class="reward-building-art" viewBox="-70 -105 140 130" role="img" aria-label="${esc(BUILDINGS[reward.buildingKey].name)}">${townSprite(reward.buildingKey,{width:130,id:e.id+'-reward'})}</svg>`:`<div class="report-portrait" ${officer?`data-art-portrait="${esc(e.officerId)}" data-art-scene="${reward?.kind==='officer'?'detail':reportArtScene(e)}"`:''}><span>${esc(name.slice(0,1))}</span></div>`;
 const pairing=teamworkFacts(s,[e])[0];
 const seat=s.cities.find(c=>c.id===e.cityId);
 const reassure=['loyalty-low','revolt-warning'].includes(e.phase)&&e.result?.revolt!=='mandate'&&isMainCity(seat)&&seat.owner===playerFaction(s)&&seat.units.some(u=>u.id===e.officerId);
 const original=`<p>${reportText(e.text,e.officerIds?.map(id=>OFFICER_BY_ID[id]?.name).filter(Boolean)|| (officer?[name]:[]))}</p>`+(reassure?link('domestic-direction-open','人才事务',`data-town="${esc(e.cityId)}" data-direction="talent"`):'');
 const many=data.facts.length>3;
 const overview=many?link('activity-alert-record','查看事项 '+data.facts.length+' 项',`data-node="${esc(e.id)}"`):link('activity-alert-record','查看事项 ↗',`data-node="${esc(e.id)}"`);
 return `<article class="report-dispatch report-${reportTone(e)} ${reward?'reward-'+reward.kind:''}" data-report-node="${esc(e.id)}" data-report-tone="${reportTone(e)}"><aside class="report-speaker">${portrait}<b>${esc(reward?.kind==='building'?BUILDINGS[reward.buildingKey].name:name)}</b></aside><div class="report-message">${reportContextMarkup(s,e)}${pairing?teamworkCard(pairing):''}${body||`<h3>${esc(data.title)}</h3>${many?'':reportFactsMarkup(data.facts,true)}`}${body?`<details class="reward-source"><summary>办理经过</summary>${original}</details>`:many&&e.phase!=='loyalty-low'?'':original}<div class="report-actions">${overview}${reportActions(s,e)}</div></div></article>`;
}
function supervisionSummary(report){
 if(!report)return '';
 const names=report.supervisors.map(r=>OFFICER_BY_ID[r.officerId].name).join('、');
 const {points,gain,metric,grade}=report;
 const percentage=['经营加成','建设优惠','防护'].includes(metric);
 const amount=percentage?gainText(gain*100)+' 个百分点':gainText(gain)+(metric==='施工进度'?' 天':metric==='研究进度'?'点':'');
 const changes=[];
 if(grade)changes.push(`判定由${grade.before}转为${grade.after}`);
 if(gain)changes.push(`${metric}额外增加${amount}`);
 if(!changes.length)changes.push(`办成把握提高${gainText(points)}个百分点`);
 return `太守${names}督办，${changes.join('，')}。`;
}
function appointmentReceipts(s,e){
 const ids=new Set(e.result.appointmentIds);
 if(!ids.size)return '';
 const entries=s.campaign.activity.nodes.filter(n=>ids.has(n.id)&&n.faction===e.faction);
 const regular=entries.filter(n=>n.phase==='governance').map(n=>{
  const gain=n.result.extra;
  return [e.result.cities.find(c=>c.id===n.cityId)?.name||'—',OFFICER_BY_ID[n.officerId].name,gain.gold,gain.grain,gain.manpower];
 });
 const cityIncome=regular.length?`<div class="governor-income"><b>太守常规增收</b>${listDetail('太守常规增收',['城市','太守','金','粮','预备兵'],regular,'城')}</div>`:'';
 const items=entries.filter(n=>n.phase!=='governance');
 if(!items.length)return cityIncome;
 const priority=n=>n.phase==='inquiry'?10:n.result.assistance||n.result.introduction?9:n.result.opportunity?8:n.result.supervision?.gain>0?7:n.result.reward?6:['gift-settled','SCOUT_COMPLETE','cooperation'].includes(n.phase)?5:n.result.traits?.length&&n.result.actual>0?4:n.phase==='pending'||n.phase==='signed'?3:1;
 items.sort((a,b)=>priority(b)-priority(a)||b.sequence-a.sequence);
 const rows=items.map(n=>{
  const r=n.result,def=ACTIONS[n.key],name=OFFICER_BY_ID[n.officerId].name;
  const role=n.phase==='incident'?DOMESTIC_INCIDENTS[r.incident.code]?.name:n.category==='diplomacy'?'出使':n.category==='personnel'?'侦察':n.phase==='inquiry'?'访贤':def?.name||'内政';
  const trait=r.traits?.map(id=>TRAIT_DESIGNS[id]?.name).filter(Boolean).join('、');
  const expense=r.spent>0&&n.key!=='sell'&&def?.kind!=='build'?`支出${r.spent}金。`:'';
  const timing=r.workDays&&def?.kind==='trade'&&r.actual>0?`用时${r.workDays}天，较通常工期缩短${def.days-r.workDays}天。`:'';
  const text=n.text.replace(/。+/g,'。');
  const result=n.category==='diplomacy'?`${name}出使，${text}`:text;
  return [campaignDate(s,{day:n.day}),name,role,trait||'—',result+supervisionSummary(r.supervision)+timing+expense];
 });
 return `<div class="appointment-receipts"><b>任职成效</b>${listDetail('任职成效',['日期','武将','职事','相关特性','办理结果'],rows)}<div class="officer-receipt"><span class="domestic-slot-portrait" data-art-portrait="${esc(items[0].officerId)}"><span>${esc(rows[0][1].slice(-1))}</span></span><p>${esc(rows[0][4])}</p></div></div>${cityIncome}`;
}
// A finished scout leaves the active roster immediately. Keep its actual
// observations and outcome accessible from the same receipt as the harvest.
export function scoutTurnSummary(s,harvest){
 const own=playerFaction(s);
 if(!harvest||harvest.faction!==own||s.campaign.allAI)return '';
 const ids=new Set(harvest.result.appointmentIds);
 const reports=s.campaign.activity.nodes.filter(n=>ids.has(n.id)&&n.faction===own&&n.category==='personnel'&&
  ['SCOUT_COMPLETE','SCOUT_INTEL'].includes(n.phase));
 const tasks=scoutAssignments(s).filter(t=>t.faction===own);
 const trips=tasks.map(t=>[mapNode(s,t.homeCity).name,mapNode(s,t.targetCity).name,t.paused?'暂停':scoutJourney(s,t.location,t.route,t.progress).days+'天']);
 if(!reports.length&&!trips.length)return '';
 const arrived=reports.filter(n=>n.phase==='SCOUT_COMPLETE').length;
 const label=arrived?(arrived>1?arrived+'队':'')+'斥候已抵达，查看探报':'探报 '+reports.length+'条';
 const intel=reports.length?listDetail('本旬探报',['日期','探报'],reports.map(n=>[campaignDate(s,{day:n.day}),n.text]),'条',label):'';
 const eta=trips.length===1?`<span>${esc(trips[0][1])}</span><span>${tasks[0].paused?'侦察暂停':'侦察还需'+trips[0][2]}</span>`:
  trips.length?listDetail('斥候行程',['派出','终点','剩余'],trips,'队','斥候 '+trips.length+'队'):'';
 return `<span class="scout-turn-summary">${intel}${eta}</span>`;
}
export function harvestStripMarkup(s,ui={}){
 const e=s.campaign.activity.nodes.findLast(n=>n.phase==='harvest'&&n.faction===playerFaction(s));if(!e)return '';
 const r=e.result,teams=harvestTeamwork(s,e),net=r.turnNet||r.net;
 if(ui.foldedHarvest===e.id)return '<button class="harvest-strip harvest-reopen" data-action="harvest-toggle" aria-expanded="false">本旬收获</button>';
 const toggle='<button class="harvest-fold" data-action="harvest-toggle" data-receipt="'+esc(e.id)+'" aria-expanded="true">收起</button>';
 const gross=k=>r.recurring[k]+r.work[k];
 const line=(label,values,delta=false)=>'<tr><th scope="row">'+label+'</th>'+resources.map(([key])=>'<td class="'+(delta&&values[key]<0?'is-negative':'')+'">'+(delta?signed:fmt)(values[key])+'</td>').join('')+'</tr>';
 const planning=r.turnNet&&Object.fromEntries(resources.map(([k])=>[k,r.turnNet[k]-r.net[k]]));
 const ledger='<table class="harvest-ledger"><thead><tr><th>收支</th>'+resources.map(([,label])=>'<th>'+metricLabel(label)+'</th>').join('')+'</tr></thead><tbody>'+
  (planning?line('旬初',r.opening)+line('筹划增减',planning,true):'')+
  (r.net?line('执行增减',r.net,true):'')+line('旬末',r.stocks)+
  '<tr class="harvest-totals"><th>其中入库</th>'+resources.map(([k])=>'<td><b>+'+fmt(gross(k))+'</b></td>').join('')+'</tr></tbody></table>';
 return `<details class="harvest-strip" data-harvest-turn="${r.turn}"><summary><span class="harvest-title">${campaignDate(s,{turn:r.turn,period:true})}收获 · ${r.turnNet?'全旬净变化':net?'执行净变化':'入库'}</span>${toggle}<span class="harvest-change">${resources.map(([k,label])=>`<span>${metricLabel(label)}<b class="${net?.[k]<0?'is-negative':''}">${signed(net?net[k]:gross(k))}</b></span>`).join('')}</span><span class="harvest-counts">${[['officers','人才'],['buildings','设施'],['technologies','技术']].filter(([k])=>r.counts[k]).map(([k,label])=>`<span>${label} <b>+${r.counts[k]}</b></span>`).join('')}</span>${scoutTurnSummary(s,e)}${teams.preview}</summary><div class="harvest-body">${ledger}${teams.details}${opportunityPanel(s)}${appointmentReceipts(s,e)}<details class="harvest-city-details"><summary>各城入库</summary><table><thead><tr><th>城市</th>${resources.map(([,label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${r.cities.map(c=>`<tr><td>${esc(c.name)}</td>${resources.map(([k])=>`<td>+${fmt(c.credited[k]+c.work[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></details>${r.nodeIds.length?link('harvest-review','查看成果',`data-node="${esc(e.id)}"`):''}</div></details>`;
}
