import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';

// The receipt and the controlled fronts are separate. No campaign stock is
// adjusted in the natural windows.
export async function exercise({source,save}){
 const load=name=>import(pathToFileURL(join(source,name+'.mjs')));
 const {planningFront}=await load('tests/helpers/strategic-planning');
 const {initializeStrategicAI,manageStrategicEconomy,planStrategicAI,strategicCityBudget,factionStrategicProfile}=await load('strategic-ai');
 const {initializeVision}=await load('strategic-vision');
 const {drawFactionTemperament}=await load('strategic-temperament');
 const {advancePersonnel}=await load('personnel-movement');
 const {makeOfficer}=await load('engine');
 const {troopCapacity}=await load('troop-capacity');
 const {trainingCost}=await load('troop-training');
 const {gateDurability}=await load('building-durability');
 const {jointFormations}=await load('ai-policy/army-formations');
 const {MIN_UNIT_TROOPS}=await load('troop-allocation');
 const checks={};
 if(save){
  const {validateCampaign,serializeCampaign}=await load('strategic-campaign');
  const initial=validateCampaign(JSON.parse(await readFile(save,'utf8')));
  const state=serializeCampaign(initial);
  checks.receipt=initial.campaign.allAI&&state===serializeCampaign(validateCampaign(JSON.parse(state)));
 }
 function front(level,{troops=3000,stock=28000}={}){
  const {s,home:c,target,rear}=planningFront();
  c.units=c.units.map((u,i)=>({...makeOfficer(u.id,troops,i,level),homeCity:c.id}));
  Object.assign(c,{manpower:stock,gold:30000,grain:42000,granary:5});
  gateDurability(c).hp=gateDurability(c).maxHp;
  initializeVision(s);initializeStrategicAI(s);
  return {s,c,rear,target};
 }
 function muster(level,wounds=0){
  const {s,c}=front(level);
  c.units[0].wounded=wounds;
  const before=structuredClone(c),floor=strategicCityBudget(s,c);
  manageStrategicEconomy(s);
  const paid=c.units.reduce((n,u)=>n+trainingCost(u,u.troops-before.units.find(v=>v.id===u.id).troops,c),0);
  return {first:c.units[0].troops,added:c.drafted,admitted:c.wounded-before.wounded,attached:c.units[0].wounded,
   real:c.gold===before.gold-paid&&paid>0&&c.gold>=Math.max(before.gold/2,floor.goldNeed)&&before.manpower-c.manpower===c.drafted&&
    c.units.every(u=>u.troops+u.wounded<=troopCapacity(u))};
 }
 const small=muster(1),large=muster(10),injured=muster(10,500);
 checks.paidTraining=small.real&&large.real&&injured.real;
 checks.veteransUseTheirCapacity=large.added>small.added&&large.first>small.first;
 // While attached the wounded occupy the officer's slots. On admission they
 // transfer to the hospital and cannot also be counted against those slots.
 const {recruitLocalUnits}=await load('campaign-muster');
 const {s:field,c:base}=front(10);
 const patient=base.units[0];patient.wounded=500;
 const before=patient.troops;
 const error=recruitLocalUnits(field,base,[patient.id],{faction:base.owner});
 checks.woundsOccupyPlaces=!error&&patient.troops===troopCapacity(patient)-500&&patient.wounded===500&&base.drafted===patient.troops-before;
 checks.admittedOnce=injured.real&&injured.admitted===500&&injured.attached===0&&injured.first===large.first;
 function cargo(level){
  const {s,c,rear}=front(level,{stock:0});
  for(const [id,p]of Object.entries(s.campaign.ai.factions)){
   drawFactionTemperament(s.campaign.ai,id,s.turn,factionStrategicProfile(s,id),0);
   p.lastReviewTurn=s.turn;
  }
  for(const p of Object.values(s.campaign.diplomacy.policies))p.feeBudget=0;
  rear.manpower=28000;
  const courier={unit:{...makeOfficer('person-715',0,0,3),homeCity:rear.id},faction:rear.owner,location:rear.id,destination:null,remainingDays:0};
  s.campaign.idle.push(courier);planStrategicAI(s);
  const sent=courier.cargo?.manpower||0;
  return {sent,real:sent>0&&courier.destination===c.id&&c.manpower===0&&rear.manpower+sent===28000};
 }
 const one=cargo(3),two=cargo(10);
 checks.realCargo=one.real&&two.real;
 checks.shipsForActualRoster=two.sent>one.sent;
 {
  const {s,c,target}=front(10,{troops:4500});
  target.units=['cao','dun','chu','yu'].map((id,i)=>({...makeOfficer(id,3700,i,5),homeCity:target.id}));
  initializeVision(s);initializeStrategicAI(s);
  manageStrategicEconomy(s);planStrategicAI(s);
  checks.canLaunchFundedAttack=s.armies.some(a=>a.faction===c.owner&&a.target===target.id&&!a.disbanded&&!a.defense);
 }
 {
  const {c}=front(10);
  const group=c.units.slice(0,5);
  for(const u of group)u.troops=Math.floor(troopCapacity(u)*.45);
  checks.thinColumnNotCountedAsFull=jointFormations([{c,units:group}],10,{compact:true})===null;
  for(const u of group)u.troops=troopCapacity(u);
  checks.fullColumnCanDepart=jointFormations([{c,units:group}],10,{compact:true})?.length===1;
 }
 function assemble(gold,manpower){
  const {s,home:c,target,rear}=planningFront();
  c.units=c.units.slice(0,1);target.units.forEach(u=>u.troops=3000);
  Object.assign(c,{gold,manpower,grain:20000});gateDurability(c).hp=gateDurability(c).maxHp;
  const unit={...makeOfficer('yan',0,0,10),homeCity:rear.id};
  const o={unit,faction:rear.owner,location:rear.id,destination:null,remainingDays:0};
  s.campaign.idle.push(o);initializeVision(s);initializeStrategicAI(s);planStrategicAI(s);
  const ordered=o.destination===c.id&&s.campaign.ai.concentrations.some(p=>p.purpose==='mobilize'&&p.officerIds.includes(unit.id));
  for(let k=0;k<20&&o.destination;k++)advancePersonnel(s,o);
  s.turn=2;s.campaign.day=11;manageStrategicEconomy(s);planStrategicAI(s);
  const before=structuredClone(c);
  s.turn=3;s.campaign.day=21;manageStrategicEconomy(s);
  const formed=c.units.find(u=>u.id===unit.id);
  const cost=c.units.reduce((n,u)=>n+trainingCost(u,u.troops-(before.units.find(v=>v.id===u.id)?.troops||0),c),0);
  return {ordered,trained:!!formed&&formed.troops>=MIN_UNIT_TROOPS&&c.gold>=Math.ceil(before.gold/2)&&before.gold-c.gold===cost&&before.manpower-c.manpower===c.drafted-before.drafted};
 }
 checks.partialForceCanMobilize=assemble(12000,8000).ordered;
 const affordable=assemble(5803,16000);
 checks.ownTrainingFundIsUsable=affordable.ordered&&affordable.trained;
 checks.noUnfundedOrder=!assemble(0,0).ordered;
 return checks;
}
