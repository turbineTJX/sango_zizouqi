import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {productiveBuildingLevel} from './metropolitan-areas.mjs';

// Wounds travel with troops only while outside a friendly city. Admission is
// a transfer of real people, never healing or recruitment, and is idempotent.
export function admitCityWounded(c,units,admissions){
 let received=0;
 for(const u of units){if(u.wounded&&admissions)admissions.set(u,u.wounded);received+=u.wounded||0;u.wounded=0;}
 c.wounded=(c.wounded||0)+received;return received;
}
export function receiveResidentWounded(s,admissions){
 for(const c of s.cities){
  admitCityWounded(c,c.units,admissions);
  for(const a of s.armies)if(!a.disbanded&&!a.travel&&a.location===c.id&&a.faction===c.owner&&!s.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(a.id)))admitCityWounded(c,a.units,admissions);
  for(const o of s.campaign.idle)if(o.location===c.id&&!o.destination&&!o.retreating&&!o.unit.mission&&o.faction===c.owner)admitCityWounded(c,[o.unit],admissions);
 }
}
export function cityWoundedRecovery(c,s){
 const r=ECONOMY_RULES.wounded;
 return Math.floor(r.treatmentPlaces*(r.basePerPlace+productiveBuildingLevel(s,c,'barracks')*r.perBarracks+productiveBuildingLevel(s,c,'clinic')*r.perClinic));
}
export function recoverCityWounded(c,limit){
 const n=Math.max(0,Math.floor(Math.min(c.wounded||0,limit,ECONOMY_RULES.capacity.manpowerMax-c.manpower)));
 c.wounded=(c.wounded||0)-n;c.manpower+=n;return n;
}
