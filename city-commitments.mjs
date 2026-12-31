import {militaryTreasury} from './metropolitan-areas.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {battleWounded} from './combat-rules.mjs';
import {cityPayroll} from './officer-salaries.mjs';
import {diplomaticAssetReserve} from './diplomacy-relations.mjs';
import {trainingCost} from './troop-training.mjs';
import {DIPLOMACY_RULES,DIPLOMACY_DIRECTIONS} from './data/design/diplomacy-rules.mjs';
import {cachedBudget} from './planning-queries.mjs';
import {readQueryCache} from './read-query-scope.mjs';

// Read live battle soldiers, and attribute an away unit to one surviving home city.
// Temporary siege armies replace city units; they must never be billed twice.

export function supportedSoldiers(s,c){
 const cache=readQueryCache(s,'supported-soldiers');
 if(cache?.has(c))return {...cache.get(c)};
 const owned=s.cities.filter(t=>t.owner===c.owner),treasuries=new Map(owned.map(t=>[t.id,militaryTreasury(s,t)?.id]));
 const supports=id=>(treasuries.get(id)??owned.find(t=>t.citySize!=='small')?.id)===c.id;
 let troops=0,wounded=0;
 for(const t of owned)if(supports(t.id)){
  wounded+=t.wounded||0;
  for(const u of t.units){troops+=u.troops;wounded+=u.wounded;}
 }
 for(const a of s.armies){
  if(a.disbanded||a.faction!==c.owner)continue;
  const battle=s.campaign.battles.find(r=>!r.settled&&r.armyIds.includes(a.id));
  const combatants=battle?.battle.sides.flatMap(side=>side.units);
  for(const u of a.units){
   if(!supports(u.homeCity||a.homeCity))continue;
   const live=combatants?.find(v=>v.id===u.id&&v.armyId===a.id&&!v.retreatDispatched);
   if(battle&&!live)continue;
   troops+=live?.hp??u.troops;
   wounded+=live?u.wounded+battleWounded(live):u.wounded;
  }
 }
 for(const o of s.campaign.idle){
  if(o.faction!==c.owner||!supports(o.unit.homeCity||o.location))continue;
  troops+=o.unit.troops;wounded+=o.unit.wounded;
 }
 cache?.set(c,{troops,wounded});
 return {troops,wounded};
}

export function cityMaintenance(s,c){
 const p=ECONOMY_RULES.maintenance,men=supportedSoldiers(s,c),payroll=cityPayroll(s,c);
 const troopsGold=Math.ceil((men.troops+men.wounded*p.woundedGoldFactor)*p.goldPerThousandTroops/1000);
 return {gold:troopsGold+payroll.due+payroll.reserved+payroll.arrears,troopsGold,salary:payroll.gold,due:payroll.due,reserved:payroll.reserved,arrears:payroll.arrears,officers:payroll.officers};
}

export function readCityGoldCommitment(s,c,work){
 const days=ECONOMY_RULES.budget.days,toHarvest=10-(s.campaign.day-1)%10;
 const diplomacy=s.campaign.diplomacy,appointments=(diplomacy?.assignments||[]).filter(a=>a.faction===c.owner&&a.homeCity===c.id&&!a.projectId&&!a.dismissed);
 const farePerDay=[...c.units,...s.campaign.idle.filter(o=>o.location===c.id).map(o=>o.unit)].filter(u=>u.mission?.type==='diplomacy'&&u.mission.homeCity===c.id).length*DIPLOMACY_RULES.dailyFare;
 const contactFees=appointments.reduce((n,a)=>n+DIPLOMACY_DIRECTIONS[a.direction].fee,0),fees=contactFees+farePerDay*days;
 const obligations=(diplomacy?.contracts||[]).filter(p=>p.status==='signed'&&p.sites[c.owner]===c.id).flatMap(p=>p.clauses.filter(x=>x.kind==='gold'&&x.deferred&&x.from===c.owner&&x.status==='waiting'&&x.dueDay<s.campaign.day+days).map(x=>({due:x.dueDay,amount:Math.max(0,x.amount-x.delivered-(p.escrow.find(e=>e.clauseId===x.id)?.amount||0))})));
 const debt=obligations.reduce((n,x)=>n+x.amount,0),debtBefore=obligations.filter(x=>x.due<s.campaign.day+toHarvest).reduce((n,x)=>n+x.amount,0);
 const orders=s.campaign.domestic.orders.filter(q=>q.cityId===c.id);
 const training=orders.filter(q=>q.kind==='expedition').reduce((n,q)=>n+(q.troops?c.units.reduce((m,u)=>m+trainingCost(u,Math.max(0,(q.troops[u.id]||u.troops)-u.troops),c),0):0),0);
 const cargo=orders.filter(q=>q.kind==='transfer').reduce((n,q)=>n+(q.cargo?.gold||0),0);
 const goldBuffer=Math.max(c.budget.goldReserve,fees||debt?(diplomacy?.policies[c.owner]?.goldReserve||0):0);
 const upkeep=cityMaintenance(s,c),maintenance=upkeep.gold-upkeep.reserved;
 const goldReserved=goldBuffer+upkeep.reserved+diplomaticAssetReserve(s,c.owner,'gold',c.id);
 return {work,fees,training,cargo,debt,orders,contactFees,farePerDay,debtBefore,maintenance,payroll:{gold:upkeep.salary,due:upkeep.due,reserved:upkeep.reserved,arrears:upkeep.arrears,count:upkeep.officers.length},goldBuffer,goldReserved,total:Math.ceil(work+fees+training+cargo+debt+maintenance)+goldReserved};
}
// Obligations already incurred are available to the planner before it evaluates new work.

export function committedCityGold(s,c,workPolicy='all'){
 return cachedBudget(s,c,'gold',JSON.stringify([false,workPolicy]),()=>readCityGoldCommitment(s,c,0));
}
