import {mapNode} from './road-network.mjs';
import {appendActivityNode} from './activity-nodes.mjs';
import {playerFaction} from './player-faction.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {log} from './game-log.mjs';
import {strategicTraits} from './strategic-traits.mjs';
import {TALENT_RULES,expectedGrade,willingToTalk,recommendationFit,clamp,talentTurn,talentKey,talentQuality,servingPeople,nearby,localContact,talentContext,willingness,projectNeed,talentEligibility,persuasionEligibility,persuasionTargets,TALENT_REASONS} from './talent-core.mjs';

export const data=s=>s.campaign.talent;
export const day=s=>s.campaign.day;

export function talentRandom(s){const t=data(s);t.seed=(Math.imul(t.seed,1664525)+1013904223)>>>0;return t.seed/4294967296;}

export function report(s,code,id,text,faction=playerFaction(s),extra={}){
 const t=data(s);t.reports.unshift({day:day(s),code,personId:id,faction,text,...extra});t.reports=t.reports.slice(0,160);
 const person=servingPeople(s).get(id),project=t.projects[talentKey(id,faction)],cityId=(code==='revolt-warning'?person?.location:project?.cityId)||person?.location||s.campaign.domestic.people.find(p=>p.id===id)?.cityId||null;
 appendActivityNode(s,{sourceId:'talent:'+s.campaign.activity?.nextSequence,category:'talent',phase:code,faction,officerId:id,officerIds:project?.executorId?[project.executorId]:[],cityId,siteId:person?.location||s.campaign.domestic.people.find(p=>p.id===id)?.cityId||cityId,text,result:extra});
 if(faction===playerFaction(s)&&['discovered','signed','career-request','revolt-warning','departed','loyalty-low','resigned','changed-side','offer-paused','project-closed'].includes(code)){
  const d=s.campaign.domestic,person=servingPeople(s).get(id),project=t.projects[talentKey(id,faction)];
  d.events.unshift({id:d.nextId++,actionId:null,assignmentId:null,cityId:project?.cityId||person?.location||d.people.find(p=>p.id===id)?.cityId||null,officerId:id,faction,day:day(s),phase:'event',text,result:{talentCode:code},important:true,read:false});d.events=d.events.slice(0,240);
 }
 if(faction===playerFaction(s))log(s,`第${day(s)}天：${text}`,'event');
}

export function record(s,id){return data(s).records[id]??={phase:'WAIT',phaseUntilDay:0,hardWaitUntilDay:0,defeatHistory:[],rejoinBlocks:{},idleTurns:0,idleDays:0,idlePenaltyStep:2,workedDays:0,loyaltyWarning:false,lastLoyaltyRiskDay:0,graceUntilDay:day(s)+90,lastDutyDay:0,voluntaryFaction:null,meritFaction:null};}
// Hidden people are ranked only when an actual search ends. For an ordinary
// search keep the existing draw, favor acquaintances and personal affinity.

export function seekTalent(s,pool,u,faction,draw=0){
 const choices=pool.filter(p=>p.status==='FREE'&&!p.travel&&!data(s).knowledge[faction]?.[p.id]?.locationConfirmed);
 if(!choices.length)return null;
 const score=p=>recommendationFit(s,p.id,u.id)+(record(s,p.id).phase==='SEEK'?6:0);
 const scored=choices.map(p=>({p,value:score(p)})),top=Math.max(...scored.map(x=>x.value));
 const best=scored.filter(x=>x.value===top);
 const {p}=best[Math.floor(draw*best.length)];
 return discoverTalent(s,p.id,faction,u.id)?p:null;
}
// One actual search, even for a gifted finder. The second person must be
// independently eligible at the same location and costs no additional draw.

export function seekIntroductions(s,pool,u,faction,draw=0,full=true){
 const people=[],limit=full?strategicTraits(u,'seekPeers')[0]?.strategic.count??1:1;
 for(let i=0;i<limit;i++){
  const p=seekTalent(s,pool,u,faction,draw);
  if(!p)break;
  people.push(p);
 }
 return people;
}

