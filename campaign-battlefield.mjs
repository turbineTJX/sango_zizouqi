import {isPlayerControlled} from './player-faction.mjs';
import {chosenRoad} from './strategic-movement.mjs';
import {factionsHostile} from './diplomacy-relations.mjs';
import {fieldBattleMapId} from './data/design/battle-maps.mjs';
import {mapNode as city} from './road-network.mjs';

export function campaignBattleTerrain(s,from,to,{siteId=null}={}){
 if(s.campaign.scenarioId){
  const site=city(s,siteId||(from===to?to:null)),places=[city(s,from),city(s,to)];
  if(site?.kind==='port')return 'river';
  if(site?.kind==='gate')return 'hill';
  // A battle on a road follows that road, including a land approach to a port.
  // Carrying ships, a nearby river or an endpoint's name cannot change it.
  const ground=siteId?null:chosenRoad(s,from,to)?.terrain;
  if(ground==='water')return 'river';
  if(ground==='mountain')return 'hill';
  if(places.some(c=>['南中','巴蜀'].includes(c?.province)))return 'forest';
  return 'land';
 }
 if([from,to].includes('baima'))return 'river';if([from,to].includes('jinyang'))return 'hill';if([from,to].includes('wan'))return 'forest';if([from,to].includes('runan'))return 'marsh';return 'land';
}
export function campaignBattleMapId(s,from,to,{siteId=null,terrain=campaignBattleTerrain(s,from,to,{siteId})}={}){
 const placeId=siteId||(from===to?to:null),site=placeId?city(s,placeId):null;
 const kind=!placeId&&s.campaign.scenarioId&&terrain==='river'?'water':site?.kind;
 return fieldBattleMapId(terrain,placeId||[from,to].sort().join(':'),kind);
}
// Coalition membership comes from a signed, specific military task. Original
// factions remain on strategic armies; the combat engine still has two sides.
export function supportsFaction(s,a,faction,enemy){const task=a.diplomaticTask;return !!task&&task.recipient===faction&&task.enemy===enemy&&task.untilDay>=s.campaign.day&&s.campaign.diplomacy.contracts.some(p=>p.id===task.contractId&&p.status==='signed')&&!factionsHostile(s,a.faction,faction);}
export function canCommandCampaignBattle(s,r){
  if(!r||r.settled||!isPlayerControlled(s,r.battle.sides[0].faction))return false;
  const [own,enemy]=r.battle.sides;
  if(r.kind==='siege'&&r.attackSide===1&&city(s,r.cityId)?.owner===own.faction)return true;
  return r.armies.some(a=>{
    if(!own.units.some(u=>u.armyId===a.id))return false;
    if(a.faction===own.faction)return true;
    // The army entered under these terms. A contract ending during combat
    // leaves its actual column in the coalition until this battle finishes.
    const task=a.diplomaticTask;
    return task?.recipient===own.faction&&task.enemy===enemy.faction&&task.untilDay>=r.startedDay&&
      s.campaign.diplomacy.contracts.some(contract=>contract.id===task.contractId&&Number.isInteger(contract.signedDay)&&
        contract.clauses.some(clause=>clause.id===task.clauseId&&clause.kind==='deploy'&&clause.armyId===a.id&&clause.from===a.faction&&clause.to===own.faction&&clause.enemy===enemy.faction));
  });
}
export function campaignBattleSide(s,r,a){const joined=r.battle.sides.findIndex(x=>x.units.some(u=>u.armyId===a.id));if(joined>=0)return joined;const exact=r.battle.sides.findIndex(x=>x.faction===a.faction);if(exact>=0)return exact;return r.battle.sides.findIndex((x,i)=>supportsFaction(s,a,x.faction,r.battle.sides[1-i].faction)||r.armies.some(ally=>r.battle.sides[i].units.some(u=>u.armyId===ally.id)&&supportsFaction(s,ally,a.faction,r.battle.sides[1-i].faction)));}
