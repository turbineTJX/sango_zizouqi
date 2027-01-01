import {preparePostbattleAppointments} from './postbattle-appointments.mjs';
import {settleBanditBattle} from './bandits.mjs';
import {treasureCaptureCandidates,settleBattleTreasures} from './treasures.mjs';
import {battleVisible} from './strategic-vision.mjs';
import {rationStrength,baggagePortion} from './army-supply.mjs';
import {dispatchWithdrawn,nearestRetreat,diplomaticRetreat} from './strategic-retreat.mjs';
import {playerFaction} from './player-faction.mjs';
import {isMainCity,factionHasMainCity} from './city-classification.mjs';
import {settleCourt} from './succession.mjs';
import {resolveOfficerLoss,removeOfficer,sendOfficerHome,roadEdgeForArmy,displaceCityOfficers,cityCaptureContext} from './officer-fates.mjs';
import {settleCapturedWounded,battleWoundCustody,woundPoolFaction} from './battle-aftermath.mjs';
import {receiveResidentWounded} from './city-wounded.mjs';
import {roadCost} from './strategic-movement.mjs';
import {FACTIONS,log} from './engine.mjs';
import {armyTroops} from './troop-capacity.mjs';
import {battleWounded} from './combat-rules.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {battleMerit,battleMeritResult} from './progression.mjs';
import {settleOfficerMerit} from './campaign-merit.mjs';
import {recordCampaignFrame} from './campaign-recording.mjs';
import {DURABLE_BUILDINGS} from './building-condition.mjs';
import {reconcileDomestic,cancelDomestic,emit} from './domestic-appointments.mjs';
import {completeBattleBuildingWork,recordBattleCapture} from './domestic.mjs';
import {refreshTalentDemand} from './talent-core.mjs';
import {noteTalentCityCapture,processTalentDefeats} from './talent-lifecycle.mjs';
import {appendActivityNode} from './activity-nodes.mjs';
import {settleWarDamage,warDamageText} from './war-recovery.mjs';
import {writeBattleBuildingDamage} from './building-durability.mjs';
import {settleCityCaptureResources} from './city-resources.mjs';
import {campaignArmy,activeBattles,armyBattle,roadLength,syncResources} from './campaign-state.mjs';
import {campaignBattleSide} from './campaign-battlefield.mjs';
import {consolidateCityArmies,normalizeArmy} from './campaign-armies.mjs';
import {mapNode as city} from './road-network.mjs';

