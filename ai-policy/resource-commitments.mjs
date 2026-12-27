import {armySupplyCapacity} from '../army-supply.mjs';
import {isAIControlled} from '../player-faction.mjs';
import {diplomaticAssetReserve} from '../diplomacy-relations.mjs';

// A request can name another faction's officers from an old sighting. Only
// a signed clause owns the departure. Once formed, the army owns its load.
export function* pendingAidDeployments(s,excludeDiplomacyId=null){
 for(const contract of s.campaign.diplomacy?.contracts||[]){
  if(contract.status!=='signed'||contract.id===excludeDiplomacyId)continue;
  for(const clause of contract.clauses)if(clause.kind==='deploy'&&clause.status==='waiting'&&!clause.armyId)yield {contract,clause};
 }
}

// One projection of real commitments, never a second mutable treasury.
// Requirements are floors for preparation, not bills; only concrete reserved
// loads and promised cargo appear here. Child orders share their parent load.
export function resourceCommitments(s,cityId,key,{excludeDiplomacyId=null,cargoOnly=false}={}){
 const rows=[],plans=(s.campaign.ai?.plans||[]).filter(p=>!['complete','cancelled'].includes(p.phase));
 const orders=s.campaign.domestic?.orders||[],city=s.cities.find(c=>c.id===cityId);
 const add=(kind,owner,amount)=>{if(amount)rows.push({kind,owner,cityId,key,amount});};
 const load=(ids,troops={})=>armySupplyCapacity((city?.units||[]).filter(u=>ids.includes(u.id)).map(u=>({...u,troops:troops[u.id]??u.troops})));
 for(const q of orders)if(q.kind==='transfer'&&q.cityId===cityId&&isAIControlled(s,q.faction))add('cargo',q,q.cargo?.[key]||0);
 add('diplomatic-cargo',null,diplomaticAssetReserve(s,city?.owner,key,cityId,excludeDiplomacyId));
 if(key!=='grain'||cargoOnly)return rows;
 for(const p of plans)add('capture',p,p.reserves[cityId]||0);
 for(const q of orders)if(q.kind==='expedition'&&q.cityId===cityId&&!plans.some(p=>p.reserves[cityId]&&q.officerIds.some(id=>p.officerIds.includes(id))))add('expedition',q,load(q.officerIds,q.troops));
 for(const {contract,clause} of pendingAidDeployments(s,excludeDiplomacyId)){
  if(clause.cityId===cityId)add('diplomatic-deploy',contract,load(clause.officerIds));
 }
 return rows;
}
