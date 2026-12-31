import {playerFaction} from './player-faction.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {OFFICER_FATE_RULES} from './data/design/officer-fate-rules.mjs';

// City stores are authoritative. The HUD totals are only a projection.
export const factionGold=(s,faction)=>s.cities.filter(c=>c.owner===faction).reduce((n,c)=>n+c.gold,0);
export function grainCapacity(c){
 const {grainBase,grainPerGranary,granaryBonusByLevel}=ECONOMY_RULES.capacity;
 const level=c.granary??0;
 return grainBase+level*grainPerGranary+granaryBonusByLevel[Math.min(level,granaryBonusByLevel.length-1)];
}

// Ordinary collection leaves room for actual deliveries, returning baggage,
// wounded and deliberate work. It never takes anything out of an existing store.
// Fill at most half the remaining gap each harvest, unless a saved food floor
// explicitly calls for more. All incoming stock still obeys the physical limit.
export function harvestIntake(stock,production,capacity,headroom,goal=0){
 const space=Math.max(0,capacity-stock);
 const pace=Math.max(0,Math.floor((space-headroom)/2),goal-stock);
 return Math.max(0,Math.floor(Math.min(space,production,pace)));
}
export const harvestGrain=(stock,amount,capacity,goal=0)=>harvestIntake(stock,amount,capacity,ECONOMY_RULES.capacity.grainHeadroom,goal);
export const harvestReserves=(stock,amount,capacity=ECONOMY_RULES.capacity.manpowerMax)=>harvestIntake(stock,amount,capacity,ECONOMY_RULES.capacity.manpowerHeadroom);
export const ordinaryGrainLimit=c=>Math.min(grainCapacity(c),Math.max(c.budget?.grainReserve||0,grainCapacity(c)-ECONOMY_RULES.capacity.grainHeadroom));
export const openingGrainLimit=c=>Math.min(grainCapacity(c),ECONOMY_RULES.capacity.openingGrainLimit);

// The city holds any returned baggage that cannot yet fit into spendable stores.
export function unloadArmyGrain(c,incoming=0){
 if(!incoming&&c.pendingArmyGrain===undefined)return;
 const waiting=(c.pendingArmyGrain??0)+incoming;
 const space=Math.max(0,Math.floor(grainCapacity(c)-c.grain));
 const delivered=Math.min(waiting,space);
 c.grain+=delivered;
 if(delivered<waiting)c.pendingArmyGrain=waiting-delivered;
 else delete c.pendingArmyGrain;
}
export function syncResourceTotals(s){
 const cities=s.cities.filter(c=>c.owner===playerFaction(s));
 s.gold=cities.reduce((n,c)=>n+c.gold,0);
 s.grain=Math.floor(cities.reduce((n,c)=>n+c.grain,0));
}
export function initializeCityResources(s){
 for(const c of s.cities){
  Object.assign(c,openingCityResources(c));
  c.wounded=0;
  c.budget={goldReserve:c.citySize==='small'?0:ECONOMY_RULES.budget.goldReserve,grainReserve:ECONOMY_RULES.budget.grainReserve,warning:'',warningSequence:0};
  c.payroll={arrears:0,lastTurn:0,lastDue:0,lastPaid:0};
 }
 syncResourceTotals(s);
}
export function openingCityResources(c){
 const size=c.citySize==='small'?'small':'large',opening=c.owner==='neutral'?ECONOMY_RULES.neutralOpening:ECONOMY_RULES.opening;
 return Object.fromEntries(['gold','grain','manpower'].map(key=>[key,opening[key][size]]));
}
// Shared by lawful intelligence estimates and actual military occupation.
// Stock already entrusted to the city shares its fate, including unopened baggage.
export function cityCaptureResources(c){
 const keys=['gold','grain','manpower'],before=Object.fromEntries(keys.map(key=>[key,c[key]||0])),limit=c.owner==='neutral'?openingCityResources(c):null;
 before.grain+=c.pendingArmyGrain??0;
 const retained=Object.fromEntries(keys.map(key=>[key,Math.floor(Math.min(before[key],limit?.[key]??before[key])*ECONOMY_RULES.occupation[key+'Retention'])]));
 const wounds=c.wounded||0,kept=Math.floor(wounds*OFFICER_FATE_RULES.woundedCaptureRate);
 return {before,retained,lost:Object.fromEntries(keys.map(key=>[key,before[key]-retained[key]])),wounded:{before:wounds,retained:kept,lost:wounds-kept}};
}
export function settleCityCaptureResources(c){
 const receipt=cityCaptureResources(c);
 c.wounded=receipt.wounded.retained;
 c.gold=receipt.retained.gold;
 c.manpower=receipt.retained.manpower;
 c.grain=0;
 delete c.pendingArmyGrain;
 unloadArmyGrain(c,receipt.retained.grain);
 return receipt;
}
export function addCityGold(s,c,amount){
 if(!c||!s.cities.includes(c)||!Number.isSafeInteger(amount)||!Number.isSafeInteger(c.gold+amount)||c.gold+amount<0)throw new Error('本城金不足或金额无效');
 c.gold+=amount;syncResourceTotals(s);
}
export function factionFundingCity(s,faction){
 return s.cities.filter(c=>c.owner===faction).sort((a,b)=>b.gold-a.gold||a.id.localeCompare(b.id))[0]||null;
}
