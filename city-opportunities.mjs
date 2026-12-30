import {actionStyle} from './officer-strategy.mjs';
import {TECHS} from './city-technology.mjs';
import {cityLeadUse,linkedAmount,validLinkedUse} from './technology-opportunities.mjs';
import {activeGovernor} from './governor-supervision.mjs';
import {strategicTraits,hasStrategicTrait} from './strategic-traits.mjs';
import {scoutMethod} from './appointment-methods.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {mapNode} from './map-node-data.mjs';
import {CITY_TEAMWORK_RULES as TEAM} from './data/design/domestic-actions.mjs';
import {DIPLOMACY_WORK} from './data/design/diplomacy-rules.mjs';

// A city's contacts are private. Never copy them into an observed city report.
// Everyone gets a planning window before another officer can use the opportunity.
const nextTurn=day=>Math.ceil(day/10)*10+1;
export const opportunityEnd=o=>nextTurn(o.day)+19;
const rules={
 survey:{name:'地方图志',use:'技术研制',amount:20,kinds:['research']},
 market:{name:'沿途商路',use:'商业开市',amount:5,kinds:['cash']},
 grain:{name:'军粮备齐',use:'军务征兵或武备操演',amount:3,kinds:['recruit','prepare']},
 merchant:{name:'商人引荐',use:'本城派出使臣',kinds:[]},
 letter:{name:'名士荐书',use:'人才接洽、安抚或技术寻访',amount:5,kinds:['hire','persuade','reassure','explore']},
 artisan:{name:'工匠来投',use:'设施建设',amount:5,kinds:['build']}
};
const people=o=>o.people.map(id=>OFFICER_BY_ID[id].name).join('、');
export const opportunityName=o=>rules[o.kind].name;
export const opportunitySource=o=>people(o)+'促成了'+opportunityName(o);
const adaptedAmount=o=>o.kind==='survey'?Math.floor(o.amount/TEAM.surveyPerBuildDay):o.amount*TEAM.researchPerArtisanDay;
// A merchant receipt has two different producers only if a real market used a
// scouting lead. A two-officer town can send the original scout as its envoy.
function introductionDivisor(o,officerId){
 if(o.kind==='merchant'&&o.people.length===2)return o.people.includes(officerId)?TEAM.cityRouteDivisor:TEAM.marketRelayDivisor;
 if(o.kind==='market'&&o.amount===rules.market.amount)return TEAM.cityRouteDivisor;
 return TEAM.introductionDivisor;
}
const introductionText=o=>{
 const divisor=introductionDivisor(o);
 const price=Math.round(100/divisor)+'%';
 return divisor===TEAM.marketRelayDivisor?
  '接洽费或首轮洽谈工作量，原侦察人出使减至'+Math.round(100/TEAM.cityRouteDivisor)+'%，另派第三人减至'+price:
  '接洽费或首轮洽谈工作量降至'+price;
};
const maxContactFee=Math.max(...Object.values(DIPLOMACY_WORK).map(w=>w.fee));
export function linkedBenefit(o){
 return o.kind==='market'?introductionText(o):o.kind==='artisan'?'额外修复最多'+linkedAmount(o)+'点耐久':'最多省'+linkedAmount(o)+'天';
}
export function opportunityBenefit(o){
 if(o.viaTech)return '借助'+TECHS[o.viaTech].name+'可'+linkedBenefit(o);
 if(o.adaptedBy)return OFFICER_BY_ID[o.adaptedBy].name+'营造，'+(o.kind==='survey'?'额外施工最多'+adaptedAmount(o)+'天':'研究最多加'+adaptedAmount(o)+'点');
 if(o.kind==='merchant')return introductionText(o);
 if(o.kind==='survey')return '研究进度最多加'+o.amount+'点';
 return o.kind==='artisan'?'额外施工最多'+o.amount+'天':'最多省'+o.amount+'天';
}
export const opportunityUse=o=>rules[o.kind].use;
export function governorAdaptation(s,c,o){
 if(!['survey','artisan'].includes(o.kind))return;
 const governor=activeGovernor(s,c);
 if(governor&&hasStrategicTrait(governor,'adaptPlans'))return {...o,adaptedBy:governor.id};
}
export const opportunityReady=(o,day)=>day>=nextTurn(o.day)&&day<=opportunityEnd(o);
const live=(s,c,o)=>o.cityId===c.id&&o.faction===c.owner&&opportunityEnd(o)>=s.campaign.day;
export function localOpportunities(s,c){
 return (s.campaign.domestic.leads||[]).filter(o=>live(s,c,o));
}
export function clearLostOpportunities(s,afterDay=false){
 const d=s.campaign.domestic;
 if(!d.leads)return;
 d.leads=d.leads.filter(o=>s.campaign.day+Number(afterDay)<=opportunityEnd(o)&&s.cities.some(c=>c.id===o.cityId&&c.owner===o.faction));
 if(!d.leads.length)delete d.leads;
}
export function createOpportunity(s,c,kind,officerId,{source,siteId}={}){
 const d=s.campaign.domestic;
 if(!c||c.owner==='neutral'||c.owner!==c.domestic.owner||localOpportunities(s,c).some(o=>o.kind===kind))return null;
 const amount=rules[kind].amount;
 const people=[...(source?.people||[]).filter(id=>id!==officerId).slice(-2),officerId];
 const o={kind,cityId:c.id,faction:c.owner,day:s.campaign.day,people};
 if(siteId)o.siteId=siteId;
 if(amount)o.amount=siteId&&!mapNode(s,siteId).units?Math.ceil(amount/2):amount;
 (d.leads??=[]).push(o);
 return o;
}
export function availableOpportunity(s,c,officerId,kind){
 const leads=s.campaign.domestic.leads;
 if(!leads?.length)return;
 const ready=o=>live(s,c,o)&&opportunityReady(o,s.campaign.day)&&o.people.at(-1)!==officerId;
 const direct=leads.find(o=>ready(o)&&(kind==='envoy'?o.kind==='merchant':rules[o.kind].kinds.includes(kind)));
 if(direct)return direct;
 const linked=leads.find(o=>ready(o)&&cityLeadUse(c,o.kind)?.kind===kind);
 if(linked)return {...linked,viaTech:cityLeadUse(c,linked.kind).tech};
 if(!['build','research'].includes(kind))return;
 const other=leads.find(o=>o.kind===(kind==='build'?'survey':'artisan')&&ready(o));
 if(!other)return;
 return hasStrategicTrait({id:officerId},'adaptPlans')?{...other,adaptedBy:officerId}:governorAdaptation(s,c,other);
}
export function useWorkOpportunity(s,a,o,room,unit){
 const x=a.action;
 if(!o||x.assistance||room<=0)return 0;
 const gain=Math.round(Math.min(room,o.viaTech?linkedAmount(o):o.adaptedBy?adaptedAmount(o):o.amount)*10000)/10000;
 if(!gain)return 0;
 x.assistance=useOpportunity(s,o,gain,unit);
 return x.assistance?gain:0;
}
export function useOpportunity(s,o,amount,unit){
 const list=s.campaign.domestic.leads;
 const i=o.adaptedBy||o.viaTech?list?.findIndex(v=>v.cityId===o.cityId&&v.faction===o.faction&&v.kind===o.kind&&v.day===o.day)??-1:list?.indexOf(o)??-1;
 if(o.viaTech){
  const c=s.cities.find(c=>c.id===o.cityId);
  if(!c||!live(s,c,o)||!opportunityReady(o,s.campaign.day)||cityLeadUse(c,o.kind)?.tech!==o.viaTech)return;
 }
 if(i<0||!(amount>0))return;
 list.splice(i,1);
 if(!list.length)delete s.campaign.domestic.leads;
 return {...o,usedDay:s.campaign.day,amountUsed:amount,unit};
}
export function opportunityReceipt(o){
 const name=OFFICER_BY_ID[o.people.at(-1)].name;
 const reason=({market:'借'+name+'探明的商路',survey:'据'+name+'带回的图志',letter:'凭'+name+'带回的荐书',artisan:name+'招来的工匠相助',grain:name+'备齐军粮',merchant:'经'+name+'联系商人引荐'})[o.kind];
 return (o.viaTech?TECHS[o.viaTech].name+'，':o.adaptedBy?OFFICER_BY_ID[o.adaptedBy].name+'营造，':'')+reason+'，'+({research:'研究额外推进',work:'额外施工',durability:'额外修复耐久',days:'节省',gold:'接洽省下',talk:'首轮洽谈预计省下'})[o.unit]+o.amountUsed+({gold:'金',research:'点',durability:'点'}[o.unit]||'天');
}
export function scoutOpportunities(u,site){
 const method=scoutMethod(u);
 const kinds=method==='both'?['market','survey']:[method==='site'?'survey':'market'];
 return kinds.map(kind=>({kind,amount:site?.units?rules[kind].amount:Math.ceil(rules[kind].amount/2)}));
}
export const scoutVisits=u=>scoutMethod(u)==='site'?(strategicTraits(u,'seekPeers')[0]?.strategic.count??1):0;
export function freshScoutSite(s,faction,target,day){
 return !s.campaign.vision.factions[faction].scouted.some(v=>v.location===target&&!v.travel?.progress&&v.expiresDay-day>10);
}
export const envoyOpportunity=u=>[1,2].includes(actionStyle(u))?'letter':'artisan';
export const envoyReturns=(u,direction)=>strategicTraits(u,'dualReturn').some(t=>t.diplomacy.directions.includes(direction))?['letter','artisan']:[envoyOpportunity(u)];
export const envoyPromise=(u,direction)=>envoyReturns(u,direction).map(kind=>rules[kind].name).join('、');
export function envoyIntroduction(s,c,u,days,fee,rate){
 const lead=availableOpportunity(s,c,u.id,'envoy');
 if(!lead)return {days,fee};
 const divisor=introductionDivisor(lead,u.id);
 if(envoyOpportunity(u)==='letter'){
  const reduced=Math.ceil(fee/divisor);
  if(reduced<fee)return {days,fee:reduced,lead,amount:fee-reduced,unit:'gold'};
 }else{
  const reduced=Math.ceil(days/divisor),amount=Math.ceil(days/rate)-Math.ceil(reduced/rate);
  if(amount>0)return {days:reduced,fee,lead,amount,unit:'talk'};
 }
 return {days,fee};
}

