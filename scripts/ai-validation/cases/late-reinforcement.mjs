import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {exercise as roster} from './late-roster.mjs';
import {exercise as refill} from './late-refill.mjs';

// Tactical composition, shared paid training and strategic logistics are separate
// controlled probes. The saved all-AI campaigns are measured independently.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {planningFront}=await load('tests/helpers/strategic-planning');
 const {drawFactionTemperament}=await load('strategic-temperament');
 const {planStrategicAI,manageStrategicEconomy,factionStrategicProfile}=await load('strategic-ai');
 const {makeOfficer}=await load('engine');
 const {advancePersonnel}=await load('personnel-movement');
 const checks={...await roster({source}),...await refill({source,save})};
 function front({gold=18000,grain=22500,stock=27800,carrierAtHome=false,wounded=0,men=0}={}){
  const {s,home:c,rear:r}=planningFront();
  for(const [f,p]of Object.entries(s.campaign.ai.factions)){
   drawFactionTemperament(s.campaign.ai,f,s.turn,factionStrategicProfile(s,f),0);
   p.lastReviewTurn=s.turn;
  }
  for(const p of Object.values(s.campaign.diplomacy.policies))p.feeBudget=0;
  Object.assign(c,{manpower:men,gold,grain,wounded});
  Object.assign(r,{manpower:stock,gold:7500,grain:20000});
  const start=carrierAtHome?c:r;
  const courier={unit:{...makeOfficer('person-715',0,0,3),homeCity:start.id},faction:'yuan',location:start.id,destination:null,remainingDays:0};
  s.campaign.idle.push(courier);
  planStrategicAI(s);
  return {s,c,r,courier,amount:courier.cargo?.manpower||0};
 }
 const {s,c,r,courier,amount}=front();
 checks.convoyCoversFundedGap=amount>3000&&amount<=9000&&courier.destination===c.id;
 checks.noEarlyCredit=amount>0&&r.manpower+amount===27800&&c.manpower===0&&c.drafted===0;
 for(let d=0;d<20&&courier.destination;d++)advancePersonnel(s,courier);
 checks.paidAfterArrival=!courier.destination&&c.manpower===amount;
 manageStrategicEconomy(s);
 checks.paidAfterArrival&&=c.drafted===amount&&c.manpower===0&&c.gold<18000;
 const pickup=front({carrierAtHome:true});
 checks.unstaffedDepotGetsCourier=pickup.courier.destination===pickup.r.id&&pickup.amount===0&&pickup.r.manpower===27800;
 checks.onlyFundedDemand=front({gold:590}).amount<=3000&&front({grain:2500}).amount<=3000;
 checks.noDoubleCoverage=front({men:9000}).amount===0&&front({wounded:9000}).amount<amount;
 checks.protectSource=front({stock:2750}).amount===0&&!front({carrierAtHome:true,stock:2750}).courier.destination;
 return checks;
}
