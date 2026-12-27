import {cityForce} from './city-units.mjs';
import {cityIntelligence,intelligenceWorld} from './strategic-vision.mjs';
import {gateDurability} from './building-durability.mjs';
import {trainingRate} from './troop-training.mjs';
import {canTrain} from './domestic-state.mjs';
import {troopTypes} from './troop-equipment.mjs';
import {factionsHostile} from './diplomacy-relations.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {MOVEMENT_RULES} from './data/design/movement-rules.mjs';
import {STRATEGIC_PLANNING_RULES as PLANNING} from './data/design/strategic-planning-rules.mjs';
import {MIN_UNIT_TROOPS,troopAllocationLimit} from './troop-allocation.mjs';

// A bounded prior for unobserved resident officers, not an inspection of their
// actual whereabouts, jobs or later orders. Only dated city observations enter.
export function estimatedEmergencyDefense(c,view){
 if(c.owner==='neutral'||!Number.isFinite(c.gold)||!Number.isFinite(c.manpower))return {men:0,power:0};
 const rates=troopTypes().filter(type=>canTrain(c,type)).map(type=>trainingRate(type,c)).filter(rate=>rate>0);
 if(!rates.length)return {men:0,power:0};
 const prior=Math.floor(Math.min(ECONOMY_RULES.ai.cityTroopTarget,Math.max(0,c.manpower-(c.domestic?.reserved||0)),Math.max(0,c.gold)/Math.min(...rates)));
 // A report may show several depleted regiments. Spend one shared budget
 // in report order, without looking up the defender's idle officers or jobs.
 const selected=[],targets={};
 let observed=0;
 for(const u of c.units||[]){
  if(selected.length===10)break;
  if(u.mission||u.scouting||u.troops>=ECONOMY_RULES.ai.cityTroopTarget)continue;
  const n=Math.min(ECONOMY_RULES.ai.cityTroopTarget,troopAllocationLimit(view,c,u,targets,selected));
  if(n<MIN_UNIT_TROOPS||n<=u.troops)continue;
  targets[u.id]=n;selected.push(u);observed+=n-u.troops;
 }
 const men=Math.max(prior,observed);
 // An open breach makes it harder for a second wave of new recruits to
 // hold. Bound the discount to one regiment even if many cadres are seen.
 const gate=gateDurability(c),breach=1-Math.min(1,gate.hp/Math.max(1,gate.maxHp));
 const effective=men-breach*Math.min(prior,(men-prior)*.7);
 return men<MIN_UNIT_TROOPS?{men:0,power:0}:{men,power:effective*PLANNING.opposition.emergencyPowerPerMan};
}
export function observedCityDefense(view,c,power,{emergency=true}={}){
 if(c.gold===null||(c.observedOwner&&c.observedOwner!==c.owner))return {field:MOVEMENT_RULES.vision.unknownDefense,emergencyMen:0,emergencyPower:0,walls:0,total:MOVEMENT_RULES.vision.unknownDefense};
 const remembered=rememberedGarrison(view,c).reduce((n,r)=>n+(r.army?power(view,r.army):r.troops),0);
 const local=power(view,cityForce(c))+view.armies.filter(a=>a.faction===c.owner&&!a.travel&&a.location===c.id&&!a.disbanded).reduce((n,a)=>n+power(view,a),0)+(c.garrison||0)+remembered;
 const muster=emergency?estimatedEmergencyDefense(c,view):{men:0,power:0};
 const walls=local+muster.power>0?gateDurability(c).hp/6:0;
 return {field:local,emergencyMen:muster.men,emergencyPower:muster.power,walls,total:local+muster.power+walls};
}
export function rememberedGarrison(view,c){
 if(!c.observedArmies?.length||c.observedOwner&&c.observedOwner!==c.owner)return [];
 const {day,vision,playerFaction}=view.campaign,record=vision?.factions[playerFaction];
 const date=record?.cities[c.id]?.day;
 if(!Number.isInteger(date)||date>day)return [];
 const stationed=[];
 for(const row of c.observedArmies){
  // Visible columns are already evaluated at their current position.
  if(view.armies.some(a=>a.id===row.id))continue;
  const report=record.armies[row.id],recent=report?.day>=date&&report.day<=day&&report.receivedDay<=day;
  const a=recent?report.data:null;
  if(a&&(a.disbanded||a.faction!==c.owner||a.travel||a.location!==c.id))continue;
  const latest=a?report.day:date;
  // A later city sighting can outlive the bounded army-detail archive.
  // Without finer ordering, equal-date aggregate reports get one stable home.
  const elsewhere=Object.values(record.cities).some(other=>other.data&&other.data.id!==c.id&&other.day<=day&&
   (other.day>latest||!a&&other.day===latest&&other.data.id<c.id)&&other.data.observedArmies?.some(r=>r.id===row.id));
  if(!elsewhere)stationed.push({army:a,troops:row.troops});
 }
 return stationed;
}
// A city can be relieved during the approach AND the ensuing battle. Observed
// approaching armies count in full; possible departures retain home defenders.
export function assessStrategicOpposition(s,{faction,target,approachDays,siegeDays,power,arrivalDays}){
 const view=intelligenceWorld(s,faction),c=view.cities.find(c=>c.id===target.id),rules=PLANNING.opposition;
 const local=observedCityDefense(view,c,power),window=approachDays+Math.min(rules.maxBattleDays,Math.max(rules.minimumBattleDays,siegeDays));
 const potential=[];
 // Do not build a full garrison and rank commanders for depots that cannot
 // participate. Keep the same field-before-city order for eligible forces.
 const depots=view.cities.filter(t=>t.id!==target.id&&t.owner!==faction&&t.owner!=='neutral'
  &&(c.owner==='neutral'||t.owner===c.owner)&&t.units.some(u=>u.troops>0));
 for(const a of [...view.armies.filter(a=>!a.disbanded),...depots.map(cityForce)]){
  if(a.faction===faction||a.faction==='neutral'||!a.units.some(u=>u.troops>0))continue;
  if(view.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(a.id)))continue;
  const defender=a.faction===c.owner,contesting=c.owner==='neutral'&&factionsHostile(s,a.faction,faction);
  if(!defender&&!contesting)continue;
  const present=!a.travel&&a.location===target.id;
  if(defender&&present)continue; // Included in the local garrison.
  const eta=present?0:arrivalDays(view,a,target.id)+(a.cityForce?rules.cityResponseDays:0);
  const deadline=contesting?approachDays+rules.neutralContestDays:window;
  if(!Number.isFinite(eta)||eta>deadline)continue;
  const incoming=!!a.travel&&a.travel.to===target.id;
  const share=present||incoming?1:a.cityForce?rules.citySupportShare:rules.fieldSupportShare;
  const strength=power(view,a)*share;if(strength<=0)continue;
  const row={id:a.id,faction:a.faction,eta,power:strength,kind:incoming?'approaching':a.cityForce?'city':'field'};
  potential.push(row);
 }
 // An undefended city changes hands on contact. Only a force which can
 // already be there can open a battle and give later relief time to join.
 const arrived=new Set(potential.filter(r=>r.eta<=approachDays).map(r=>r.faction));
 const opensBattle=local.total>0||arrived.size>0;
 const rows=[],contenders={};
 if(opensBattle)for(const row of potential){
  if(c.owner==='neutral'&&local.total===0&&!arrived.has(row.faction))continue;
  if(row.faction===c.owner)rows.push(row);else (contenders[row.faction]??=[]).push(row);
 }
 const reinforcementPower=rows.reduce((n,r)=>n+r.power,0);
 const contest=Object.entries(contenders).map(([faction,rows])=>({faction,rows,power:rows.reduce((n,r)=>n+r.power,0)})).sort((a,b)=>b.power-a.power||a.faction.localeCompare(b.faction))[0];
 const contestingPower=contest?.power||0,wallPower=local.walls||((reinforcementPower+contestingPower)>0?gateDurability(c).hp/6:0);
 const intel=cityIntelligence(s,target.id,faction),age=intel.day===null?rules.maxStaleMargin:Math.min(rules.maxStaleMargin,Math.max(0,s.campaign.day-intel.day-PLANNING.recovery.freshIntelligenceDays)*rules.staleMarginPerDay);
 const base=local.field+local.emergencyPower+wallPower+reinforcementPower+contestingPower;
 const lateArrivals=potential.filter(r=>r.eta>approachDays&&r.eta<=approachDays+rules.minimumBattleDays&&!rows.includes(r)&&!contest?.rows.includes(r));
 return {...local,walls:wallPower,reinforcementPower,contestingPower,reinforcements:rows,contenders:contest?.rows||[],lateArrivals,window:opensBattle?window:approachDays,staleMargin:age,total:base*(1+age)};
}