// A campaign battle has one settlement path, including negotiated ceasefires.
function returnArmy(s,a,r,lost){
  a.cooldownDay=s.campaign.day+2;
  // An intermediate post must not absorb a column that still has orders.
  // Travel progress and waypoints stay on the live army throughout combat.
  if(!lost&&a.route.length){
    a.task=r.armies.find(original=>original.id===a.id).task;
    return;
  }
  delete a.banditTarget;a.route=[];a.target=null;a.task=lost?'撤退':'整队';
  if(!lost)return;
  delete a.defense;
  const best=nearestRetreat(s,a.faction,a.location,roadEdgeForArmy(s,a));
  if(best){
   const {path}=best;a.location=path.location;a.route=path.route;a.target=a.route.length?best.id:null;
   a.travel=path.route.length&&path.progress>0?{from:path.location,to:path.route[0],road:'main',progress:roadLength(s,path.location,path.route[0])*path.progress/roadCost(s,path.location,path.route[0])}:null;
  }

}
function splitRetreatingArmy(s,a){
  if(a.units.filter(u=>u.troops>0).length<=10||!a.route.length&&!a.travel)return;
  const live=a.units.filter(u=>u.troops>0),followers=a.units.filter(u=>u.troops===0);
  const groups=[];for(let i=0;i<live.length;i+=10)groups.push(live.slice(i,i+10));
  const leaderGroup=groups.findIndex(units=>units.some(u=>u.id===a.leader));if(leaderGroup>0)groups.unshift(groups.splice(leaderGroup,1)[0]);
  groups[0].push(...followers);
  let weight=rationStrength(a.units);
  const baggage={supply:a.supply,supplyCapacity:a.supplyCapacity,fullSupplyCapacity:a.fullSupplyCapacity};
  for(const [i,units] of groups.entries()){
    const partWeight=rationStrength(units),part=baggagePortion(baggage,partWeight,weight);
    const group=i?{...structuredClone(a),id:`a${s.nextId++}`,name:`${units[0].name}撤退军`}:a;
    group.units=units;Object.assign(group,part);
    if(part.fullSupplyCapacity!==undefined){
      baggage.fullSupplyCapacity-=part.fullSupplyCapacity;
      if(part.fullSupplyCapacity)group.marchMode='light';
      else{group.marchMode='normal';delete group.fullSupplyCapacity;}
    }
    weight-=partWeight;baggage.supplyCapacity-=part.supplyCapacity;baggage.supply-=part.supply;
    normalizeArmy(group);if(i)s.armies.push(group);
  }
}
export function recordOccupation(s,c,previous,eventId,armies,resources){
 const from=FACTIONS[previous]?.name||'中立',owner=FACTIONS[c.owner].name;
 const leader=armies.find(a=>a.faction===c.owner)?.leader;
 if(s.campaign.revolts&&isMainCity(c)&&OFFICER_BY_ID[leader])s.campaign.revolts.commands[c.id]={day:s.campaign.day,leader,faction:c.owner,neutral:previous==='neutral'};
 const amounts=r=>`${r.gold}金、${r.grain}粮、${r.manpower}预备兵`;
 for(const faction of new Set([previous,c.owner]))if(faction&&faction!=='neutral'){
  const members=armies.filter(a=>a.faction===faction),officerId=OFFICER_BY_ID[members[0]?.leader]?members[0].leader:null;
  const captured=faction===c.owner;
  const transfer=captured?`${owner}军占领${c.name}（原属${from}），接收`:`${from}军失守${c.name}，${owner}军接收`;
  const text=`${transfer}${amounts(resources.retained)}。散失${amounts(resources.lost)}。`+(warDamageText(c)?`战后待办。${warDamageText(c)}。`:'');
  appendActivityNode(s,{sourceId:`occupation:${eventId}:${faction}`,category:'occupation',phase:captured?'captured':'lost',faction,officerId,officerIds:members.flatMap(a=>a.units.filter(u=>OFFICER_BY_ID[u.id]).map(u=>u.id)),cityId:c.id,text,result:{previous,owner:c.owner,resources}});
 }
}
export function settleEncounter(s,r){
  if(r.settled||!r.battle.result)return;
  const woundSources=new Map(),admissions=new Map();
  const treasureCandidates=treasureCaptureCandidates(s,r.battle);
  dispatchWithdrawn(s,r);
  const b=r.battle,stats=b.sides.map(side=>({faction:side.faction,initial:0,remaining:0,wounded:0,killed:0,escaped:0})),growth=[];
  for(let side=0;side<2;side++)for(const u of b.sides[side].units){const st=stats[side],wounded=battleWounded(u),escaped=u.battleDeserted||0;st.initial+=u.initial;st.remaining+=u.hp;st.wounded+=wounded;st.escaped+=escaped;st.killed+=u.initial-u.hp-wounded-escaped;
    if(u.retreatDispatched){
      const source=[...s.armies.flatMap(a=>a.units),...s.cities.flatMap(c=>c.units),...s.campaign.idle.map(o=>o.unit),...s.campaign.domestic.people.map(p=>p.unit)].find(v=>v?.id===u.id);
      if(source&&(u.participated||battleMerit(u,false).score>0)){const merit=battleMeritResult(u,b),g=settleOfficerMerit(s,source,{sourceId:`battle:${r.id}`,amount:merit.net,faction:b.sides[side].faction,cityId:r.cityId,category:'battle',reason:'战果结算'});growth.push({id:u.id,side,name:u.name,...merit,...g});}continue;
    }
    const a=campaignArmy(s,u.armyId),source=a?.units.find(x=>x.id===u.id);if(u.retreatDispatched||!source||a.disbanded)continue;
    woundSources.set(u.id,source);
    source.troops=u.hp;source.wounded+=wounded;
    if(OFFICER_BY_ID[u.id]&&(u.participated||battleMerit(u,false).score>0)){const merit=battleMeritResult(u,b),g=settleOfficerMerit(s,source,{sourceId:`battle:${r.id}`,amount:merit.net,faction:b.sides[side].faction,cityId:r.cityId,category:'battle',reason:'战果结算'});growth.push({id:u.id,side,name:u.name,...merit,...g});}
  }
  const woundedCapture=settleCapturedWounded(s,r);
  const captured=(r.kind==='siege'||r.postBattle===true)&&b.result.winner===r.attackSide&&factionHasMainCity(s,r.armies[0].faction);
  const buildingChanges=writeBattleBuildingDamage(s,b,captured?city(s,r.cityId):null);
  const warDamage=settleWarDamage(s,r,buildingChanges,captured);
  completeBattleBuildingWork(s,[...new Set([...(b.siege?.gate?[b.siege.gate]:[]),...b.buildings].map(a=>a.source?.cityId).filter(Boolean))]);
  if(r.kind==='siege'||r.postBattle){
    const c=city(s,r.cityId);
    c.garrison=b.sides.flatMap(x=>x.units).filter(u=>u.armyId===`city:${c.id}`).reduce((n,u)=>n+u.hp,0);
    if(captured){const previous=c.owner,resources=settleCityCaptureResources(c);c.owner=r.armies[0].faction;recordOccupation(s,c,previous,r.id,r.armies,resources);noteTalentCityCapture(s,previous,c.owner,r.id);displaceCityOfficers(s,c.id,previous,r.id);c.garrison=0;c.governor=null;reconcileDomestic(s);refreshTalentDemand(s);}
  }
  // Detailed losses go to the city administration. The shared battle
  // record only identifies the affected sites.
  for(const cityId of warDamage){
   const c=city(s,cityId),lost=buildingChanges.filter(a=>a.cityId===cityId&&(a.levelLost||a.fallDamage))
    .map(a=>DURABLE_BUILDINGS[a.key].name+(a.fallDamage?'在破城时损失'+a.fallDamage+'耐久':'')+(a.levelLost?'降一级，需另行扩建':''));
   const occupation=captured&&cityId===r.cityId;
   if(!lost.length&&occupation)continue;
   emit(s,{cityId},'event',c.name+'战后待办。'+(lost.length?lost.join('、')+'。':'')+(occupation?'':warDamageText(c)+'。'));
  }
  for(const id of r.armyIds){const a=campaignArmy(s,id);if(!a||a.disbanded||a.banditCampId)continue;const side=campaignBattleSide(s,r,a);const lost=b.result.winner!==side&&(b.result.winner!==null||side===r.attackSide);if(!r.diplomaticCeasefire)a.morale=Math.max(25,Math.min(100,a.morale+(lost?-18:8)));returnArmy(s,a,r,lost);}
  r.settled=true;r.awaiting=false;r.endedDay=s.campaign.day;r.report={...(b.shieldReceipts?{shieldReceipts:b.shieldReceipts}:{}),winner:b.result.winner,reason:b.result.reason,stats,growth,buildings:buildingChanges,warDamage,woundedCapture};
  if(woundedCapture.poolCityId){const c=city(s,woundedCapture.poolCityId);woundedCapture.poolFaction=c.owner;c.wounded+=woundedCapture.received;}
  receiveResidentWounded(s,admissions);
  if(r.banditCampId)settleBanditBattle(s,r);
  if(!r.diplomaticCeasefire)for(let side=0;side<2;side++)for(const u of b.sides[side].units){if(u.status!=='defeated'||u.hp>0)continue;const a=campaignArmy(s,u.armyId),source=a?.units.find(x=>x.id===u.id);if(u.retreatDispatched||!source||a.disbanded)continue;const context=r.kind==='siege'?(b.result.winner===r.attackSide&&side!==r.attackSide?cityCaptureContext(s,a.faction):'siege'):'field';resolveOfficerLoss(s,{unit:source,faction:a.faction,location:a.location,enemy:b.result.winner!==null&&b.result.winner!==side?b.sides[b.result.winner].faction:null,eventId:r.id+':'+u.id,edge:roadEdgeForArmy(s,a),reason:'部队全歼',survivingArmy:a,context});}
  // Previously escaped followers did not fight again, so do not roll their fate
  // a second time. If their escort is now gone, they leave from its actual position.
  for(const a of s.armies.filter(a=>r.armyIds.includes(a.id)&&!a.disbanded&&!armyTroops(a))){
   for(const u of [...a.units]){removeOfficer(s,u.id);sendOfficerHome(s,u,a.faction,a.location,{edge:roadEdgeForArmy(s,a),reason:'军团失去作战部队，脱身返城'});}
  }
  s.armies=s.armies.filter(a=>a.units.length||a.disbanded);
  r.report.appointments=[];
  for(const a of [...s.armies].filter(a=>r.armyIds.includes(a.id)&&!a.disbanded))splitRetreatingArmy(s,a);
  for(const a of s.armies.filter(a=>a.disbanded&&r.armyIds.includes(a.id)))s.campaign.idle.push(...(a.returningOfficers||[]));
  s.armies=s.armies.filter(a=>!a.disbanded||!r.armyIds.includes(a.id));if(b.result.winner!==null&&b.sides[b.result.winner].faction===playerFaction(s)){s.victories++;s.fame+=30;}
  if(s.campaign.focusId===r.id){s.campaign.focusId=null;s.battle=null;}
  if(battleVisible(s,r))s.campaign.lastNotice=`${r.name}结束：${b.result.reason}。战果已回写，军团就地整队或沿路撤退。`;
  log(s,`第 ${s.campaign.day} 天：${s.campaign.lastNotice}`,'war');
  r.report.treasures=r.diplomaticCeasefire?[]:settleBattleTreasures(s,r,treasureCandidates);
  processTalentDefeats(s,cancelDomestic);
  const {totals,byFaction}=battleWoundCustody(r,(u,faction)=>{
   if(u.retreatDispatched)return factionHasMainCity(s,faction)?battleWounded(u):0;
   const source=woundSources.get(u.id);
   return (admissions.get(source)||0)+(source?.wounded||0);
  });
  stats.forEach((st,i)=>st.retainedWounded=totals[i]);
  const poolFaction=woundPoolFaction(r);
  for(let side=0;side<2;side++)for(const faction of new Set([b.sides[side].faction,...(poolFaction&&b.result.winner===side?[poolFaction]:[]),...r.armies.filter(a=>b.sides[side].units.some(u=>u.armyId===a.id)).map(a=>a.faction)])){
   const units=b.sides[side].units.filter(u=>(r.armies.find(a=>a.id===u.armyId)?.faction||b.sides[side].faction)===faction),leader=r.armies.find(a=>a.faction===faction)?.leader||units.find(u=>!u.cityGuard)?.id||null;
   if(!units.length&&!(poolFaction===faction&&side===b.result.winner&&woundedCapture.received))continue;const st={faction,initial:0,remaining:0,wounded:0,killed:0,escaped:0};for(const u of units){const wounded=battleWounded(u),escaped=u.battleDeserted||0;st.initial+=u.initial;st.remaining+=u.hp;st.wounded+=wounded;st.escaped+=escaped;st.killed+=u.initial-u.hp-wounded-escaped;}
   st.retainedWounded=byFaction.get(faction)||0;
   const received=woundedCapture.poolCityId?(b.result.winner===side&&faction===poolFaction?woundedCapture.received:0)
    :woundedCapture.transfers.filter(t=>units.some(u=>u.id===t.to)).reduce((n,t)=>n+t.amount,0);
   appendActivityNode(s,{sourceId:`battle:${r.id}:${faction}`,category:'battle',phase:'settled',faction,officerId:OFFICER_BY_ID[leader]?leader:null,officerIds:units.filter(u=>OFFICER_BY_ID[u.id]).map(u=>u.id),cityId:r.cityId,text:`${r.name}结束：${b.result.winner===null?'双方收兵':b.result.winner===side?'本方获胜':'本方败退'}（${b.result.reason==='撤退'&&b.result.winner!==null?(b.result.winner===side?'敌方撤退':'本方撤退'):b.result.reason}）。本方余兵${st.remaining}，收回伤兵${st.retainedWounded}，阵亡${st.killed}。${received?`其中接收敌方伤兵${received}人，待休养恢复。`:""}`,result:{battleId:r.id,winner:b.result.winner===null?null:b.result.winner===side?faction:b.sides[b.result.winner].faction,stats:st}});
  }
  settleCourt(s);
  preparePostbattleAppointments(s,b,r.armyIds,r.armies);consolidateCityArmies(s);reconcileDomestic(s);syncResources(s);
  if(!r.diplomaticCeasefire)recordBattleCapture(s,city(s,r.cityId),b);
  recordCampaignFrame(r);
}
export function settleDiplomaticCeasefire(s,a,b){
 for(const r of activeBattles(s).filter(r=>r.armies.some(x=>x.faction===a&&r.armies.some(y=>y.faction===b&&campaignBattleSide(s,r,x)!==campaignBattleSide(s,r,y))))){r.diplomaticCeasefire=true;r.battle.result={winner:null,reason:'停战退兵'};settleEncounter(s,r);}
 for(const x of s.armies.filter(x=>[a,b].includes(x.faction)&&!armyBattle(s,x.id))){const owner=city(s,x.target||x.location)?.owner;if(owner!==a&&owner!==b||owner===x.faction)continue;const best=diplomaticRetreat(s,x.faction,x.location,roadEdgeForArmy(s,x),[a,b]);if(best){delete x.banditTarget;x.location=best.path.location;x.route=best.path.route;x.target=x.route.length?best.id:null;x.travel=best.path.progress>0&&x.route.length?{from:x.location,to:x.route[0],road:'main',progress:roadLength(s,x.location,x.route[0])*best.path.progress/roadCost(s,x.location,x.route[0])}:null;x.task='停战退兵';x.diplomaticWithdrawal={from:a,to:b,route:[...x.route]};}}
}
