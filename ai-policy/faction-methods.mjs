import {STRATEGIC_PLANNING_RULES as R} from '../data/design/strategic-planning-rules.mjs';

// A policy chooses among available actions. It never changes their cost,
// timing, success roll, visibility or the rules for admitting an expedition.
export const FACTION_STRATEGIES=Object.freeze({
 balanced:Object.freeze({name:'均衡',summary:'遵循君主性格，兼顾地利、扩张与整补。',margin:.03}),
 rush:Object.freeze({name:'抢攻',summary:'优先侦察近城，抓住能立即出兵的短途战机。',style:'bold',margin:.05}),
 guard:Object.freeze({name:'稳守',summary:'多留守军，优先低战损目标，一次只打一个方向。',style:'cautious',margin:0}),
 link:Object.freeze({name:'连城',summary:'优先打通分散领地，夺取通道，巩固同一地区。',margin:.02})
});
export const validApproach=id=>typeof id==='string'&&Object.hasOwn(FACTION_STRATEGIES,id);
const links=v=>Math.min(36,(v?.connection||0)*2+(v?.corridor||0)+(v?.completion||0));
export function frontierPreference(id,value,days){
 if(id==='rush')return -2*days;
 if(id==='guard')return -days;
 return id==='link'?links(value):0;
}
export function capturePreference(id,g){
 if(id==='rush')return (g.canDepartNow?12:0)+Math.max(0,30-(g.assaultDays??30));
 if(id==='link')return links(g.victoryValue);
 if(id==='guard'&&g.forces?.troops>0){
  const losses=g.offensiveEvaluation?.estimatedLosses??g.forces.troops;
  return (g.retainsGarrison?12:0)+Math.max(0,24-40*losses/g.forces.troops);
 }
 return 0;
}

// Allow the style's limited marching tolerance for a budgeted hypothetical
// detachment or fully funded columns approaching a visible last stronghold.
// Keep the full recorded requirement intact so successive reviews never
// ratchet down the margin or weaken the next operation's admission test.
export function committedAssaultHolds({approach='balanced',ratio,required,allMarching,fresh,previousRelief,opposition,recovery,lossShare,jointFinalAssault=false}){
 const margin=FACTION_STRATEGIES[approach].margin;
 const coveredAssault=jointFinalAssault&&recovery.currentCoverage>=1&&recovery.projectedCoverage>=1.5
  &&!opposition.reinforcementPower&&!opposition.reinforcements.length&&!opposition.lateArrivals?.length;
 const expectedDetachment=opposition.reinforcementPower>0&&opposition.reinforcementPower<=previousRelief
  &&opposition.reinforcements.length>0&&opposition.reinforcements.every(r=>r.kind==='city');
 return margin>0&&allMarching&&fresh&&required<=1.25
  &&ratio>=Math.max(R.tempo.minimumContinuationAdvantage,required-margin)
  &&(coveredAssault||expectedDetachment)
  &&!opposition.contestingPower
  &&!opposition.lateArrivals?.some(r=>r.kind==='approaching')
  &&recovery.feasible&&recovery.currentCoverage>=.4&&recovery.projectedCoverage>=1
  &&lossShare<=R.temperament.maximumLossShare;
}

// Existing footholds shape a close choice. No scripted enemy, date, or
// bonus to admission, combat strength or resources. IDs follow the ruler
// across scenarios, not the faction slot or the controller.
const regions=new Map([
 ['cao',['兖予','豫州','司隶']],
 ['shao',['冀州','幽州','并州']],
 ['person-636',['荆北','荆南','益州']], // 刘备
 ['person-637',['荆北','荆南']], // 刘表
 ['person-625',['益州','南中']], // 刘璋
 ['person-518',['凉州','京兆']], // 马腾
 ...['person-366','person-371','person-368'].map(id=>[id,['扬州']]), // 孙坚、孙策、孙权
]);

export function regionalPreference(context,profile){
 const provinces=regions.get(profile.lordId);
 if(!provinces)return ()=>false;
 const front=new Set(context.territory.cities.filter(c=>provinces.includes(c.province)).map(c=>c.id));
 return g=>front.has(g.staging)&&front.has(g.targetCity);
}

// Hierarchical first-applicable selection. Scores order lawful alternatives
// within a method; existential threats and existing commitments come first.
export function selectFactionMethod({candidates,context}){
 const first=predicate=>candidates.find(predicate);
 const criticalCities=new Set(context.ownCities.filter(c=>c.shortages.grain>0||c.besieged).map(c=>c.id));
 for(const c of candidates)if(c.kind==='defend')criticalCities.add(c.targetCity);
 const independent=c=>c.kind==='capture'&&c.utility>=0&&!criticalCities.has(c.staging)&&!(c.requirements||[]).some(r=>criticalCities.has(r.cityId));
 return (first(c=>c.ready&&independent(c))
  ||(!context.critical&&first(c=>c.independentMuster&&independent(c)))
  ||first(c=>c.kind==='defend')
  ||(context.critical&&first(c=>c.kind==='recover'))
  ||first(c=>c.kind==='capture'&&c.ready&&c.utility>=0)
  ||first(c=>c.kind==='peace')
  ||first(c=>c.kind==='capture'&&c.utility>=0)
  ||first(c=>['recover','develop'].includes(c.kind))
  ||candidates[0]).id;
}
