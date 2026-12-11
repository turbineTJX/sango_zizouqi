// City troops are individual prepared units, not standing map armies.
import {armySupplyCapacity} from './army-supply.mjs';
export const preparedUnits=s=>s.cities.flatMap(c=>c.units);
export function cityUnitRows(s){return s.cities.flatMap(c=>c.units.map(unit=>({unit,faction:unit.mission?.faction||c.owner,location:unit.mission?.location||c.id,destination:null,cityUnit:true})));}
// A formation assembled at this city inherits its hunger and loads local grain.
export function cityForce(c,{units=c.units.filter(u=>!u.mission),leader,advisor}={}){
 const capacity=armySupplyCapacity(units);
 return {id:`city-force:${c.id}`,cityForce:true,task:'驻城',name:`${c.name}城内部队`,faction:c.owner,location:c.id,homeCity:c.id,units,leader:leader??[...units].sort((a,b)=>b.leadership-a.leadership)[0]?.id,advisor:advisor??[...units].sort((a,b)=>b.intellect-a.intellect)[0]?.id,morale:80,tactic:'balanced',route:[],target:null,travel:null,supply:Math.min(c.grain,capacity),supplyCapacity:capacity,hunger:c.hunger,supplyIn:0,supplyLine:null,cooldownDay:0,stationary:c.kind&&c.kind!=='city'};
}
export function cityForces(s){return s.cities.filter(c=>c.units.length).map(c=>cityForce(c));}

// City services and expedition preparation; field reorganization uses canRallyAt.
export function canFormArmyAt(s,id,faction){
 const c=s.cities.find(c=>c.id===id);
 return !!c&&c.kind!=='junction'&&c.owner===faction&&!s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===id);
}
