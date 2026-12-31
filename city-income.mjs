import {productionFactor} from './war-recovery.mjs';
import {technologyIncomeBonus} from './city-technology.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {residentOfficer} from './city-personnel.mjs';
import {productiveBuildingLevel,metropolitanMembers,constructionSiteAvailable} from './metropolitan-areas.mjs';
import {domesticEffects} from './passives.mjs';
import {campaignTurn} from './campaign-calendar.mjs';
import {isMainCity} from './city-classification.mjs';

export const resourceBuilding={gold:'commerce',grain:'farm',manpower:'barracks'};
// The opening diplomatic address is stable even while the ruler is travelling.
// On loss of that city, the first surviving main city in map order takes over.
export function fiscalSeat(s,faction){
 if(!faction||faction==='neutral')return null;
 const original=s.campaign?.diplomacy?.contacts?.[faction];
 if(!original)return null;
 return s.cities.find(c=>c.id===original&&c.owner===faction&&isMainCity(c))?.id??
  s.cities.find(c=>c.owner===faction&&isMainCity(c))?.id??null;
}
const seatIncome=(s,c)=>isMainCity(c)&&fiscalSeat(s,c.owner)===c.id?ECONOMY_RULES.income.gold.seatGrant:0;
function localTax(c){
 const p=ECONOMY_RULES.income.gold;
 return !isMainCity(c)?p.base:ECONOMY_RULES.development.richCities.includes(c.id)?p.richBase:p.largeBase;
}
// Only local production is eligible for technology, governor and task bonuses.
const rawCityBaseIncome=(s,c)=>Object.fromEntries(Object.entries(resourceBuilding).map(([key,field])=>{
 const p=ECONOMY_RULES.income[key],base=key==='gold'?localTax(c):p.base;
 const perLevel=p[{gold:'perCommerce',grain:'perFarm',manpower:'perBarracks'}[key]];
 return [key,!isMainCity(c)||c.owner==='neutral'?0:(base+productiveBuildingLevel(s,c,field)*perLevel)*(1+technologyIncomeBonus(c,key))*productionFactor(c,key)];
}));
function cityGovernor(s,c){const o=residentOfficer(s,c.governor);return o?.location===c.id&&o.faction===c.owner?o.unit:null;}
export function cityManagementBaseIncome(s,c){const factor=1+(cityGovernor(s,c)?.politics||0)/ECONOMY_RULES.income.governorPoliticsDivisor;return Object.fromEntries(Object.entries(rawCityBaseIncome(s,c)).map(([key,n])=>[key,n*factor]));}
// Administered cities produce independently of appointments; neutral stores do not grow.
export const cityLocalIncome=(s,c)=>Object.fromEntries(Object.entries(rawCityBaseIncome(s,c)).map(([key,n])=>[key,Math.floor(n)]));
export function prefectureIncome(s,c){
 const bonus={gold:0,grain:0};
 if(c.citySize!=='large'||c.owner==='neutral')return bonus;
 for(const p of metropolitanMembers(s,c)){
  if(p.citySize!=='small'||p.owner!==c.owner||!constructionSiteAvailable(s,c,p.id))continue;
  bonus.gold+=ECONOMY_RULES.prefecture.gold;
  bonus.grain+=ECONOMY_RULES.prefecture.grain;
 }
 return bonus;
}
export function cityBaseIncome(s,c){
 const base=cityLocalIncome(s,c);
 const bonus=prefectureIncome(s,c);
 base.gold+=seatIncome(s,c)+bonus.gold;base.grain+=bonus.grain;
 return base;
}
export function cityIncomeBreakdown(s,c,u=cityGovernor(s,c)){
 const raw=rawCityBaseIncome(s,c),effects=domesticEffects(u),factor=1+(u?.politics||0)/ECONOMY_RULES.income.governorPoliticsDivisor;
 const base={},governor={},management={},recurring={},work={},operations={},total={};
 for(const key of Object.keys(resourceBuilding)){
  const extra=c.domestic.effects.filter(e=>e.key===key&&e.untilTurn>=campaignTurn(s.campaign.day)).reduce((n,e)=>n+e.amount,0),governed=Math.floor(raw[key]*factor*(1+(effects[key]||0)));
  base[key]=Math.floor(raw[key]);recurring[key]=Math.floor(raw[key]*factor*(1+(effects[key]||0)+extra));
  governor[key]=governed-base[key];management[key]=recurring[key]-governed;
  work[key]=c.domestic.production.turn===campaignTurn(s.campaign.day)?c.domestic.production[key]:0;
  operations[key]=governor[key]+management[key]+work[key];total[key]=base[key]+operations[key];
 }
 // Direct work was already credited on completion. Total is an informational
 // turn accounting view; only recurring income is credited at settlement.
 const seatGold=seatIncome(s,c);
 base.gold+=seatGold;recurring.gold+=seatGold;total.gold+=seatGold;
 const prefectures=prefectureIncome(s,c);
 for(const amounts of [base,recurring,total])for(const key of ['gold','grain'])amounts[key]+=prefectures[key];
 return {base,prefectures,seatGold,governor,management,recurring,work,operations,total};
}
export const cityRecurringIncome=(s,c)=>cityIncomeBreakdown(s,c).recurring;
