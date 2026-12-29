import {balanceOfPower} from '../diplomatic-balance.mjs';
import {isAIControlled} from '../player-faction.mjs';
import {dismissDiplomat} from '../diplomatic-operations.mjs';
import {commonFront,diplomaticResources,context as diplomaticContext,evaluateDiplomaticProposal,decideDiplomaticProposal} from '../diplomatic-proposals.mjs';
import {relationAfterGift} from '../diplomatic-traits.mjs';
import {diplomaticRelation,diplomaticActionUnlocked} from '../diplomatic-access.mjs';
import {factionsHostile,clausePreventsWar} from '../diplomacy-relations.mjs';
import {intelligenceWorld,cityIntelligence,dispatchOffers} from '../strategic-vision.mjs';
import {cityRoads,mapNode} from '../road-network.mjs';
import {offensivePlans,plannedGrain} from '../strategic-intent.mjs';
import {cityFoodReserve} from '../domestic-state.mjs';
import {cityBudget} from '../city-budget.mjs';
import {DIPLOMACY_AI as AI,DIPLOMACY_RULES as R,DIPLOMACY_RELATION_ACTIONS as ACTIONS,DIPLOMACY_WORK as WORK,DIPLOMACY_RELATION_TIERS as TIERS} from '../data/design/diplomacy-rules.mjs';

function attackTargets(s,faction,view,strategy){
 const goal=strategy?.goal;
 const attacking=new Set(offensivePlans(s).filter(p=>p.faction===faction).map(p=>mapNode(view,p.target)?.owner));
 if(goal?.kind==='capture'&&!['cancelled','complete'].includes(goal.status))attacking.add(goal.targetFaction);
 for(const [f,n] of Object.entries(strategy?.neighbors||{}))if(n.mode==='attack')attacking.add(f);
 attacking.delete(undefined);attacking.delete(null);attacking.delete('neutral');
 return attacking;
}

// The campaign selects operations before rulers review pending terms.
// Only a sender can recall its own envoy, and a signed contract remains binding.
export function recallConflictingGifts(s,faction){
 if(!isAIControlled(s,faction))return;
 const d=s.campaign.diplomacy;
 const gifts=d.proposals.filter(p=>p.factions[0]===faction&&p.goal==='friendship'&&
  ['outbound','negotiating','pending','approved'].includes(p.status));
 if(!gifts.length)return;
 const targets=attackTargets(s,faction,intelligenceWorld(s,faction),s.campaign.ai.factions[faction].strategy);
 for(const p of gifts){
  if(targets.has(p.factions[1])&&d.assignments.some(a=>a.projectId===p.id&&a.officerId===p.officerId&&!a.dismissed))
   dismissDiplomat(s,p.officerId,{faction,scheduled:true});
 }
}

// A nominal payment may buy a quiet border, but giving up a viable march
// costs more. Only review incoming unsigned terms, after this turn's military
// reassessment. The usual diplomatic review still handles all other offers.
export function reviewCampaignTruces(s,faction){
 if(!isAIControlled(s,faction)||s.campaign.ai.factions[faction].strategy.critical)return;
 for(const offer of s.campaign.diplomacy.proposals){
  if(offer.status!=='pending'||offer.factions[1]!==faction||offer.expiresDay<s.campaign.day
   ||offer.approvals[faction]?.version===offer.version)continue;
  const other=offer.factions[0];
  if(!factionsHostile(s,faction,other)||!offer.clauses.some(c=>clausePreventsWar(c,faction,other)))continue;
  const plans=offensivePlans(s).filter(p=>p.faction===faction&&p.phase==='attack'
   &&p.military.recovery.feasible&&p.military.attackPower>p.military.defensePower*p.military.requiredAdvantage
   &&cityIntelligence(s,p.target,faction).owner===other);
  if(!plans.length)continue;
  const columns=s.armies.filter(a=>a.faction===faction&&!a.disbanded&&!a.hunger&&a.route.length
   &&plans.some(p=>p.target===a.target&&a.units.every(u=>p.officerIds.includes(u.id)))
   &&!s.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(a.id)));
  const men=columns.reduce((n,a)=>n+a.units.reduce((sum,u)=>sum+u.troops,0),0);
  if(!men)continue;
  const home=diplomaticContext(s,faction);
  if(home.shortGrain||home.pressure>home.power*.3)continue;
  const assessment=evaluateDiplomaticProposal(s,offer,faction);
  // Value a march at a quarter of the ordinary deployment rate, capped
  // below a city concession. Credit the basic peace opportunity charge.
  const price=Math.min(AI.smallCityBaseValue*.4,men*AI.aidCostPerTroop*.25);
  if(assessment.approve&&assessment.score+AI.peaceOpportunityCost<price)
   decideDiplomaticProposal(s,offer.id,'reject',{faction,automatic:true});
 }
}

