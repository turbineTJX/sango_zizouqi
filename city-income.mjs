import {technologyIncomeBonus} from './city-technology.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {residentOfficer} from './city-personnel.mjs';
import {productiveBuildingLevel} from './metropolitan-areas.mjs';
import {domesticEffects} from './passives.mjs';
import {campaignTurn} from './campaign-calendar.mjs';

export const resourceBuilding={gold:'commerce',grain:'farm',manpower:'barracks'};
const rawCityBaseIncome=(s,c)=>Object.fromEntries(Object.entries(resourceBuilding).map(([key,field])=>{const p=ECONOMY_RULES.income[key];return [key,c.owner==='neutral'?0:(p.base+productiveBuildingLevel(s,c,field)*p[{gold:'perCommerce',grain:'perFarm',manpower:'perBarracks'}[key]])*(1+technologyIncomeBonus(c,key))];}));
function cityGovernor(s,c){const o=residentOfficer(s,c.governor);return o?.location===c.id&&o.faction===c.owner?o.unit:null;}
export function cityManagementBaseIncome(s,c){const factor=1+(cityGovernor(s,c)?.politics||0)/ECONOMY_RULES.income.governorPoliticsDivisor;return Object.fromEntries(Object.entries(rawCityBaseIncome(s,c)).map(([key,n])=>[key,n*factor]));}
// Administered cities produce independently of appointments; neutral stores do not grow.
export const cityBaseIncome=(s,c)=>Object.fromEntries(Object.entries(rawCityBaseIncome(s,c)).map(([key,n])=>[key,Math.floor(n)]));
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
 return {base,governor,management,recurring,work,operations,total};
}
export const cityRecurringIncome=(s,c)=>cityIncomeBreakdown(s,c).recurring;
