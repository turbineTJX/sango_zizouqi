import {battleWounded} from './combat-rules.mjs';

// A planned departure still leaves the army in town until it starts travelling.
function stationedArmyCounts(s,city){
 const counts=[];
 for(const army of s.armies){
  if(army.location!==city.id||army.faction!==city.owner||army.travel||army.disbanded)continue;
  const battle=s.campaign.battles.find(b=>!b.settled&&b.armyIds.includes(army.id));
  if(battle&&(battle.kind!=='siege'||battle.cityId!==city.id||battle.battle.sides[1-battle.attackSide].faction!==army.faction))continue;
  const combatants=battle?.battle.sides.flatMap(side=>side.units).filter(u=>u.armyId===army.id);
  const row={id:army.id,troops:0,wounded:0,units:0};
  for(const unit of army.units){
   const live=combatants?.find(u=>u.id===unit.id);
   if(live?.retreatDispatched)continue;
   row.troops+=live?.hp??unit.troops;
   row.wounded+=(unit.wounded||0)+(live?battleWounded(live):0);
   row.units++;
  }
  if(row.units)counts.push(row);
 }
 return counts;
}

function militaryTotals(city,armies){
 let troops=0,wounded=city.wounded||0,units=city.units.length;
 for(const unit of city.units){troops+=unit.troops;wounded+=unit.wounded||0;}
 for(const army of armies){troops+=army.troops;wounded+=army.wounded;units+=army.units;}
 return {troops,wounded,units};
}

export function cityMilitary(s,city){
 return militaryTotals(city,city.observedArmies??stationedArmyCounts(s,city));
}

export function reportedCityMilitary(city){
 return militaryTotals(city,city.observedArmies);
}

export function cityReportData(s,city){
 return {...city,units:city.units.filter(u=>!u.mission),observedArmies:stationedArmyCounts(s,city)};
}
