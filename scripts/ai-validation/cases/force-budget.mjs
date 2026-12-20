import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Controlled recruitment comparisons. The same established front has either
// a longer approach and poor harvests, or a short road and a developed depot.
export async function exercise({source}){
 const load=name=>import(pathToFileURL(join(source,name+'.mjs')));
 const {planningFront}=await load('tests/helpers/strategic-planning');
 const {setBuildingLevel}=await load('tests/building-fixtures');
 const {initializeStrategicAI,manageStrategicEconomy,planStrategicAI,factionStrategicProfile}=await load('strategic-ai');
 const {drawFactionTemperament}=await load('strategic-temperament');
 const {makeOfficer}=await load('engine');
 const {OFFICER_BY_ID}=await load('officer-catalog');
 const {initializeVision}=await load('strategic-vision');
 const {gateDurability}=await load('building-durability');
 const {trainingCost}=await load('troop-training');
 const men=c=>c.units.reduce((sum,u)=>sum+u.troops,0);
 function front({rich=false,count=12,level=10,troops=5000,stock=16000,free=4,turn=1}={}){
  const {s,home:c,rear,target}=planningFront();
  s.turn=turn;s.campaign.day=(turn-1)*10+1;
  const ids=Object.values(OFFICER_BY_ID).filter(u=>u.sourceKind==='common'&&!['cao','shao'].includes(u.id))
   .sort((a,b)=>b.leadership-a.leadership||a.id.localeCompare(b.id)).map(u=>u.id);
  const unit=(id,city,n,i)=>({...makeOfficer(id,n,i,level),homeCity:city.id});
  c.units=Array.from({length:count},(_,i)=>unit(i?ids.shift():'shao',c,troops,i));
  target.units=Array.from({length:count===6?3:10},(_,i)=>unit(i?ids.shift():'cao',target,3000,i));
  function resident(city){
   const o={unit:unit(ids.shift(),city,0,0),faction:city.owner,location:city.id,destination:null,remainingDays:0};
   s.campaign.idle.push(o);return o;
  }
  for(let i=0;i<free;i++)resident(c);
  Object.assign(c,{manpower:stock,gold:50000,grain:rich?110000:51000});
  setBuildingLevel(c,'granary',rich?5:3);setBuildingLevel(c,'farm',rich?6:1);
  gateDurability(c).hp=gateDurability(c).maxHp;
  s.roadSegments[[c.id,target.id].sort().join(':')]={distance:rich?35:60};
  initializeVision(s);initializeStrategicAI(s);
  return {s,c,rear,resident};
 }
 function manage(opts){
  const {s,c}=front(opts),before=structuredClone(c);
  manageStrategicEconomy(s);
  const previous=u=>before.units.find(v=>v.id===u.id)?.troops||0;
  const cost=c.units.reduce((sum,u)=>sum+trainingCost(u,u.troops-previous(u),c),0);
  const added=men(c)-men(before);
  return {added,empty:c.units.some(u=>!u.troops),
   retained:before.units.every(u=>c.units.some(v=>v.id===u.id&&v.troops>=u.troops)),
   paid:before.gold-c.gold===cost&&before.grain===c.grain&&added===c.drafted&&before.manpower-c.manpower===added};
 }
 function convoy(rich){
  const {s,c,rear,resident}=front({rich,free:0,stock:0});
  // Retain the existing method for this turn, isolating actual shipments.
  for(const [f,p] of Object.entries(s.campaign.ai.factions)){
   drawFactionTemperament(s.campaign.ai,f,s.turn,factionStrategicProfile(s,f),0);
   p.lastReviewTurn=s.turn;
  }
  for(const p of Object.values(s.campaign.diplomacy.policies))p.feeBudget=0;
  Object.assign(rear,{manpower:18000,gold:15000,grain:20000});
  const carrier=resident(rear);
  planStrategicAI(s);
  const sent=carrier.cargo?.manpower||0;
  return {sent,accounted:(!sent||carrier.destination===c.id)&&rear.manpower+sent===18000&&c.manpower===0};
 }
 const poor=manage(),rich=manage({rich:true}),full=manage({troops:6500});
 const first={count:6,level:3,troops:3000,free:0},early=manage(first),late=manage({...first,turn:61});
 const limited=convoy(false),funded=convoy(true);
 return {
  growthFitsForwardSupply:poor.added<rich.added,
  developedFrontCanGrow:rich.added>0,
  noUnfundedEmptyRoster:!full.empty,
  noDisbanding:[poor,rich,full,early,late].every(x=>x.retained),
  realPaidReplacements:[poor,rich,full,early,late].every(x=>x.paid),
  initialColumnStillRefills:early.added>0&&late.added===early.added,
  convoyMatchesAffordableGrowth:limited.sent<funded.sent,
  cargoNotCreditedEarly:limited.accounted&&funded.accounted&&funded.sent>0
 };
}
