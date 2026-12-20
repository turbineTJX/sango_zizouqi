// Civil appointments depend on residence, not on whether a unit is prepared.
// Return references to the authoritative unit: never duplicate an officer into idle.
export function residentArmy(s,a){
 if(a.disbanded||a.travel||a.route.length||!s.cities.some(c=>c.id===a.location&&c.owner===a.faction))return false;
 const battle=s.campaign.battles.find(r=>!r.settled&&r.armyIds.includes(a.id));
 return !battle||battle.kind==='siege'&&battle.cityId===a.location&&battle.battle.sides[1-battle.attackSide].faction===a.faction;
}
export function queuedMarchArmy(s,order){
 const army=s.armies.find(a=>a.id===order.armyId);
 if(!army||army.faction!==order.faction||army.location!==order.cityId||!residentArmy(s,army))return null;
 const ids=new Set(order.officerIds);
 return ids.size===order.officerIds.length&&ids.size===army.units.length&&army.units.every(u=>ids.has(u.id))?army:null;
}
export function residentOfficer(s,id){
 for(const c of s.cities){const unit=c.units.find(u=>u.id===id);if(!unit)continue;if(!unit.mission)return {unit,faction:c.owner,location:c.id,destination:null,cityUnit:true};break;}
 const idle=s.campaign.idle.find(o=>o.unit.id===id&&!o.destination&&!o.retreating&&!o.unit.mission);
 if(idle&&s.cities.some(c=>c.id===idle.location&&c.owner===idle.faction))return idle;
 const army=s.armies.find(a=>a.units.some(u=>u.id===id)&&residentArmy(s,a));
 return army?{unit:army.units.find(u=>u.id===id),faction:army.faction,location:army.location,destination:null,army}:undefined;
}
export function cityPersonnel(s,cityId){
 const city=s.cities.find(c=>c.id===cityId);if(!city)return [];
 return [...city.units.filter(unit=>!unit.mission).map(unit=>({unit,faction:city.owner,location:cityId,destination:null,cityUnit:true})),...s.campaign.idle.filter(o=>o.location===cityId&&o.faction===city.owner&&!o.destination&&!o.retreating&&!o.unit.mission),
  ...s.armies.filter(a=>a.location===cityId&&residentArmy(s,a)).flatMap(army=>army.units.map(unit=>({unit,faction:army.faction,location:cityId,destination:null,army})))];
}

export const missionUnits=s=>[...s.cities.flatMap(c=>c.units),...s.campaign.idle.map(o=>o.unit),...s.armies.flatMap(a=>a.units)].filter(u=>u.mission);
export const missionOfficer=(s,id)=>{const unit=missionUnits(s).find(u=>u.id===id);return unit?{unit,faction:unit.mission.faction,location:unit.mission.homeCity,cityUnit:s.cities.some(c=>c.units.includes(unit))}:null;};
