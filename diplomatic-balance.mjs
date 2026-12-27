import {BALANCE_TERMS as B} from './data/design/diplomacy-rules.mjs';
import {isMainCity} from './city-classification.mjs';
import {cityRoads} from './road-network.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {cachedRead} from './read-query-scope.mjs';
import {factionsHostile,diplomaticProtection} from './diplomacy-relations.mjs';
import {FACTIONS} from './national-scenarios.mjs';

// Each ruler uses the political map they actually know. Never count hidden troops,
// treasuries or enemy orders to determine the balance of power.
export function balanceOfPower(s,faction){
 return cachedRead(s,'diplomatic-balance',faction,()=>{
  const view=intelligenceWorld(s,faction),counts=new Map(),owners=new Map();
  let total=0;
  for(const c of view.cities){
   owners.set(c.id,c.owner);
   if(!isMainCity(c)||c.owner==='neutral')continue;
   counts.set(c.owner,(counts.get(c.owner)||0)+1);total++;
  }
  const order=[...counts].sort(([a,n],[b,m])=>m-n||a.localeCompare(b));
  const [first,n]=order[0]||[],rival=order[1]?.[1]??0;
  const duel=order.length===2&&rival>=2;
  const leader=order.length>=3&&n>=total*B.leaderShare&&n-rival>=B.minimumLead?first:null;
  const neighbors=new Set();
  if(leader)for(const [a,b] of cityRoads(view)){
   if(owners.get(a)===leader)neighbors.add(owners.get(b));
   if(owners.get(b)===leader)neighbors.add(owners.get(a));
  }
  return {leader,counts,neighbors,duel,total};
 });
}
export function levyPartner(s,faction,other,exclude=null){
 const {leader,neighbors,counts}=balanceOfPower(s,faction);
 if(!leader||leader===faction||leader===other||!neighbors.has(faction)||!neighbors.has(other))return null;
 const a=counts.get(faction),b=counts.get(other);
 if(!a||!b||a===b||!factionsHostile(s,faction,leader)||!factionsHostile(s,other,leader)||diplomaticProtection(s,faction,other))return null;
 const payer=a>b?faction:other,recipient=a>b?other:faction;
 const d=s.campaign.diplomacy;
 // Both parties remember their last failed approach. Another ruler's negotiations stay private.
 if(exclude===null&&d.proposals.some(p=>p.goal==='balance'&&p.factions.includes(faction)&&p.factions.includes(other)&&
    ['rejected','cancelled','expired'].includes(p.status)&&p.createdDay>s.campaign.day-B.retryDays))return null;
 // A party cannot commit the same treasury to several overlapping pacts.
 if([...d.proposals,...d.contracts].some(p=>p.id!==exclude&&p.goal==='balance'&&p.factions.includes(faction)&&
  (p.status==='signed'||Number.isInteger(p.signedDay)&&p.signedDay>s.campaign.day-B.interval||
   exclude===null&&['outbound','negotiating','pending','approved'].includes(p.status))))return null;
 return {leader,payer,recipient};
}
export function recentTruce(s,a,b){
 return s.campaign.diplomacy.contracts.some(p=>p.factions.includes(a)&&p.factions.includes(b)&&
  p.signedDay>s.campaign.day-B.armisticeInterval&&p.clauses.some(c=>['peace','nonaggression','alliance'].includes(c.kind)));
}
export function balanceOutlook(s,faction,target,goal){
 if(!['auto','balance','peace'].includes(goal))return '';
 const {duel,counts,leader,total}=balanceOfPower(s,faction);
 if(goal==='auto'){
  if(duel)return '两强对峙，可选“减少战线”争取短期休整。';
  if(!leader)return '';
  if(faction===leader)return '本方已占'+counts.get(leader)+'座主城，其他势力可能合纵。';
  return [...counts.keys()].some(f=>f!==faction&&levyPartner(s,faction,f))?
   FACTIONS[leader].name+'已占'+counts.get(leader)+'座主城，可选“合纵助饷”联络同受威胁的邻国。':'';
 }
 if(goal==='peace'){
  if(!duel)return '';
  const other=[...counts.keys()].find(f=>f!==faction);
  return recentTruce(s,faction,other)?'两强刚议过休兵，签约后'+B.armisticeInterval+'天内不再议和。':
   '两强对峙。通常由我方出'+B.indemnity+'金换'+B.armisticeDays+'天休整，不可续约。危急时另议割地。';
 }
 if(!leader)return '尚无独占四成主城且领先第二名至少两城的共同强敌。';
 const intro='据我方所知，'+FACTIONS[leader].name+'占'+counts.get(leader)+'座主城（已知共'+total+'座）。';
 if(faction===leader)return intro+'我方居首，其他势力可能合纵。';
 const choices=[...counts.keys()].filter(f=>f!==faction&&(!target||target===f)).map(f=>[f,levyPartner(s,faction,f)]).filter(([,p])=>p);
 if(!choices.length)return intro+'暂无合适伙伴。须同与强敌接壤、交战，双方城数不同，且无保护约或近期合纵。上次未成，须距提议满'+B.retryDays+'天再谈。';
 return intro+choices.slice(0,3).map(([f,p])=>FACTIONS[f].name+'（'+(p.payer===faction?'我方出':'我方收')+B.subsidy+'金）').join('、')+'。互不侵犯并限援'+B.pledgeDays+'天，签约后'+B.interval+'天内不得再领或再付。';
}
