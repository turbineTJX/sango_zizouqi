import {proposeFactionPlanning,commitFactionPlanning} from './ai-policy/action-runtime.mjs';
import {recommendedEnvoy} from './ai-policy/diplomatic-appointments.mjs';
import {rulerFronts,planStrategicPersonnel,safeStrategicTransportRoute} from './strategic-ai.mjs';
import {planStrategicScouting} from './strategic-scouting-ai.mjs';
import {isCampaignPlanning} from './ai-turn.mjs';
import {playerFaction} from './player-faction.mjs';
import {intelligenceWorld,cityIntelligence} from './strategic-vision.mjs';
import {factionLord} from './faction-lord.mjs';
import {cityPersonnel,residentOfficer} from './city-personnel.mjs';
import {cityStaffStatus} from './city-staff-status.mjs';
import {appointGovernor} from './campaign-personnel.mjs';
import {domesticPriority,setDomesticPriority,fillFactionAppointments} from './faction-affairs.mjs';
import {assignmentFor,besieged} from './domestic-state.mjs';
import {rankOfficerCandidates} from './officer-recommendation.mjs';
import {DIRECTIONS} from './domestic-designs.mjs';
import {syncResources} from './campaign-state.mjs';
import {requestStrategicOrder} from './strategic-orders.mjs';
import {planVictoryStrategy} from './strategic-victory.mjs';
import {victoryContext} from './strategic-context.mjs';
import {frontierPreference,FACTION_STRATEGIES} from './ai-policy/faction-methods.mjs';
import {diplomaticAssignment,factionsHostile} from './diplomacy-relations.mjs';
import {assignDiplomat,setDiplomaticGoal} from './diplomacy.mjs';
import {DIPLOMACY_GOALS} from './data/design/diplomacy-rules.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {mapNode} from './map-node-data.mjs';
import {scoutJourney} from './scouting-state.mjs';
import {cityBudget} from './city-budget.mjs';
import {recruitLocalUnits} from './campaign-muster.mjs';
import {councilTerms,councilSeat,policyChoices,goalKey,objectiveName,councilObjections} from './council-policy.mjs';

const own=s=>s.cities.filter(c=>c.owner===playerFaction(s));
const town=(s,id)=>mapNode(s,id)?.name||'—';
const person=id=>OFFICER_BY_ID[id]?.name||'—';
const path=(s,a,b)=>town(s,a)+' → '+town(s,b);
export const canDraftCouncil=s=>isCampaignPlanning(s)&&!!s.campaign.scenarioId&&!s.campaign.allAI&&!s.finished;
const government=s=>s.campaign.domestic;
const draftKey=(key,choices)=>Object.hasOwn(choices,key);

