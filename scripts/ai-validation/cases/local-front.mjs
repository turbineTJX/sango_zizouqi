import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {exercise as previous} from './late-reinforcement.mjs';

export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {planningFront}=await load('tests/helpers/strategic-planning');
 const {planStrategicAI,manageStrategicEconomy,strategicCityBudget,factionStrategicProfile}=await load('strategic-ai');
 const {drawFactionTemperament}=await load('strategic-temperament');
 const {gateDurability}=await load('building-durability');
 const {makeOfficer}=await load('engine');
 const {OFFICER_BY_ID}=await load('officer-catalog');
 const {initializeVision}=await load('strategic-vision');
 const {trainingCost}=await load('troop-training');
 const checks=await previous({source,save});
 // A distant garrison changes faction-wide capacity, but the disconnected
 // troops cannot participate in the local expedition, even as reinforcements.
 function sortie(extra,grain=45000){
  const {s,home,target,rear}=planningFront();
  const ids=Object.keys(OFFICER_BY_ID).filter(id=>!target.units.some(u=>u.id===id));
  for(const [c,count] of [[home,5],[rear,extra]]){
   c.units=Array.from({length:count},(_,i)=>({...makeOfficer(ids.shift(),4000,i,5),homeCity:c.id}));
   Object.assign(c,{gold:20000,grain,granary:5,manpower:28000});
   gateDurability(c).hp=gateDurability(c).maxHp;
  }
  s.roads=[[home.id,target.id]];
  target.units=target.units.slice(0,1);
  initializeVision(s);planStrategicAI(s);
  const armies=s.armies.filter(a=>a.faction===home.owner&&!a.disbanded&&a.target===target.id);
  return {sent:armies.length===1&&armies[0].homeCity===home.id&&!armies[0].defense,
   protected:rear.units.length===extra&&rear.grain===grain,held:!armies.length};
 }
 const local=sortie(0),remote=sortie(6);
 checks.localExpeditionPossible=local.sent;
 checks.remoteGarrisonDoesNotVeto=remote.sent;
 checks.noRemoteBorrowing=remote.protected&&sortie(6,1000).held;
 // Generate the normal forward reserve through a genuine review. Real costs,
 // the civil allocation and explicit campaign commitments stay protected.
 function fund(gold,commitment=0){
  const {s,home:c}=planningFront();
  for(const [f,p]of Object.entries(s.campaign.ai.factions)){
   drawFactionTemperament(s.campaign.ai,f,s.turn,factionStrategicProfile(s,f),0);
   p.lastReviewTurn=s.turn;
  }
  for(const p of Object.values(s.campaign.diplomacy.policies))p.feeBudget=0;
  Object.assign(c,{manpower:24000,gold,grain:22500});
  if(commitment)s.campaign.ai.factions.yuan.strategy.goal={candidateId:'capture:ye:town-5',kind:'capture',staging:c.id,status:'preparing',requirements:[{cityId:c.id,gold:commitment,grain:2500,manpower:0}]};
  planStrategicAI(s);
  const before=structuredClone(c),floor=Math.max(strategicCityBudget(s,c).goldNeed,Math.ceil(gold/2),commitment);
  manageStrategicEconomy(s);
  const spent=c.units.reduce((n,u)=>n+trainingCost(u,u.troops-before.units.find(t=>t.id===u.id).troops,c),0);
  return {draft:c.drafted,valid:c.gold>=floor&&before.gold-c.gold===spent&&before.manpower-c.manpower===c.drafted};
 }
 const ready=fund(1200),committed=fund(1200,1150),empty=fund(590);
 checks.replacementFundCanPayForTraining=ready.draft>0;
 checks.civilAndPlanFloors=ready.valid&&empty.valid&&committed.valid&&!empty.draft;
 return checks;
}
