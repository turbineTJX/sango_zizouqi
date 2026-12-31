import {ACTIONS,BUILDINGS} from './domestic-designs.mjs';
import {GOVERNOR_SUPERVISION_RULES} from './data/design/domestic-actions.mjs';
import TECHNOLOGIES from './data/design/technologies.mjs';
import {mapNode} from './map-node-data.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {campaignTurn} from './campaign-calendar.mjs';
import {validMeritGrowth,PROGRESSION} from './progression.mjs';
import {activityBySource} from './activity-query-index.mjs';
import {governorApprover} from './city-governance.mjs';
import {validGrainTradeReceipt} from './grain-trade-receipts.mjs';

// References are kept only for the most recent harvest. Pending diplomacy
// belongs to the envoy's faction and is never counted as treaty settlement.
export function appointmentResult(n){
 if(!n.officerId)return false;
 if(n.category==='domestic'&&n.phase==='incident')return !!n.result.resourceCredit||n.result.incident?.relationship?.delta>0;
 if(n.category==='domestic')return !!n.key&&['complete','failure'].includes(n.phase)||n.phase==='inquiry'||n.phase==='governance'||n.phase==='cooperation'&&n.result.success&&n.result.actual>0;
 if(n.category==='personnel')return ['SCOUT_COMPLETE','SCOUT_INTEL'].includes(n.phase);
 if(n.category==='diplomacy')return n.result.ownEnvoy===true&&['pending','signed','gift-settled','rejected','departure','homecoming'].includes(n.phase);
 return false;
}

