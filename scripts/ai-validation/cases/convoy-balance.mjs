import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Check the natural receipt separately. All stock and roster changes below
// belong to controlled fronts, never to a campaign observation.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {validateCampaign,serializeCampaign}=await load('strategic-campaign.mjs');
 if(save)assert.equal(validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI,true);
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {planStrategicAI}=await load('strategic-ai.mjs');
 const {makeOfficer}=await load('engine.mjs');
 const {initializeVision}=await load('strategic-vision.mjs');
 const {advancePersonnel}=await load('personnel-movement.mjs');
 const {localFoodUse}=await load('city-logistics.mjs');
 const {ECONOMY_RULES}=await load('data/design/economy-rules.mjs');
 const horizon=ECONOMY_RULES.ai.offensive.homeFoodDays;
 const checks={};
 const stocks=s=>s.cities.reduce((n,c)=>n+c.grain,0)+s.campaign.idle.reduce((n,o)=>n+(o.cargo?.grain||0),0)+s.armies.filter(a=>!a.disbanded).reduce((n,a)=>n+a.supply,0);
 function trial(kind){
  const {s,home,rear}=planningFront();
  // The ordinary 4,680-grain target leaves 312 to deliver, less than
  // the first ten days of food for a 5,000-strong escort after arrival.
  home.grain=kind==='large'?3000:4368;
  home.gold=kind==='mixed'?400:30000;
  if(kind==='emergency')home.hunger=1;
  rear.grain=kind==='small'?5312:60000;
  rear.gold=30000;
  rear.units=['person-263','person-420','person-533','person-534','person-536'].map((id,i)=>
   ({...makeOfficer(id,kind==='light'&&i===1?1200:5000,0,3),homeCity:rear.id}));
  if(kind.startsWith('crowded')){
   // An unthreatened frontier already has more than a full assault
   // formation. Its shortage is provisions, not another garrison.
   for(const id of ['person-201','person-202','person-203','person-204','person-205','person-206']){
    home.units.push({...makeOfficer(id,5000,0,3),homeCity:home.id});
   }
   home.grain=11500;
  }
  if(kind==='idle'||kind==='other'||kind==='crowdedIdle'){
   const depot=kind!=='other'?rear:s.cities.find(c=>c.id==='town-9');
   if(depot!==rear){
    Object.assign(depot,{x:0,y:-8,owner:home.owner,grain:60000,gold:30000});
    depot.domestic.owner=home.owner;
    s.roads.push([home.id,depot.id]);
    s.roadSegments[[home.id,depot.id].sort().join(':')]={distance:1};
   }
   for(const id of ['person-109','person-110']){
    const unit={...makeOfficer(id,0,0,3),homeCity:depot.id};
    s.campaign.idle.push({unit,faction:home.owner,location:depot.id,destination:null,remainingDays:0});
    s.campaign.domestic.people=s.campaign.domestic.people.filter(p=>p.id!==id);
   }
  }
  initializeVision(s);
  const grain=home.grain,gold=home.gold,use=localFoodUse(home),total=stocks(s);
  const clone=kind==='other'?structuredClone(s):null;
  planStrategicAI(s);
  if(clone){
   planStrategicAI(clone);
   checks.deterministic=serializeCampaign(s)===serializeCampaign(clone);
  }
  const convoys=s.campaign.idle.filter(o=>o.faction===home.owner&&o.destination===home.id&&o.cargo?.grain>0);
  assert.ok(convoys.length<=1,kind);
  assert.equal(stocks(s),total,kind);
  assert.equal(home.grain,grain,kind);
  assert.ok(rear.units.filter(u=>u.troops>0).length>=2,kind);
  const [o]=convoys;
  if(!o)return null;
  const {grain:delivered,gold:cash}=o.cargo,from=o.transferOrigin,men=o.unit.troops;
  for(let i=0;i<100&&s.campaign.idle.includes(o)&&o.destination;i++)advancePersonnel(s,o);
  assert.equal(home.grain,grain+delivered,kind);
  assert.equal(home.gold,gold+cash,kind);
  assert.equal(stocks(s),total,kind);
  if(men)assert.ok(home.units.some(u=>u.id===o.unit.id&&u.troops===men),kind);
  return {from,men,delivered,cash,net:delivered-(localFoodUse(home)-use)*horizon};
 }
 const small=trial('small'),large=trial('large'),light=trial('light'),idle=trial('idle'),other=trial('other');
 const emergency=trial('emergency'),mixed=trial('mixed');
 const crowded=trial('crowded'),carrier=trial('crowdedIdle');
 checks.avoidAddingGarrison=!crowded||!crowded.men;
 checks.crowdedStillSupplied=!!carrier&&carrier.men===0&&carrier.net>0;
 checks.smallShipmentAvoidsNetLoss=!small||small.net>0;
 checks.fundedEscortStillDelivers=!!large&&large.men>0&&large.net>0;
 checks.lighterEscortImprovesStock=!!light&&light.men===1200&&light.net>0;
 checks.idleCarrierDelivers=!!idle&&idle.men===0&&idle.net>0;
 checks.idleCarrierAtEqualDistance=!!other&&other.from==='town-9'&&other.men===0&&other.net>0;
 checks.emergencyStillDispatched=!!emergency&&emergency.men>0&&emergency.delivered>0;
 checks.mixedCargoStillDispatched=!!mixed&&mixed.men>0&&mixed.cash>0&&mixed.delivered>0;
 return checks;
}
