import {runCoordinatedAction} from './ai-policy/action-runtime.mjs';
import {diplomaticAssignment,diplomaticPair,diplomaticProtection} from './diplomacy-relations.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {servingPeople} from './serving-people.mjs';
import {appendActivityNode} from './activity-nodes.mjs';
import {recordOfficerActivities} from './officer-activity.mjs';
import {DIRECTIONS as DOMESTIC_DIRECTIONS} from './domestic-designs.mjs';
import {routeDays,beginReturn} from './diplomatic-travel.mjs';
import {mapNode as town} from './road-network.mjs';

// Shared interruptions and war declarations can run while a strategic order is executing.
export function emit(s,p,phase,text,{faction=p.factions[0],cityId=p.sites?.[faction]||null,officerId=p.officerId,siteId=undefined,result={}}={}){
 if(siteId===undefined){const actor=officerId&&servingPeople(s).get(officerId);siteId=actor?.unit.mission?.location||actor?.location||cityId;}
 if(officerId&&officerId===p.officerId&&faction===p.factions[0]&&['pending','signed','gift-settled','rejected'].includes(phase))result={...result,ownEnvoy:true};
 return appendActivityNode(s,{sourceId:`diplomacy:${p.id}:${phase}:${faction}:${p.version}:${result.clauseId||''}`,category:'diplomacy',phase,faction,cityId,siteId,officerId,officerIds:result.officerIds||[],text,result:{proposalId:p.id,version:p.version,...result}});
}

export function closePendingReports(s,p){for(const n of s.campaign.activity.nodes)if(n.category==='diplomacy'&&n.phase==='pending'&&n.result.proposalId===p.id&&n.faction===playerFaction(s))n.read=true;}

export function cancelUnsignedProposal(s,projectId){
 const proposal=s.campaign.diplomacy.proposals.find(p=>p.id===projectId);
 if(!proposal||!['outbound','negotiating','pending','approved'].includes(proposal.status))return;
 proposal.status='cancelled';
 closePendingReports(s,proposal);
 emit(s,proposal,'cancelled','使臣召回，未签方案取消。');
}
function shared_dismissDiplomat(s,officerId,{faction=playerFaction(s),scheduled=false}={}){
 const a=diplomaticAssignment(s,officerId);
 if(s.finished||!a||a.faction!==faction||!scheduled&&(s.campaign.allAI||s.campaign.phase!=='planning'))return '当前不能解除外交委任';
 const u=servingPeople(s).get(officerId)?.unit,m=u?.mission;
 cancelUnsignedProposal(s,a.projectId);
 if(m?.type==='diplomacy'&&m.purpose==='envoy'&&m.projectId===a.projectId){
  m.cancelled=true;beginReturn(s,u);a.dismissed=true;
 }else s.campaign.diplomacy.assignments=s.campaign.diplomacy.assignments.filter(x=>x!==a);
 recordOfficerActivities(s);
 return null;
}
export function clearDiplomaticAppointments(s,ids){if(s.campaign?.diplomacy)s.campaign.diplomacy.assignments=s.campaign.diplomacy.assignments.filter(a=>!ids.includes(a.officerId)||servingPeople(s).get(a.officerId)?.unit.mission?.type==='diplomacy');}
export function cancelDiplomaticOrder(s,id,{faction=playerFaction(s),scheduled=false}={}){const d=s.campaign.diplomacy,q=d.orders.find(q=>q.id===id&&q.faction===faction);if(s.finished||!scheduled&&(s.campaign.allAI||s.campaign.phase!=='planning')||!q)return '当前不能取消此安排';d.orders=d.orders.filter(x=>x!==q);emit(s,{id:`order-${q.id}`,version:1,factions:[q.faction],sites:{},officerId:q.officerIds[0]},'order-cancel','取消外交后的待执行安排。');return null;}
export function requestDiplomaticInterruption(s,faction,command,choice){
 const d=s.campaign.diplomacy;if(!d)return null;
 const ids=command.officerIds||s.armies.find(a=>a.id===command.armyId)?.units.map(u=>u.id)||[],people=servingPeople(s),busy=ids.filter(id=>people.get(id)?.unit.mission?.type==='diplomacy'||diplomaticAssignment(s,id)?.projectId);
 if(!busy.length)return null;
 if(s.finished||!['assign','march','expedition','transfer','dismiss'].includes(command.kind)||ids.some(id=>!people.get(id)||people.get(id).faction!==faction)||command.cityId&&town(s,command.cityId)?.owner!==faction)return {error:'只能安排本势力在职武将'};
 if(command.kind==='assign'&&!DOMESTIC_DIRECTIONS[command.direction])return {error:'内政方向无效'};
 if(command.kind==='transfer'&&(ids.length!==1||town(s,command.target)?.owner!==faction))return {error:'调任目标无效'};
 const work=busy.map(id=>{const u=people.get(id)?.unit,m=u?.mission,a=diplomaticAssignment(s,id);return {officerId:id,name:u?.name||OFFICER_BY_ID[id].name,title:'外交'+(m?.phase==='return'?'返程':'事务'),remaining:m?.route?.length?routeDays(s,m.location,m.route):1,paused:false,cost:0,actionId:a?.projectId||m?.projectId};});
 if(choice===null)return {confirmation:{command:{...structuredClone(command),faction},work,replacing:d.orders.filter(q=>q.officerIds.some(id=>ids.includes(id))).map(q=>({...q.command,id:q.id}))}};
 if(!['now','after'].includes(choice))return {error:'执行时机无效'};
 d.orders=d.orders.filter(q=>!q.officerIds.some(id=>ids.includes(id)));const q={id:d.nextId++,faction,command:structuredClone(command),officerIds:[...ids],choice,requestedDay:s.campaign.day};d.orders.push(q);
 if(choice==='now')for(const id of busy){
  const u=people.get(id)?.unit,m=u?.mission;
  cancelUnsignedProposal(s,m?.projectId||diplomaticAssignment(s,id)?.projectId);
  if(m){m.cancelled=true;beginReturn(s,u);}
 }
 recordOfficerActivities(s);return {queued:true};
}

function shared_declareDiplomaticWar(s,from,to,{approved=false}={}){if(from===to||to==='neutral')return null;if(diplomaticProtection(s,from,to))return '存在保护条约，须先批准解约';if(!approved)return '宣战须由君主批准';const key=diplomaticPair(from,to);if(s.campaign.diplomacy.wars[key]?.active)return null;s.campaign.diplomacy.wars[key]={active:true,day:s.campaign.day};emit(s,{id:`war-${key}-${s.campaign.day}`,version:1,factions:[from,to],sites:{}},'war',`${FACTIONS[from].name}向${FACTIONS[to].name}宣战。`,{faction:from,officerId:null});return null;}

export function dismissDiplomat(...args){return runCoordinatedAction('dismissDiplomat',args,()=>shared_dismissDiplomat(...args));}

export function declareDiplomaticWar(...args){return runCoordinatedAction('declareDiplomaticWar',args,()=>shared_declareDiplomaticWar(...args));}