// Factual outcomes live in the daily ledger. Reports only select these nodes.
export function appendActivityNode(s,{sourceId,category,phase,faction,officerId=null,officerIds=[],cityId=null,siteId=cityId,key=null,text,result={}}){
 const ledger=s.campaign.activity;if(!ledger)return null;
 const existing=activityBySource(ledger.nodes,sourceId);if(existing)return existing;
 const c=s.cities.find(c=>c.id===cityId),approver=c?.owner===faction&&governorApprover(s,c);
 if(approver&&['domestic','talent'].includes(category))result={...result,governorApprover:approver};
 const sequence=ledger.nextSequence++,node={id:'activity:'+sequence,sourceId,sequence,day:s.campaign.day,category,phase,faction:faction||'neutral',officerId,officerIds:[...new Set([officerId,...officerIds].filter(Boolean))],cityId,siteId,key,text,result:structuredClone(result),read:false};
 ledger.nodes.push(node);return node;
}
function harvestCompletion(n){
 return n.category==='domestic'&&n.phase==='complete'&&['building','technology'].includes(n.result?.reward?.kind);
}
export function importantActivityNode(n){
 if(harvestCompletion(n))return false;
 // Stamp delegation when the outcome happens, so toggling it cannot hide old
 // reports or make completed ordinary work interrupt again after a reload.
 if(n.result?.governorApprover){
  if(n.phase==='event'&&(n.result.opportunity==='master'||n.result.loss===0))return false;
  if(n.phase==='merit'||n.category==='domestic'&&n.phase==='complete')return false;
  if(n.category==='talent'&&['discovered','signed'].includes(n.phase))return false;
  if(n.phase==='incident'){
   const r=n.result.incident;
   if(r?.resources&&Object.values(r.resources.delta).every(n=>n>=0)&&r.relationship.delta>=0)return false;
  }
 }
 if(n.category==='domestic'&&n.phase==='incident')return true;
 if(n.phase==='merit')return n.result.leveled===true;
 if(n.category==='domestic'&&['harvest','harvest-start'].includes(n.phase))return false;
 if(n.category==='domestic'&&n.phase==='budget-warning'&&n.result?.budget){
  const b=n.result.budget;
  if(b.fundingShortages)return b.fundingShortages.grain>0||b.fundingShortages.gold>0;
  return b.shortages.grain>0||b.costs.gold>0&&b.shortages.gold>0;
 }
 if(n.category==='diplomacy')return ['effective','expired','expiring'].includes(n.phase)?n.result?.important===true:['pending','signed','fulfilled','blocked','failed','war','city','prisoner','aid','aid-end','withdrawal'].includes(n.phase);
 if(n.category==='treasure')return ['acquired','delivered'].includes(n.phase);
 if(n.category==='battle'||n.category==='occupation')return true;
 if(n.category==='personnel')return ['SUCCESSION','DEAD','CAPTIVE','ESCAPED','TRANSPORT_LOST','RANSOM','RELEASE','SCOUT_INTEL'].includes(n.phase);
 if(n.category==='talent')return ['discovered','signed','career-request','revolt-warning','departed','loyalty-low','resigned','changed-side','offer-paused','project-closed','displaced'].includes(n.phase);
 const kind=ACTIONS[n.key]?.kind,r=n.result;
 if(['hire','persuade'].includes(kind)&&['complete','failure'].includes(n.phase)&&!r?.leveled)return false;
 return ['budget-warning','event','pause','order-cancel','cancel'].includes(n.phase)||n.phase==='failure'&&['build','rescue'].includes(kind)||n.phase==='complete'&&(kind==='rescue'&&r.changed||r.leveled);
}
// Keep both ledger entries, but show the outcome that already includes the same upgrade.
function reportedMeritPairs(s){
 const nodes=s.campaign.activity.nodes,bySource=new Map(nodes.map(n=>[n.sourceId,n])),pairs=new Map();
 for(const n of nodes){
  if(n.category!=='domestic'||!['complete','failure'].includes(n.phase)||!n.result.leveled||!(harvestCompletion(n)||importantActivityNode(n)))continue;
  const m=bySource.get(n.result.meritSourceId);
  if(m?.phase==='merit'&&m.faction===n.faction&&m.officerId===n.officerId&&m.day===n.day&&m.cityId===n.cityId&&JSON.stringify(m.result.growth)===JSON.stringify(n.result.growth))pairs.set(n.id,m.id);
 }
 return pairs;
}
export function pendingActivityReports(s){
 const covered=new Set(reportedMeritPairs(s).values());
 return (s.campaign?.activity?.nodes||[]).filter(n=>n.faction===playerFaction(s)&&importantActivityNode(n)&&!n.read&&!covered.has(n.id)).sort((a,b)=>a.sequence-b.sequence);
}
// Resolved events never need a reply. Keep their original receipts for the
// current and previous ten-day turn, including stories settled by a governor.
export function recentActivityReports(s){
 const previousTurn=campaignTurn(s.campaign.day)-1,own=playerFaction(s);
 const covered=new Set(reportedMeritPairs(s).values());
 return s.campaign.activity.nodes.filter(n=>n.faction===own&&campaignTurn(n.day)>=previousTurn&&!covered.has(n.id)&&
  !(n.category==='diplomacy'&&n.phase==='pending')&&
  (importantActivityNode(n)||n.category==='domestic'&&['incident','event'].includes(n.phase)))
  .sort((a,b)=>b.day-a.day||a.sequence-b.sequence);
}
export function acknowledgeActivityReports(s,ids){
 const selected=new Set(ids);for(const [outcome,merit]of reportedMeritPairs(s))if(selected.has(outcome))selected.add(merit);
 for(const n of s.campaign.activity.nodes)if(selected.has(n.id)&&n.faction===playerFaction(s))n.read=true;
}
export function activityNodeEntry(s,n){return {milestone:true,nodeId:n.id,sequence:n.sequence,place:mapNode(s,n.siteId)?.name||'战略事项',action:n.text,progress:null,category:n.category,phase:n.phase};}
export function siteActivityDays(s,id,{beforeDay=s.campaign.day,limit=30}={}){
 const end=Math.min(s.campaign.day,Math.max(1,beforeDay)),start=end,nodes=s.campaign.activity.nodes.filter(n=>n.siteId===id&&n.faction===playerFaction(s));
 return {start,end,rows:Array.from({length:end-start+1},(_,i)=>{const day=end-i;return {day,actions:nodes.filter(n=>n.day===day).map(n=>activityNodeEntry(s,n))};})};
}
export function validateActivityNodes(s,fail){
 const ledger=s.campaign.activity;fail(Array.isArray(ledger.nodes)&&Number.isSafeInteger(ledger.nextSequence)&&ledger.nextSequence>0);
 const ids=new Set(),sources=new Set(),sequences=new Set();let prior=0,day=1;
 for(const n of ledger.nodes){
  fail(n&&Number.isSafeInteger(n.sequence)&&n.sequence>prior&&n.sequence<ledger.nextSequence&&n.id==='activity:'+n.sequence&&typeof n.sourceId==='string'&&n.sourceId.length>0&&!ids.has(n.id)&&!sources.has(n.sourceId));
  fail(Number.isSafeInteger(n.day)&&n.day>=day&&n.day<=s.campaign.day&&['domestic','talent','personnel','battle','occupation','diplomacy','treasure'].includes(n.category)&&typeof n.phase==='string'&&typeof n.faction==='string'&&typeof n.text==='string'&&n.text.length>0&&typeof n.read==='boolean'&&n.result&&typeof n.result==='object');
  fail((n.officerId===null||!!OFFICER_BY_ID[n.officerId])&&Array.isArray(n.officerIds)&&n.officerIds.every(id=>!!OFFICER_BY_ID[id])&&new Set(n.officerIds).size===n.officerIds.length&&(n.officerId===null||n.officerIds.includes(n.officerId))&&[n.cityId,n.siteId].every(id=>id===null||!!mapNode(s,id))&&(n.key===null||!!ACTIONS[n.key]));
  const resourceKeys=['gold','grain','manpower'],resources=(r,signed=false)=>r&&Object.keys(r).sort().join(',')==='gold,grain,manpower'&&resourceKeys.every(k=>Number.isFinite(r[k])&&(signed||r[k]>=0)),r=n.result,reward=r.reward;
  if(n.phase==='governance')fail(n.category==='domestic'&&n.officerId&&n.cityId&&resources(r.extra)&&!r.resourceCredit,'太守增收凭据无效');
  if(r.referredBy!==undefined)fail(n.category==='talent'&&n.phase==='signed'&&r.referredBy!==n.officerId&&Object.hasOwn(OFFICER_BY_ID,r.referredBy),'举荐记录无效');
  if(n.phase==='cooperation'&&r.productive!==undefined)fail(typeof r.productive==='boolean','协作成效无效');
  if(r.supervision!==undefined){
   const g=r.supervision;
   fail(n.category==='domestic'&&['complete','failure'].includes(n.phase)&&ACTIONS[n.key]&&g&&Array.isArray(g.supervisors)&&g.supervisors.length&&
    g.supervisors.every(v=>v&&Object.hasOwn(OFFICER_BY_ID,v.officerId)&&Number.isSafeInteger(v.days)&&v.days>0&&v.days<=n.day)&&
    new Set(g.supervisors.map(v=>v.officerId)).size===g.supervisors.length&&Number.isFinite(g.points)&&g.points>=0&&g.points<=GOVERNOR_SUPERVISION_RULES.maximum&&
    Number.isFinite(g.gain)&&g.gain>=0&&(g.gain>0?typeof g.metric==='string':g.metric===null),'太守督办凭据无效');
   if(g.grade!==undefined){
    const grades=['失败','部分达成','成功','出色'];
    fail(g.grade&&g.points>0&&grades.includes(g.grade.before)&&grades.indexOf(g.grade.after)>grades.indexOf(g.grade.before),'太守督办成败记录无效');
   }
  }
  if(r.workDays!==undefined&&n.category==='domestic'&&['complete','failure'].includes(n.phase))fail(ACTIONS[n.key]?.kind==='trade'&&Number.isSafeInteger(r.workDays)&&r.workDays>0&&r.workDays<ACTIONS[n.key].days,'交易工期凭据无效');
  if(r.resourceCredit)fail(resources(r.resourceCredit),'运营入库记录无效');
  fail(validGrainTradeReceipt(n),'粮食交易回执与实收或费用不符');
  if(n.category==='occupation'&&r.resources){const receipt=r.resources;fail(['before','retained','lost'].every(key=>resources(receipt[key])&&resourceKeys.every(k=>Number.isSafeInteger(receipt[key][k])))&&resourceKeys.every(k=>receipt.before[k]===receipt.retained[k]+receipt.lost[k]),'占领资源交接记录无效');}
  if(n.phase==='merit'){
   fail(validMeritGrowth(r.growth)&&r.leveled===(r.growth.before!==r.growth.after),'功绩结算记录无效');
   if(r.scouting)fail(r.scouting.faction===n.faction&&typeof r.scouting.key==='string'&&r.scouting.turn===Math.floor((n.day-1)/10)&&r.growth.gained>=0&&r.growth.gained<=PROGRESSION.scouting.maximumPerTurn,'侦察计功记录无效');
   if(r.transport)fail(r.transport.faction===n.faction&&[r.transport.source,r.transport.target].every(id=>!!mapNode(s,id))&&r.transport.pair===[r.transport.source,r.transport.target].sort().join(':')&&r.transport.turn===Math.floor((n.day-1)/10)&&Number.isFinite(r.transport.value)&&r.transport.value>=0,'运输计功记录无效');
  }
  if(n.phase==='harvest-start')fail(Number.isSafeInteger(r.turn)&&r.turn>0&&resources(r.stocks),'旬首资源记录无效');
  if(n.phase==='harvest'){
   if(r.opening!==undefined||r.turnNet!==undefined)fail(resources(r.opening)&&resources(r.turnNet,true)&&resources(r.stocks)&&resourceKeys.every(k=>r.stocks[k]-r.opening[k]===r.turnNet[k]),'全旬收支记录无效');
   if(r.appointmentIds!==undefined){
    const receipts=new Set(ledger.nodes.filter(x=>x.faction===n.faction&&x.sequence<n.sequence&&x.day>=n.day-9&&appointmentResult(x)).map(x=>x.id));
    fail(Array.isArray(r.appointmentIds)&&r.appointmentIds.length<=receipts.size&&r.appointmentIds.every(id=>receipts.delete(id)),'任职成效引用无效');
   }
   fail(Number.isSafeInteger(r.turn)&&r.turn>0&&resources(r.recurring)&&resources(r.work)&&resources(r.stocks)&&(r.net===null||resources(r.net,true))&&Array.isArray(r.cities)&&r.cities.length<=s.cities.length&&r.cities.every(c=>!!mapNode(s,c.id)&&typeof c.name==='string'&&resources(c.credited)&&resources(c.work)),'收获入库记录无效');
   fail(r.counts&&['officers','buildings','technologies'].every(k=>Number.isSafeInteger(r.counts[k])&&r.counts[k]>=0)&&Array.isArray(r.nodeIds)&&r.nodeIds.every(id=>ids.has(id))&&new Set(r.nodeIds).size===r.nodeIds.length,'收获成果引用无效');
   for(const key of resourceKeys)fail(r.recurring[key]===r.cities.reduce((v,c)=>v+c.credited[key],0)&&r.work[key]===r.cities.reduce((v,c)=>v+c.work[key],0),'收获汇总与各城入库不符');
  }
  if(reward?.kind==='building')fail(!!BUILDINGS[reward.buildingKey]&&!!mapNode(s,reward.siteId)&&Number.isSafeInteger(reward.beforeLevel)&&reward.beforeLevel>=0&&reward.afterLevel===reward.beforeLevel+(reward.mode==='repair'?0:1)&&resources(reward.incomeDelta)&&(reward.mode===undefined||['build','repair'].includes(reward.mode)&&Number.isSafeInteger(reward.beforeHp)&&reward.beforeHp>=0&&reward.beforeHp<=reward.afterHp&&Number.isSafeInteger(reward.afterHp)&&reward.afterHp===reward.maxHp),'设施成果记录无效');
  if(reward?.kind==='technology')fail(TECHNOLOGIES.records.some(t=>t.id===reward.technologyId),'技术成果记录无效');
  if(reward?.kind==='officer')fail(reward.officerId===n.officerId&&!!OFFICER_BY_ID[reward.officerId]&&!!mapNode(s,reward.location)&&(reward.destination===null||!!mapNode(s,reward.destination))&&reward.stats&&['leadership','force','intellect','politics','charm'].every(k=>Number.isFinite(reward.stats[k])&&reward.stats[k]>=0)&&Array.isArray(reward.traits)&&reward.traits.every(t=>typeof t.id==='string'&&typeof t.name==='string'),'人才成果记录无效');
  ids.add(n.id);sources.add(n.sourceId);sequences.add(n.sequence);prior=n.sequence;day=n.day;
 }
 return sequences;
}
