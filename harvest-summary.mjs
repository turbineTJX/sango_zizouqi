import {playerFaction} from './player-faction.mjs';
import {appendActivityNode,appointmentResult} from './activity-nodes.mjs';
import {mapNode} from './map-node-data.mjs';

export const RESOURCE_KEYS=['gold','grain','manpower'];
const zero=()=>({gold:0,grain:0,manpower:0});
export function harvestStocks(s){
 const cities=s.cities.filter(c=>c.owner===playerFaction(s));
 return {gold:cities.reduce((n,c)=>n+c.gold,0),grain:cities.reduce((n,c)=>n+c.grain,0),manpower:cities.reduce((n,c)=>n+c.manpower,0)};
}
export function beginHarvestTurn(s){
 appendActivityNode(s,{sourceId:`harvest-start:${s.turn}:${playerFaction(s)}`,category:'domestic',phase:'harvest-start',faction:playerFaction(s),text:`第${s.turn}旬开始执行。`,result:{turn:s.turn,stocks:harvestStocks(s)}});
}
const resourceText=r=>`${r.gold}金、${r.grain}粮、${r.manpower}预备兵`;
export function cityHarvestReport(row){
 return `${row.name}：旬末入库${resourceText(row.credited)}；即时入库${resourceText(row.work)}`;
}
function harvestText({turn,recurring,work,counts}){
 const total=Object.fromEntries(RESOURCE_KEYS.map(key=>[key,recurring[key]+work[key]]));
 return `第${turn}旬收获：城市产出、经营、粮食交易与纪事所得已入库${resourceText(total)}；新入麾下${counts.officers}人，完成设施${counts.buildings}处，掌握技术${counts.technologies}项。`;
}
function recordInstantCredit(s,rows,node){
 let row=rows.find(c=>c.id===node.cityId);
 if(!row){row={id:node.cityId,name:mapNode(s,node.cityId).name,credited:zero(),work:zero()};rows.push(row);}
 for(const key of RESOURCE_KEYS)row.work[key]+=node.result.resourceCredit[key];
}
// A receipt of already applied settlements, stored in the existing daily ledger.
// Direct operations were paid when completed; this function never credits them.
export function finishHarvestTurn(s,cities){
 const faction=playerFaction(s),start=s.campaign.activity.nodes.find(n=>n.sourceId===`harvest-start:${s.turn}:${faction}`);
 const nodes=s.campaign.activity.nodes.filter(n=>n.faction===faction&&n.day>=s.campaign.day-9&&n.day<=s.campaign.day);
 const rows=cities.map(c=>({...c,work:zero()}));
 for(const node of nodes)if(node.result?.resourceCredit)recordInstantCredit(s,rows,node);
 const recurring=zero(),work=zero();
 for(const city of rows)for(const key of RESOURCE_KEYS){recurring[key]+=city.credited[key];work[key]+=city.work[key];}
 const stocks=harvestStocks(s),net=start?Object.fromEntries(RESOURCE_KEYS.map(k=>[k,stocks[k]-start.result.stocks[k]])):null;
 const gains=nodes.filter(n=>n.result?.reward||n.category==='talent'&&n.phase==='signed');
 const counts={officers:gains.filter(n=>n.category==='talent'&&n.phase==='signed').length,buildings:gains.filter(n=>n.result?.reward?.kind==='building').length,technologies:gains.filter(n=>n.result?.reward?.kind==='technology').length};
 const result={turn:s.turn,recurring,work,stocks,net,cities:rows,counts,nodeIds:gains.map(n=>n.id)};
 // Keep the execution delta for the finance ledger and split off planning
 // payments. Never reconstruct opening stocks from today's list of orders.
 const opening=s.campaign.planningStocks;
 if(opening&&net){
  result.opening={...opening};
  result.turnNet=Object.fromEntries(RESOURCE_KEYS.map(k=>[k,stocks[k]-opening[k]]));
 }
 const receipts=nodes.filter(n=>appointmentResult(n)&&(!start||n.sequence>start.sequence));
 if(receipts.length)result.appointmentIds=receipts.map(n=>n.id);
 return appendActivityNode(s,{sourceId:`harvest:${s.turn}:${faction}`,category:'domestic',phase:'harvest',faction,text:harvestText(result),result});
}