export function discoverTalent(s,id,faction,sourceId=null){
 const p=s.campaign.domestic.people.find(p=>p.id===id&&p.status==='FREE'&&!p.travel);if(!p)return false;
 const t=data(s),k=(t.knowledge[faction]??={})[id],r=record(s,id);
 const sponsorId=k?.locationConfirmed?k.sponsorId:sourceId&&servingPeople(s).get(sourceId)?.faction===faction?sourceId:null;
 const known=t.knowledge[faction][id]={discovered:true,lastKnownCityId:p.cityId,lastSeenDay:day(s),locationConfirmed:true,...(sponsorId?{sponsorId}:{})};
 const w=willingness(s,id,faction),{W,sponsor}=w;
 const attitude=known.lastReportedAttitude=W>=60?willingToTalk(r,w)?'ready':'waiting':'unwilling';
 const by=sponsor?`${OFFICER_BY_ID[sponsor.id].name}举荐，入仕意愿增加${sponsor.bonus}。`:'';
 const local=mapNode(s,p.cityId).owner===faction;
 const note=w.interest&&attitude==='ready'?(local?`有意来投，可委任本城人才官接洽，每次${TALENT_RULES.localApplicantCost}金。`:'有意来投，接洽顺利时进展更快。'):'';
 if(!k?.locationConfirmed)report(s,'discovered',id,`发现${OFFICER_BY_ID[id].name}在${mapNode(s,p.cityId).name}。${by}${note}${TALENT_REASONS[attitude]}。`,faction);
 return true;
}

export function unknownTalent(s,cityId,faction){return s.campaign.domestic.people.filter(p=>p.status==='FREE'&&!p.travel&&!data(s).knowledge[faction]?.[p.id]?.locationConfirmed&&localContact(s,cityId,p.cityId));}

export function talentCandidates(s,c,mode){
 const context=talentContext(s,mode==='persuade'?c.owner:null),t=data(s),ids=mode==='hire'?s.campaign.domestic.people.filter(p=>p.status==='FREE'&&!p.travel&&nearby(s,c.id,p.cityId)&&t.knowledge[c.owner]?.[p.id]?.locationConfirmed).map(p=>p.id):persuasionTargets(s,c.owner).filter(o=>nearby(s,c.id,o.location)).map(o=>o.unit.id),f=context.factions[c.owner]||{N:0,D:1};
 const eligible=(id,city,kind)=>kind==='persuade'?persuasionEligibility(s,id,c.owner,city,context):talentEligibility(s,id,c.owner,city,kind,context);
 const candidates=[];
 for(const id of ids){
  const check=eligible(id,c.id,mode);if(!check.ok)continue;
  const saved=t.projects[talentKey(id,c.owner)],p=saved?.state==='CLOSED'?null:saved,need=projectNeed(id,mode);if(p?.progress>=need||p?.lastAttemptTurn===talentTurn(s))continue;
  if(s.campaign.domestic.assignments.some(a=>{const reserved=a.action||a.proposal?.pick;return s.cities.find(c=>c.id===a.cityId)?.owner===c.owner&&reserved?.targetId===id&&['hire','persuade','disaffect'].includes(reserved.key);}))continue;
  const local=mode==='hire'&&t.knowledge[c.owner][id].lastKnownCityId===c.id;
  // A visible defection opportunity is fleeting. A concrete introduction
  // should beat routine subversion, even for a modest candidate like Su Fei.
  const priority=mode==='hire'?70:check.introducerId||check.R>=70?75:61;
  const score=priority+(check.fit?18:0)+(check.veteran?12:0)+Math.floor(15*(p?.progress||0)/need)+clamp((check.Q-70)/2,0,15)+(mode==='hire'&&check.W>=80?5:0)+(check.interest?(local?22:10):0);
  candidates.push({id,score,check,grade:expectedGrade(s,id,c.owner,mode),progress:p?.progress||0,created:p?.createdOrder??Number.MAX_SAFE_INTEGER});
 }
 // Existing projects get first use of the faction's paid parallel slots.
 const all=Object.values(t.projects).filter(p=>p.factionId===c.owner&&p.state!=='CLOSED'&&p.progress>0&&p.progress<projectNeed(p.personId,p.mode)&&eligible(p.personId,p.cityId,p.mode).ok).sort((a,b)=>talentQuality(OFFICER_BY_ID[b.personId])-talentQuality(OFFICER_BY_ID[a.personId])||a.createdOrder-b.createdOrder);
 const limit=Math.max(1,f.D-f.N),active=s.campaign.domestic.assignments.filter(a=>s.cities.find(c=>c.id===a.cityId)?.owner===c.owner&&['hire','persuade'].includes(a.action?.key)).map(a=>a.action.targetId);
 const reserved=new Set([...active,...all.map(p=>p.personId)].slice(0,limit));
 // With a full roster a second paid negotiation may cover a different
 // understaffed city. Existing work still has priority, even after a transfer.
 const busyCities=new Set(all.map(p=>p.cityId));
 for(const a of s.campaign.domestic.assignments)if(active.includes(a.action?.targetId))busyCities.add(a.cityId);
 const total=new Set([...active,...all.map(p=>p.personId)]);
 return candidates.filter(x=>reserved.has(x.id)||reserved.size<limit||total.has(x.id)||
   (x.check.fit&&limit===1&&total.size===1&&!busyCities.has(c.id))).sort((a,b)=>Number(b.progress>0)-Number(a.progress>0)||b.score-a.score||a.created-b.created||a.id.localeCompare(b.id));
}
