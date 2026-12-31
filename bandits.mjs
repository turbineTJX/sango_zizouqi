import {banditCamps,banditCamp,banditRandom,banditTalentChance} from './bandit-state.mjs';
import {armySupplyCapacity} from './army-supply.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {appendActivityNode} from './activity-nodes.mjs';
import {welcomeBanditTalent} from './talent-lifecycle.mjs';

export {deliverBanditLoot} from './bandit-loot.mjs';
export {planBanditExpedition} from './ai-policy/bandit-expedition.mjs';

export function banditDefender(s,nodeId,id){
 const camp=banditCamps(s).find(c=>c.id===id&&c.nodeId===nodeId&&c.clearedDay===null&&!c.battleId);
 if(!camp||!camp.units.some(u=>u.troops>0))return null;
 const units=structuredClone(camp.units),a={id:`a${s.nextId++}`,name:camp.name,faction:'neutral',location:nodeId,homeCity:nodeId,route:[],target:null,travel:null,task:'守寨',morale:70,tactic:'defensive',leader:units[0].id,advisor:[...units].sort((a,b)=>b.intellect-a.intellect)[0].id,units,supply:camp.grain,supplyCapacity:Math.max(camp.grain,armySupplyCapacity(units)),hunger:0,supplyIn:0,supplyLine:null,cooldownDay:0,stationary:true,detached:false,banditCampId:camp.id};
 camp.engaged=true;
 s.armies.push(a);return a;
}
export function settleBanditBattle(s,r){
 const camp=banditCamp(s,r.banditCampId);if(!camp||!r.settled||!r.battle.result||camp.clearedDay!==null||r.report.banditResolved)return;
 r.report.banditResolved=true;
 const defender=s.armies.find(a=>a.banditCampId===camp.id),won=r.battle.result.winner===r.attackSide;
 camp.battleId=null;
 if(!won&&defender?.units.some(u=>u.troops>0)){
  camp.units=structuredClone(defender.units.filter(u=>u.troops>0));camp.grain=defender.supply;s.armies=s.armies.filter(a=>a!==defender);return;
 }
 camp.clearedDay=s.campaign.day;camp.winner=won?r.battle.sides[r.attackSide].faction:null;
 const survivors=s.armies.filter(a=>r.armyIds.includes(a.id)&&!a.banditCampId&&a.faction===camp.winner&&!a.disbanded).flatMap(a=>a.units.filter(u=>u.troops>0).map(u=>({a,u}))),carrier=survivors.sort((a,b)=>b.u.troops-a.u.troops||a.u.id.localeCompare(b.u.id))[0];
 const beforeGold=camp.gold,beforeGrain=defender?.supply??camp.grain;
 const receipt={battleId:r.id,beforeGold,beforeGrain,gold:carrier?beforeGold:0,grain:carrier?beforeGrain:0,lostGold:carrier?0:beforeGold,lostGrain:carrier?0:beforeGrain,talentId:null};
 if(carrier){
  carrier.u.spoilsGold=(carrier.u.spoilsGold||0)+receipt.gold;carrier.u.spoilsGrain=(carrier.u.spoilsGrain||0)+receipt.grain;
  const homes=s.cities.filter(c=>c.owner===camp.winner).map(c=>({c,route:findCampaignRoute(s,camp.nodeId,c.id,camp.winner)})).filter(x=>x.route).sort((a,b)=>a.route.length-b.route.length||a.c.id.localeCompare(b.c.id));
  const home=homes.find(x=>x.c.id===carrier.a.homeCity)||homes[0];
  if(home){
   if(camp.talentRoll<banditTalentChance(camp)){const nearby=s.cities.filter(c=>s.roads.some(([a,b])=>a===camp.nodeId&&b===c.id||b===camp.nodeId&&a===c.id));const free=s.campaign.domestic.people.filter(p=>p.status==='FREE'&&!p.travel&&nearby.some(c=>c.id===p.cityId));const chosen=free[Math.floor(banditRandom(s)*free.length)];if(chosen&&welcomeBanditTalent(s,chosen.id,camp.winner,home.c.id,camp.name))receipt.talentId=chosen.id;}
   for(const a of new Set(survivors.map(x=>x.a))){const route=findCampaignRoute(s,a.location,home.c.id,a.faction);if(route){a.route=route;a.target=route.length?home.c.id:null;a.task='携获返城';}}
  }
  appendActivityNode(s,{sourceId:'bandit-loot:'+r.id,category:'battle',phase:'bandit-loot',faction:camp.winner,officerId:carrier.u.id,cityId:camp.nodeId,text:`攻破${camp.name}，缴获${receipt.gold}金、${receipt.grain}粮，随军带回城内。`,result:{banditLoot:receipt}});
 }
 camp.receipt=receipt;camp.gold=0;camp.grain=0;camp.units=[];r.report.banditLoot=structuredClone(receipt);s.armies=s.armies.filter(a=>a!==defender);
}