// One read-only assessment per ranking pass. An enemy on another front must
// not make a truce with the nearest unrelated ruler look valuable.
export function diplomaticPriorities(s,faction){
 const view=intelligenceWorld(s,faction),d=s.campaign.diplomacy;
 const strategy=s.campaign.ai?.factions[faction]?.strategy,goal=strategy?.goal;
 const attacking=attackTargets(s,faction,view,strategy);
 const cities=new Set(view.cities.filter(c=>c.owner===faction).map(c=>c.id));
 const area=new Set(cities);
 for(const [a,b] of [...view.roads,...cityRoads(view)]){
  if(cities.has(a))area.add(b);
  if(cities.has(b))area.add(a);
 }
 const pressure=new Map();
 for(const army of view.armies){
  if(army.disbanded||!factionsHostile(s,faction,army.faction)||!area.has(army.location)&&!area.has(army.travel?.to))continue;
  const troops=army.units.reduce((n,u)=>n+u.troops,0);
  if(troops)pressure.set(army.faction,(pressure.get(army.faction)||0)+troops);
 }
 const totalPressure=[...pressure.values()].reduce((n,v)=>n+v,0);
 const {city,gold,manpower}=diplomaticResources(s,faction);
 if(!city)return ()=>null;
 const budget=cityBudget(s,city,{includeWork:false});
 const needGrain=city.grain<Math.max(R.grainReserve,cityFoodReserve(s,city,30))+plannedGrain(s,city.id);
 const needGold=gold<R.goldReserve*2||budget.shortages.gold>0;
 const needMen=manpower<1500&&(attacking.size>0||totalPressure>0);
 const pending=d.proposals.filter(p=>p.factions.includes(faction)&&['outbound','negotiating','pending','approved'].includes(p.status));
 const preparing=pending.some(p=>p.factions[0]===faction&&p.goal==='friendship');
 const buying=pending.some(p=>p.clauses.some(c=>c.kind==='grain'&&c.to===faction));
 const trading=new Set(d.contracts.filter(p=>p.status==='signed'&&p.factions.includes(faction)&&
  p.clauses.some(c=>c.kind==='trade'&&c.status==='active'&&(c.used||0)<c.quota)).map(p=>p.factions.find(f=>f!==faction)));
 const credit=other=>d.credit[other]??100;

 function openingGift(other,targetCity){
  // Gifts are investments in a specific locked action. Estimate the whole
  // series, including contact costs, before starting even its first leg.
  if(preparing||needGold||pressure.has(other)||credit(other)<75)return null;
  const foreign=cityIntelligence(s,targetCity,faction).data;
  const hostile=factionsHostile(s,faction,other);
  const sharedThreat=[...pressure.keys()].some(enemy=>enemy!==other&&factionsHostile(s,other,enemy));
  let objective,reason,cost;
  if(needGrain&&!buying&&!trading.has(other)&&(!foreign||foreign.grain>=R.grainReserve+500)){
   objective='buyGrain';reason='为君主城购粮争取交易资格';cost=Math.ceil(R.grainBatch*R.grainPrice*TIERS[0].multiplier);
  }else if(needMen&&(!foreign||foreign.manpower>=R.manpowerReserve+1000)){
   objective='manpower';reason='为前线补充预备兵争取交易资格';cost=Math.ceil(1000*R.manpowerPrice*TIERS[0].multiplier);
  }else if(sharedThreat&&!hostile&&foreign?.units.some(u=>u.troops>0)){
   objective='aid';reason='争取共同抗敌的援军';cost=500;
  }else return null;
  if(diplomaticActionUnlocked(s,faction,other,objective))return null;
  const relation=diplomaticRelation(s,faction,other);
  let steps=0;
  for(let value=relation;value<ACTIONS[objective].minimum&&steps<=4;value=relationAfterGift(value))steps++;
  if(gold<cost+steps*(R.gift+WORK.resource.fee)||budget.beforeHarvest.gold<cost+R.gift)return null;
  // A multi-visit opening is too slow for a current emergency. Prefer an
  // established partner over starting several independent gift chains.
  if(steps>4||objective==='aid'&&steps>1||hostile&&steps>1&&!foreign)return null;
  return {priority:34-steps*2+(hostile?0:5)+(foreign?2:0),reason};
 }

 return candidate=>{
  const {goal:kind,other,clauses,targetCity}=candidate;
  const danger=pressure.get(other)||0;
  const motive=(priority,reason)=>({priority,reason});
  const sideFront=attacking.size>0&&!attacking.has(other);
  if(kind==='prisoners')return motive(75,'赎回或交换本方被俘武将');
  if(kind==='submission')return needGrain||needGold||totalPressure>0&&!danger?null:candidate;
  if(kind==='withdraw'||kind==='terminate')return candidate;
  if(attacking.has(other))return null;
  if(kind==='peace'){
   if(balanceOfPower(s,faction).duel&&(danger||needGrain||goal?.kind==='recover'))return motive(68,'两强对峙，支出军费换取短期休整');
   if(!danger&&!(goal?.kind==='peace'&&goal.targetFaction===other))return null;
   return motive(55+Math.round(25*danger/Math.max(1,totalPressure)),sideFront?'停战以集中兵力主攻':'缓解来袭方向的守城压力');
  }
  if(danger)return null;
  if(kind==='friendship')return openingGift(other,targetCity);
  if(kind==='buyGrain')return !buying&&needGrain?motive(55+Math.min(25,candidate.priority-30),'补足君主城和出征部队口粮'):null;
  if(kind==='sellGrain')return !needGrain&&(needGold||candidate.priority>30)?motive(needGold?55:38,needGold?'出售余粮补足军费':'向缺粮方出售余粮换取军费'):null;
  if(kind==='funding')return needGold?motive(50,'借款弥补君主城资金缺口'):null;
  if(kind==='manpower')return needMen?motive(52,'补充作战所需的预备兵'):null;
  if(kind==='balance'){
   const donor=clauses[0].from===faction;
   if(credit(other)<70||donor&&(needGold||needGrain))return null;
   return motive(donor?72:80,donor?'助饷保住牵制强敌的另一条战线':'联手抗衡强敌，争取军饷');
  }
  if(kind==='contain'||kind==='alliance'){
   const enemy=clauses.find(c=>c.kind==='restrictAid').enemy;
   const relief=kind==='alliance'&&clauses.some(c=>c.kind==='deploy'&&c.task==='defend'&&c.from===faction&&c.to===other&&c.enemy===enemy);
   if(needGrain||needGold||!relief&&!pressure.has(enemy)&&!dispatchOffers(s,faction,enemy).length)return null;
   if(credit(other)<65||!commonFront(s,faction,other).some(x=>x.enemy===enemy))return null;
   // Do not lock every possible front, or open concurrent identical bargains.
   if([...pending,...d.contracts.filter(p=>p.status==='signed'&&p.factions.includes(faction))].some(p=>
     p.clauses.some(c=>c.kind==='restrictAid'&&c.enemy===enemy&&c.from===faction)))return null;
   const urgent=pressure.has(enemy)||attacking.has(enemy);
   if(relief){
    if(totalPressure||credit(other)<75)return null;
    return motive(90,'共同强敌压境，结盟并提前派兵协防边城');
   }
   return motive((kind==='alliance'?65:50)+(urgent?12:0),kind==='alliance'?'结盟应对共同强敌，保留本方兵力':'限期稳住侧翼，约定双方不助共同强敌');
  }
  if(kind==='aid'){
   const deploy=clauses.find(c=>c.kind==='deploy');
   if(!deploy||!pressure.has(deploy.enemy))return null;
   return motive(deploy.task==='defend'?85:62,deploy.task==='defend'?'请援军协防受威胁城市':'联合出兵牵制来袭势力');
  }
  if(kind==='trade'||kind==='renew'){
   const pledge=clauses.find(c=>c.kind==='restrictAid');
   if(pledge&&(!commonFront(s,faction,other).some(x=>x.enemy===pledge.enemy)||!pressure.has(pledge.enemy)&&!attacking.has(pledge.enemy)))return null;
   const market=clauses.some(c=>c.kind==='trade');
   if(market){
    const foreign=cityIntelligence(s,targetCity,faction).data;
    const used=d.contracts.some(p=>p.factions.includes(faction)&&p.factions.includes(other)&&p.clauses.some(c=>c.kind==='trade'&&c.used>0));
    if(needGrain||used||foreign&&foreign.grain<R.grainReserve)return motive(45,'维持有实际粮食需求的通商渠道');
   }
   if(kind==='renew'&&clauses.some(c=>['nonaggression','alliance','peace'].includes(c.kind))&&
     (sideFront||totalPressure||goal?.kind==='recover'))return motive(55,'续约稳住侧翼，避免增加战线');
   return null;
  }
  if(kind==='intelligence'){
   const enemy=clauses[0].enemy;
   return pressure.has(enemy)||attacking.has(enemy)||commonFront(s,faction,other).some(x=>x.enemy===enemy)?
    motive(52,'交换共同敌军的驻兵军报，核对增援方向'):null;
  }
  return kind==='border'?candidate:null;
 };
}