function reserved(s){
 const f=playerFaction(s),d=s.campaign.diplomacy;
 return new Set([factionLord(s,f),...own(s).map(c=>c.governor),
  ...government(s).assignments.filter(a=>!a.automatic||a.action||a.proposal).map(a=>a.officerId),
  ...[...government(s).orders,...d.orders].flatMap(o=>o.officerIds),
  ...d.assignments.map(a=>a.officerId),...s.campaign.scouting.tasks.map(t=>t.officerId),
  ...s.armies.flatMap(a=>a.units.map(u=>u.id)),...s.cities.flatMap(c=>c.domestic?.focus?.excluded||[])]);
}
function transfer(s,id,to,route){
 const o=residentOfficer(s,id);
 if(!o||o.location===to||!route?.length)return false;
 return !!requestStrategicOrder(s,{kind:'transfer',cityId:o.location,target:to,route,safeOnly:true,officerIds:[id]}).applied;
}
function prepareFront(s,g,locked,notes){
 const f=playerFaction(s),view=intelligenceWorld(s,f),stage=g.staging;
 if(!stage||!['capture','defend'].includes(g.kind))return;
 const ids=g.ids||[];
 let depart=g.kind==='capture'&&g.ready&&ids.length;
 if(depart&&g.targetFaction!=='neutral'&&!factionsHostile(s,f,g.targetFaction)){
  notes.push('进攻可能引发战争，请在出征界面亲自确认。');depart=false;
 }
 if(depart&&(!cityIntelligence(s,g.targetCity,f).visible||s.armies.some(a=>a.faction===f&&a.target===g.targetCity&&!a.disbanded))){
  notes.push('目标不在视野内或已有我军前往，暂不增派进攻部队。');depart=false;
 }
 // Only send a complete, ready column. Delayed joint offensives require
 // a new review after real arrivals. Never issue half of a joint attack.
 if(depart&&(!g.columns||g.columns.length===1)&&ids.every(id=>residentOfficer(s,id)?.location===stage&&!locked.has(id))){
  const units=ids.map(id=>residentOfficer(s,id).unit);
  const role=role=>rankOfficerCandidates(s,units,{task:'role',role,city:stage})[0].unit.id;
  const result=requestStrategicOrder(s,{kind:'expedition',cityId:stage,target:g.targetCity,leader:role('leader'),advisor:role('advisor'),officerIds:ids,route:g.columns?.[0].route});
  if(result.applied)return;
  notes.push(result.error||'出征会中断已有职务，请亲自确认。');
 }
 if(g.columns?.length>1){notes.push('多路军需分别核对发兵日期，本旬暂不发令。');return;}
 for(const id of ids){
  const o=residentOfficer(s,id);
  if(!o||locked.has(id)||o.location===stage||o.faction!==f)continue;
  const route=safeStrategicTransportRoute(view,o.location,stage,f);
  if(!transfer(s,id,stage,route))notes.push(person(id)+'暂无法调至'+town(s,stage)+'。');
 }
 const c=s.cities.find(c=>c.id===stage);
 if(c?.owner===f&&!besieged(s,stage)){
  const b=cityBudget(s,c),troops=c.units.filter(u=>!u.mission&&!u.scouting&&!locked.has(u.id)&&(g.kind==='defend'||ids.includes(u.id)));
  if(troops.length)recruitLocalUnits(s,c,troops.map(u=>u.id),{goldReserve:Math.max(c.budget.goldReserve,b.costs.gold),grainReserve:Math.max(1,c.budget.grainReserve,b.costs.grain)});
 }
}
function scouting(s,t,g,notes,protectedIds){
 if(t.scout==='none')return;
 const f=playerFaction(s),specific=t.scout==='auto'?null:t.scout;
 const {targets}=planVictoryStrategy(victoryContext(s,f));
 planStrategicScouting(s,f,{advice:{specific,protectedIds},prospectiveTarget:specific||(g.kind==='capture'?g.targetCity:null),
  frontierValue:(from,id,days)=>(targets[id]?.score||0)-1.5*days+frontierPreference(t.approach,targets[id],days)});
 if(specific&&!s.campaign.scouting.tasks.some(x=>x.faction===f&&x.targetCity===specific))notes.push(town(s,specific)+'已有视野或暂不具备派遣条件，未重复派出。');
}
function diplomacy(s,t,g,locked,notes){
 if(t.envoy==='none')return;
 const f=playerFaction(s),d=s.campaign.diplomacy,goal=g.kind==='peace'&&t.envoy==='auto'?'peace':t.envoy;
 const target=t.partner!=='auto'?t.partner:g.kind==='peace'?g.targetFaction:null;
 const error=setDiplomaticGoal(s,goal,target);
 if(error){notes.push('外交仍按原安排。'+error);return;}
 const occupied=new Set(d.assignments.filter(a=>a.faction===f&&!a.dismissed).map(a=>a.direction));
 const pick=recommendedEnvoy(s,f,(id,direction)=>!locked.has(id)&&!diplomaticAssignment(s,id)&&!occupied.has(direction),
  r=>(goal==='auto'||goal===r.goal)&&(!target||r.target===target)&&!(g.kind==='capture'&&r.target===g.targetFaction));
 if(pick){
  const result=assignDiplomat(s,pick.officerId,pick.direction);
  if(!result.applied)notes.push(result.error||'新使臣另有任职，暂不改派。');
 }else if(goal!=='auto'&&!occupied.size)notes.push('暂无适任使臣或可行条款，仅保存外交目标。');
}
function staff(s,t,locked){
 const f=playerFaction(s);
 if(t.people==='auto'||!['local','none'].includes(t.people)){
  planStrategicPersonnel(s,f,{protectedIds:locked,destination:t.people==='auto'?null:t.people,transfer:({u,path},c)=>transfer(s,u.id,c.id,path)});
 }
 if(t.people!=='none')for(const c of own(s)){
  if(c.governor||besieged(s,c.id))continue;
  const pool=cityPersonnel(s,c.id).filter(o=>!o.army&&!locked.has(o.unit.id)&&!o.unit.scouting&&!diplomaticAssignment(s,o.unit.id)).map(o=>o.unit);
  const chosen=rankOfficerCandidates(s,pool,{task:'governor',city:c.id}).find(o=>o.recommendation.available);
  if(chosen)appointGovernor(s,c.id,chosen.unit.id);
 }
 if(t.domestic==='none')return;
 if(t.domestic!=='current'){
  const priority=domesticPriority(s,f);
  setDomesticPriority(s,[t.domestic,...priority.filter(k=>k!==t.domestic)]);
 }
 fillFactionAppointments(s);
}
function arrange(s,t,g,notes){
 const locked=reserved(s);
 prepareFront(s,g,locked,notes);
 scouting(s,t,g,notes,locked);
 diplomacy(s,t,g,locked,notes);
 staff(s,t,locked);
 syncResources(s);
 s.campaign.council={day:s.campaign.day,terms:{...t,goal:goalKey(g)}};
}

