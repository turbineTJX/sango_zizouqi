import {SUBMISSION_TERMS as R} from './data/design/diplomacy-rules.mjs';
import {isMainCity} from './city-classification.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {activityByFaction} from './activity-query-index.mjs';
import {cityRoads} from './road-network.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {factionLord} from './faction-lord.mjs';
import {successionCandidates} from './succession.mjs';
import {strategyTraits} from './officer-strategy.mjs';
import {officerAffinity,talentTurn} from './talent-core.mjs';
import {servingPeople} from './serving-people.mjs';
import {diplomaticProtection,factionsHostile,factionsAllied} from './diplomacy-relations.mjs';
import {diplomaticRelation} from './diplomatic-access.mjs';

// Count only partially mobilisable reserves. Known foreign stocks come from
// the observed view. Signature checks the two actual balance sheets.
const strength=x=>x.power+R.reserveWeight*x.cities.reduce((n,c)=>n+(c.manpower||0),0);
const seats=cities=>cities.filter(isMainCity).length;
const active=p=>['outbound','negotiating','pending','approved'].includes(p.status);
const fresh=(s,f)=>{
 const a=s.campaign.court.accessions[f];
 return a&&a.id===factionLord(s,f)&&s.campaign.day-a.day<R.successionDays;
};
// The public rulers' profiles set hard limits. A persuasive envoy, a
// succession bonus or the player's consent cannot buy past these limits.
export function submissionRequirements(patron,lord){
 const standard={lead:R.minimumLead,active:R.minimumActive,force:R.minimumForce,desperate:false};
 if(!lord||!patron)return {...standard,error:'双方须各有在位君主'};
 const t=strategyTraits(lord);
 if(t.initiative>=R.refuseInitiative)return {...standard,error:'守方君主进取心强，不肯交出基业'};
 if(Math.abs(t.han-strategyTraits(patron).han)>=R.opposedHanGap)return {...standard,error:'两位君主尊汉立场相悖，不议归附'};
 const firm=t.initiative>=R.firmInitiative||t.attachment>=R.firmAttachment||lord.personality>=3;
 return firm?{lead:R.lastSeatLead,active:R.lastSeatActive,force:R.lastSeatForce,desperate:true}:standard;
}
function requirements(s,f,g){
 return submissionRequirements(OFFICER_BY_ID[factionLord(s,f)],OFFICER_BY_ID[factionLord(s,g)]);
}
export function submissionThresholds(r){
 return '主城至少'+r.lead+'倍、现役至少'+r.active+'倍、总兵力至少'+r.force+'倍（预备兵按'+Math.round(R.reserveWeight*100)+'%计）';
}
function scaleError(s,large,small,r){
 if(r.error)return r.error;
 if(r.desperate&&small!==1)return '守方君主性情坚定，尚有多座主城可守';
 if(!small||small>R.maxSeats||small>Math.max(1,Math.floor(seats(s.cities)*R.maximumShare)))return '对方主城过多，难以整军安置';
 if(large<small*r.lead)return '劝降方主城数须达到对方的'+r.lead+'倍';
 return null;
}
function forceError(large,small,r){
 if(large.power<r.active*Math.max(1,small.power))return '劝降方现役须达到对方的'+r.active+'倍';
 if(strength(large)<r.force*Math.max(1,strength(small)))return '计入四成预备兵后，劝降方总兵力须达到对方的'+r.force+'倍';
 return null;
}
export function submissionCost(cities){
 const n=seats(cities);
 return R.baseGold+n*R.seatGold+(cities.length-n)*R.outpostGold;
}
function cooldown(s,f,g,except){
 const d=s.campaign.diplomacy,day=s.campaign.day;
 if(d.contracts.some(p=>p.goal==='submission'&&p.factions[0]===f&&p.status==='completed'&&day-p.signedDay<R.integrationDays))return '前次受降尚在安置期';
 if(d.proposals.some(p=>p.id!==except&&p.goal==='submission'&&p.factions[0]===f&&
   (active(p)||p.factions[1]===g&&day-p.createdDay<R.retryDays)))return '已有劝降使团，或上次出使未满'+R.retryDays+'天';
 return null;
}
function onBorder(view,a,b){
 const owners=new Map(view.cities.map(c=>[c.id,c.owner]));
 return cityRoads(view).some(([x,y])=>owners.get(x)===a&&owners.get(y)===b||owners.get(x)===b&&owners.get(y)===a);
}
// Only the sender's own columns count. A distant campaign against a third
// power cannot establish a threat by marching out of the same province.
function advancing(view,f,g){
 const ids=new Set(view.cities.filter(c=>c.owner===g).map(c=>c.id)),near=new Set(ids);
 for(const [a,b] of view.roads){
  if(ids.has(a))near.add(b);
  if(ids.has(b))near.add(a);
 }
 return view.armies.some(a=>a.faction===f&&!a.disbanded&&!a.diplomaticWithdrawal&&a.units.some(u=>u.troops>0)&&
  (ids.has(a.location)||ids.has(a.travel?.to)||ids.has(a.target)&&(near.has(a.location)||near.has(a.travel?.to))));
}
function bilateralError(s,f,g){
 if(!s.campaign.scenarioId)return '势力劝降仅限全国剧本';
 if(!factionLord(s,f)||!factionLord(s,g)||f===g)return '双方须各有在位君主';
 if(diplomaticProtection(s,f,g)||diplomaticProtection(s,g,f))return '停战、互不侵犯或同盟期间不能劝降';
 if(!factionsHostile(s,f,g)&&!fresh(s,g))return '须有交战压力或对方新君初立';
 return null;
}
function recentConquest(s,f,g){
 const ledger=activityByFaction(s.campaign.activity.nodes,f);
 for(let i=ledger.length-1;i>=0;i--){
  const n=ledger[i];
  if(s.campaign.day-n.day>=R.lossDays)break;
  if(n.category==='occupation'&&n.phase==='captured'&&n.result.previous===g&&s.cities.some(c=>c.id===n.cityId&&c.owner===f))return true;
 }
 return false;
}
export function submissionOutlook(s,view,ours,theirs,except=null){
 const f=ours.faction,g=theirs.faction,amount=submissionCost(theirs.cities),r=requirements(s,f,g);
 const error=r.error||bilateralError(s,f,g)||cooldown(s,f,g,except)||scaleError(view,seats(ours.cities),seats(theirs.cities),r)||
  (!onBorder(view,f,g)&&'须与对方接壤')||
  (r.desperate&&(!recentConquest(s,f,g)||!advancing(view,f,g))&&'守方君主性情坚定，须新失城池且本军正逼近其最后一城')||
  (!fresh(s,g)&&!advancing(view,f,g)&&!recentConquest(s,f,g)&&'须有本军进逼城境或近期夺城')||
  forceError(ours,theirs,r)||
  (ours.gold<amount&&'君主城可用金不足，安置需'+amount+'金');
 return {error:error||null,amount,limits:r,reason:fresh(s,g)&&!r.desperate?'邻境新君初立，遣使招抚':'本军压境，争取举境归附'};
}
export function submissionClauses(s,f,g,cities){
 return [{kind:'gold',from:f,to:g,amount:submissionCost(cities),resettlement:true},
  {kind:'submission',from:g,to:f,territory:cities.map(c=>c.id).sort(),lord:factionLord(s,g),patron:factionLord(s,f)}];
}
// The host confirms its own list of holdings at the audience. This is the
// first point at which a stale frontier map may be corrected for this offer.
export function confirmSubmission(s,p){
 const [f,g]=p.factions,c=p.clauses[1];
 if(c.lord!==factionLord(s,g)||c.patron!==factionLord(s,f))return;
 const cities=s.cities.filter(t=>t.owner===g);
 if(!cities.some(t=>t.id===p.sites[g])||!seats(cities))return;
 const clauses=submissionClauses(s,f,g,cities).map((x,i)=>({...x,id:i+1}));
 if(JSON.stringify(p.clauses)!==JSON.stringify(clauses)){
  p.clauses=clauses;p.version++;p.approvals={};
 }
}
export function validSubmission(s,p){
 const [f,g]=p.factions,[gold,c]=p.clauses;
 if(p.goal!=='submission')return !p.clauses.some(x=>x.kind==='submission'||x.resettlement);
 if(p.direction!=='negotiation'||p.parentId||p.initial||p.clauses.length!==2||gold.kind!=='gold'||!gold.resettlement||
   gold.from!==f||gold.to!==g||c.kind!=='submission'||c.from!==g||c.to!==f||!OFFICER_BY_ID[c.lord]||!OFFICER_BY_ID[c.patron]||
   c.lord===c.patron||!Array.isArray(c.territory)||!c.territory.length||c.territory.length>s.cities.length)return false;
 const ids=new Set(c.territory),cities=s.cities.filter(t=>ids.has(t.id));
 if(cities.length!==c.territory.length||gold.amount!==submissionCost(cities)||!seats(cities))return false;
 const dynamic=['status','delivered','effectiveDay','untilDay','remaining'];
 const exact=(x,fields)=>Object.keys(x).every(k=>fields.includes(k)||p.signedDay!==undefined&&dynamic.includes(k));
 return gold.id===1&&c.id===2&&gold.resettlement===true&&exact(gold,['id','kind','from','to','amount','resettlement'])&&
  exact(c,['id','kind','from','to','territory','lord','patron']);
}
function ownCrisis(s,x,f){
 const g=x.faction,loss=s.campaign.talent.defeats[g];
 const beaten=loss?.defeatingFactionId===f&&(talentTurn(s)-loss.defeatedTurn)*10<R.lossDays;
 const near=x.threats.filter(a=>a.faction===f).reduce((n,a)=>n+a.units.reduce((t,u)=>t+u.troops,0),0);
 return {beaten,ratio:near/Math.max(1,x.power),newLord:!!fresh(s,g)};
}
function crisisError(r,{beaten,ratio,newLord}){
 if(r.desperate&&(!beaten||ratio<R.minimumThreat))return '守方君主性情坚定，须新失城池且最后一城仍有敌军压境';
 if(!newLord&&!beaten&&ratio<R.minimumThreat)return '局势已缓和，暂不议降';
 return null;
}
export function assessSubmission(s,p,x,y){
 const [f,g]=p.factions,offering=x.faction===f,expense=p.clauses[0].amount,r=requirements(s,f,g);
 const large=offering?x:y,small=offering?y:x;
 const no=scaleError(s,seats(large.cities),seats(small.cities),r)||((offering||large.militaryComplete)&&forceError(large,small,r));
 if(no)return {approve:false,score:-1,benefit:0,cost:0,reason:no+'。'};
 if(offering){
  const approve=x.gold>=expense&&!x.shortGrain&&x.pressure<=x.power*.5;
  return {approve,score:approve?1:-1,benefit:0,cost:expense,reason:approve?'粮饷足以接收，仍须对方首肯。':'暂缓受降，先保本境粮饷。'};
 }
 const {beaten,ratio,newLord}=ownCrisis(s,x,f);
 const id=factionLord(s,g),u=OFFICER_BY_ID[id],traits=strategyTraits(u);
 if(!u||p.clauses[1].lord!==id||!x.cities.length)return {approve:false,score:-1,benefit:0,cost:0,reason:'原议君主已无法代表本方。'};
 const men=[...servingPeople(s).values()].filter(o=>o.faction===g&&o.unit.id!==id);
 const confidence=men.reduce((n,o)=>n+(s.campaign.domestic.loyalty[o.unit.id]??80),0)/Math.max(1,men.length);
 const support=Object.keys(s.campaign.diplomacy.policies).some(a=>a!==g&&factionsAllied(s,g,a)&&y.faction!==a);
 const relief=intelligenceWorld(s,g).armies.some(a=>a.diplomaticTask?.recipient===g&&a.diplomaticTask.enemy===f&&!a.disbanded&&a.units.some(u=>u.troops>0));
 const scale=seats(y.cities)/Math.max(1,seats(x.cities));
 const lastStand=seats(x.cities)===1;
 // An observed field force is a lower bound. Unknown enemy garrisons
 // cannot add pressure, nor can distant strength replace a local crisis.
 const disparity=Math.max(1,strength(y)/Math.max(1,strength(x)));
 const pressure=Math.min(34,12*Math.log2(Math.max(1,scale)))+Math.min(12,6*Math.log2(disparity))+Math.min(32,ratio*30)+
  (beaten?lastStand?35:22:0)+(x.shortGrain?8:0)+(lastStand&&ratio>=R.minimumThreat?10:0);
 const rival=newLord&&successionCandidates(s,g,s.campaign.court.accessions[g].former).some(o=>o.son&&o.id!==id);
 const transition=newLord?22+Math.max(0,75-u.charm)*.35+Math.max(0,65-u.leadership)*.3+(rival?10:0):0;
 const resolve=(traits.initiative-50)*.45+(traits.attachment-50)*.16+(men.length?confidence-75:0)*.25+
  (support?7:0)+(relief?18:0)-officerAffinity(s,id,factionLord(s,f))*.3-(diplomaticRelation(s,f,g)-35)*.1;
 const envoy=OFFICER_BY_ID[p.officerId];
 const argument=envoy?(envoy.intellect-65)*.12+(envoy.charm-60)*.06:0;
 const score=Math.round(pressure+transition+argument-resolve-R.acceptScore);
 const obstacle=crisisError(r,{beaten,ratio,newLord});
 const approve=!obstacle&&score>=0;
 const factors=[newLord&&'新君立足未稳',rival&&'另有公子在朝',beaten&&'新失城池',ratio>=R.minimumThreat&&'敌军压境',disparity>=2&&'已知敌军多出一倍以上',x.shortGrain&&'缺粮',
  relief?'援军在途':support&&'尚有盟约',r.desperate&&'君主不愿轻降',confidence>=85&&'部属忠心'].filter(Boolean);
 return {approve,score,benefit:Math.round(pressure+transition+argument),cost:Math.round(resolve+R.acceptScore),
  reason:obstacle?obstacle+'。':(factors.length?factors.join('、')+'。':'')+(approve?'继续抵抗恐难保全，宜议归附。':'尚可自守，宜拒绝归附。')};
}
// Each ruler may only check their own position. Binding the whole territory
// and testing actual military superiority happen together at signature.
export function submissionError(s,p,requester,x,y){
 const [f,g]=p.factions,c=p.clauses[1];
 const r=requirements(s,f,g),error=bilateralError(s,f,g)||r.error;
 if(error)return error;
 if(c.lord!==factionLord(s,g)||c.patron!==factionLord(s,f))return '君主已更替，须另遣使臣';
 if(requester!==g){
  const wait=cooldown(s,f,g,p.id);
  if(wait)return wait;
  const scale=scaleError(s,seats(s.cities.filter(t=>t.owner===f)),seats(s.cities.filter(t=>c.territory.includes(t.id))),r);
  if(scale)return scale;
 }
 if(requester===f)return forceError(y,x,r);
 if(requester===g){
  const barrier=scaleError(s,seats(y.cities),seats(x.cities),r)||(y.militaryComplete&&forceError(y,x,r));
  if(barrier)return barrier;
 }
 const cities=s.cities.filter(t=>t.owner===g);
 if(cities.length!==c.territory.length||cities.some(t=>!c.territory.includes(t.id)))return '交接城池已经变化';
 if(r.desperate&&seats(cities)!==1)return '守方尚有多座主城可守';
 const crisis=crisisError(r,ownCrisis(s,x,f));
 if(crisis)return crisis;
 const d=s.campaign.diplomacy;
 if(s.campaign.battles.some(b=>!b.settled&&(c.territory.includes(b.cityId)||b.armies.some(a=>a.faction===g))))return '尚有交战未决，不能交接';
 if(d.contracts.some(q=>q.factions.includes(g)&&(q.escrow.some(e=>e.amount>0)||q.clauses.some(t=>t.deferred&&t.status==='waiting'))))return '尚有债务或托管财物待结清';
 if([...servingPeople(s).values()].some(o=>{const m=o.unit.mission;return m?.type==='diplomacy'&&m.purpose!=='envoy'&&
  (m.faction===g||d.contracts.some(q=>q.id===m.projectId&&q.factions.includes(g)));}))return '尚有交付或押送在途';
 if(s.campaign.domestic.people.some(t=>t.status==='CAPTIVE'&&t.fate.captor===g&&(t.diplomaticLock||s.campaign.court.losses[t.fate.originalFaction]?.id===t.id)))return '须先处置君主或交接中的俘虏';
 if(requester)return null;
 const m=servingPeople(s).get(p.officerId)?.unit.mission;
 if(m?.projectId!==p.id||m.purpose!=='envoy'||m.phase!=='work'||m.location!==p.sites[g]||m.cancelled||m.blocked)return '劝降使臣未能在场签署';
 if(!onBorder(s,f,g))return '双方已不接壤';
 return forceError(y,x,r);
}