function validLead(s,o){
 if(!o||!Object.hasOwn(rules,o.kind)||!Number.isSafeInteger(o.day)||o.day<1||o.day>s.campaign.day||
    !Array.isArray(o.people)||o.people.length<1||o.people.length>3||new Set(o.people).size!==o.people.length||
    !o.people.every(id=>Object.hasOwn(OFFICER_BY_ID,id))||!s.cities.some(c=>c.id===o.cityId))return false;
 if(['market','survey'].includes(o.kind)){
  const site=o.siteId&&mapNode(s,o.siteId);
  return !!site&&o.cityId!==site.id&&o.amount===(site.units?rules[o.kind].amount:Math.ceil(rules[o.kind].amount/2));
 }
 return o.siteId===undefined&&o.amount===rules[o.kind].amount;
}
export function validOpportunities(s){
 const rows=s.campaign.domestic.leads;
 if(rows===undefined)return true;
 const seen=new Set();
 return Array.isArray(rows)&&rows.every(o=>{
  if(!validLead(s,o)||o.viaTech!==undefined||o.adaptedBy!==undefined||o.usedDay!==undefined||o.amountUsed!==undefined||o.unit!==undefined||!s.cities.some(c=>live(s,c,o)))return false;
  const k=o.cityId+':'+o.kind;
  if(seen.has(k))return false;
  seen.add(k);return true;
 });
}
export function validOpportunityReceipt(s,o,kind,officerId,cityId,faction){
 if(o===undefined)return true;
 if(!validLead(s,o)||o.cityId!==cityId||o.faction!==faction||o.people.at(-1)===officerId||
    !Number.isSafeInteger(o.usedDay)||!opportunityReady(o,o.usedDay)||o.usedDay>s.campaign.day||
    !Number.isFinite(o.amountUsed)||o.amountUsed<=0)return false;
 if(kind==='envoy'){
  const limit=maxContactFee-Math.ceil(maxContactFee/introductionDivisor(o,officerId));
  if(o.viaTech!==undefined)return validLinkedUse(s,o,kind,limit);
  return !o.adaptedBy&&o.kind==='merchant'&&Number.isSafeInteger(o.amountUsed)&&
   (o.unit==='gold'&&o.amountUsed<=limit||o.unit==='talk'&&o.amountUsed<=30);
 }
 if(o.viaTech!==undefined)return validLinkedUse(s,o,kind);
 if(o.adaptedBy!==undefined)return Object.hasOwn(OFFICER_BY_ID,o.adaptedBy)&&hasStrategicTrait({id:o.adaptedBy},'adaptPlans')&&
  (kind==='build'&&o.kind==='survey'&&o.unit==='work'||kind==='research'&&o.kind==='artisan'&&o.unit==='research')&&o.amountUsed<=adaptedAmount(o);
 return rules[o.kind].kinds.includes(kind)&&o.amountUsed<=o.amount&&
  o.unit===({research:'research',build:'work'}[kind]||'days');
}