function arrangementRows(before,s,g=null){
 const f=playerFaction(s),sections={military:[],domestic:[],people:[],envoy:[],scout:[]};
 const add=(k,label,where,what,change)=>sections[k].push({label,where,what,change:!!change});
 const cities=new Set(own(s).map(c=>c.id));
 if(g?.staging){
  const launched=s.armies.some(a=>a.faction===f&&!before.armies.some(b=>b.id===a.id)&&a.target===g.targetCity);
  const defense=g.kind==='defend';
  add('military',defense?'守备':'集结地',town(s,g.staging),defense?'就地守备':launched?'已编入出征军令':'备战，尚未发兵',false);
  for(const id of g.ids){
   const o=s.campaign.idle.find(x=>x.unit.id===id&&x.destination===g.staging);
   if(o)add('military',person(id),path(s,o.location,g.staging),'调往前线 · '+o.remainingDays+' 天',true);
  }
  for(const r of g.requirements)add('military','备战所需',town(s,r.cityId),'金 '+r.gold+' · 粮 '+r.grain+' · 预备兵 '+r.manpower,false);
 }
 for(const a of s.armies.filter(a=>a.faction===f&&!a.disbanded)){
  const fresh=!before.armies.some(b=>b.id===a.id);
  const where=a.target?path(s,a.location,a.target):town(s,a.location);
  add('military',a.name,where,(a.task||'驻守')+' · '+a.units.reduce((n,u)=>n+u.troops,0)+' 人 · 携粮 '+a.supply,fresh);
  for(const u of a.units)add('military',u.name,where,[a.leader===u.id?'军团长':'',a.advisor===u.id?'军师':'',u.troops+' 人'].filter(Boolean).join(' · '),fresh);
 }
 for(const c of own(s)){
  const old=before.cities.find(x=>x.id===c.id);
  if(c.governor)add('people',person(c.governor),c.name,'太守',c.governor!==old?.governor);
  if(c.manpower<old.manpower)add('military','整补',c.name,'增兵 '+(old.manpower-c.manpower)+' 人',true);
 }
 for(const a of government(s).assignments.filter(a=>cities.has(a.cityId))){
  const prev=assignmentFor(before,a.officerId);
  add('domestic',person(a.officerId),town(s,a.cityId),DIRECTIONS[a.direction]+(a.automatic?'':' · 亲任'),prev?.direction!==a.direction);
 }
 for(const o of s.campaign.idle.filter(o=>o.faction===f&&o.destination&&!o.retreating)){
  const fresh=!before.campaign.idle.some(v=>v.unit.id===o.unit.id&&v.destination===o.destination);
  add('people',o.unit.name,path(s,o.location,o.destination),o.unit.troops?'随部调动 · '+o.unit.troops+' 人':'调任',fresh);
 }
 const d=s.campaign.diplomacy,p=d.policies[f];
 const prev=before.campaign.diplomacy.policies[f];
 add('envoy','方针',FACTIONS[p.target]?.name||'不指定势力',DIPLOMACY_GOALS[p.goal],p.goal!==prev.goal||p.target!==prev.target);
 for(const a of d.assignments.filter(a=>a.faction===f&&!a.dismissed)){
  add('envoy',person(a.officerId),town(s,a.homeCity),({negotiation:'交涉',commerce:'通商',friendship:'交好'})[a.direction]+' · '+(a.waiting||'接洽中'),!diplomaticAssignment(before,a.officerId));
 }
 for(const t of s.campaign.scouting.tasks.filter(t=>t.faction===f)){
  const days=scoutJourney(s,t.location,t.route,t.progress)?.days;
  add('scout',person(t.officerId),path(s,t.homeCity,t.targetCity),days+' 天 · '+t.paidGold+' 金',!before.campaign.scouting.tasks.some(x=>x.id===t.id));
 }
 for(const list of Object.values(sections))list.sort((a,b)=>Number(b.change)-Number(a.change));
 return sections;
}
function evaluate(s,h,t){
 const goal=t.goal==='auto'?h.fronts[0]:h.fronts.find(g=>goalKey(g)===t.goal);
 if(!goal||Object.keys(h.choices).some(k=>!draftKey(t[k],h.choices[k])))throw Error('方针已失效，请重新筹划');
 const notes=[],proposal=proposeFactionPlanning(s,draft=>arrange(draft,t,goal,notes));
 const next=proposal.draft;
 return {terms:t,proposal,notes,goal,summary:objectiveName(s,goal),reason:goal.kind==='capture'?
  (goal.ready?'兵力已备，请核对出征与留守安排。':'先在'+town(s,goal.staging)+'集结，待兵力与补给齐备后再议出征。'):goal.reason,
  rows:arrangementRows(s,next,goal),gold:s.gold-next.gold,grain:s.grain-next.grain,
  idle:own(next).reduce((n,c)=>n+cityStaffStatus(next,c).idle.length,0)};
}
function review(s,h,terms){
 const fronts=rulerFronts(s,playerFaction(s),terms.approach,reserved(s));
 const view=intelligenceWorld(s),choices=policyChoices(view,fronts);
 // If a saved front has disappeared, do not silently pick a different war.
 const unavailable=terms.goal!=='auto'&&!draftKey(terms.goal,choices.goal);
 if(unavailable){
  const hold=fronts.find(g=>g.kind==='develop'||g.kind==='recover');
  terms.goal=goalKey(hold);
 }
 for(const k of ['people','partner','scout'])if(!draftKey(terms[k],choices[k]))terms[k]='auto';
 const ctx={fronts,choices},plan=evaluate(s,ctx,terms);
 if(unavailable)plan.notes.unshift('原战略目标已不具备条件，本案暂缓进攻。');
 return {...h,...ctx,...plan};
}
export function openCouncil(s,{manual=false}={}){
 if(!manual&&!canDraftCouncil(s))throw Error('仅可在旬初议事');
 const seat=councilSeat(s),h={seat,issues:[],section:'military'};
 if(manual){
  const terms=s.campaign.council?.terms,[kind,target]=terms?.goal.split('/')||[];
  const summary=terms&&kind!=='auto'?FACTION_STRATEGIES[terms.approach].name+' · '+objectiveName(s,{kind,targetCity:target,targetFaction:target}):'当前安排';
  return {...h,manual:true,rows:arrangementRows(s,s),summary,reason:'按地图上的实际命令列示，含手动调整。',notes:[],gold:0,grain:0};
 }
 return review(s,h,councilTerms(s));
}
export function refreshCouncilDraft(s,h){
 if(h.manual||!canDraftCouncil(s))return openCouncil(s,{manual:true});
 const next=review(s,{seat:councilSeat(s),issues:[]},{...h.terms});
 for(const key of ['people','partner','scout']){
  if(next.terms[key]!==h.terms[key])next.notes.push('原'+({people:'用人',partner:'外交',scout:'侦察'})[key]+'选择已失效，请重新核对。');
 }
 return next;
}
export function changePolicy(s,h,key,value){
 if(h.manual||!Object.hasOwn(h.choices,key)||!draftKey(value,h.choices[key]))throw Error('方针无效');
 const t={...h.terms,[key]:value};
 if(key==='approach')return review(s,h,t);
 return {...h,...evaluate(s,h,t)};
}
export function conveneCouncil(s,h){
 if(h.manual||h.original)return h;
 // Put the specific target to the council. A vote on military style
 // must not switch the target behind the ruler's back.
 if(h.terms.goal==='auto')h={...h,terms:{...h.terms,goal:goalKey(h.goal)}};
 const issues=councilObjections(s,h.seat,h.choices,h.terms,h.goal);
 return {...h,original:h,issues,section:'military'};
}
export function answerCouncil(s,h,index,approve){
 if(index==='remaining')return {...h,issues:h.issues.map(i=>i.status?i:{...i,status:'rejected'})};
 if(index==='all')return {...h.original,original:h.original,section:h.section,issues:h.issues.map(i=>({...i,status:'rejected'}))};
 const issue=h.issues[index];if(!issue||issue.status)throw Error('此议已裁决');
 const next=approve?changePolicy(s,h,issue.key,issue.value):h;
 if(approve&&issue.key==='approach'&&next.terms.goal!==h.terms.goal)return {...h,issues:h.issues.map(i=>i===issue?{...i,status:'expired'}:i)};
 const section=approve?({approach:'military',goal:'military',partner:'envoy'}[issue.key]||issue.key):next.section;
 return {...next,section,issues:h.issues.map(i=>i===issue?{...i,status:approve?'accepted':'rejected'}:
  !i.status&&!draftKey(i.value,next.choices[i.key])?{...i,status:'expired'}:i)};
}
export function adoptCouncil(s,h){
 if(!canDraftCouncil(s)||h.manual||!h.proposal)throw Error('当前没有可采纳的拟案');
 if(h.issues.some(i=>!i.status))throw Error('还有异议待裁决');
 return commitFactionPlanning(s,h.proposal);
}
