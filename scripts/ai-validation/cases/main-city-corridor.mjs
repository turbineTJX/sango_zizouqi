import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Compare identical forces with and without friendly waystations. Keep the
// posts empty so a successful march must actually leave the funded depot.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {planningFront}=await load('tests/helpers/strategic-planning');
 const {initializeVision}=await load('strategic-vision');
 const {initializeStrategicAI,planStrategicAI,validateStrategicAI}=await load('strategic-ai');
 const {advanceCampaignDay,validateCampaign}=await load('strategic-campaign');
 const {gateDurability}=await load('building-durability');
 const {edgeKey}=await load('road-network');
 const {isMainCity}=await load('city-classification');
 const {armySupplyCapacity}=await load('army-supply');
 const checks={};
 if(save&&!validateCampaign(JSON.parse(await readFile(save,'utf8'))).campaign.allAI)throw Error('Expected an all-AI checkpoint');

 function front(count,{blocked=false,starved=false,crowded=false}={}){
  const {s,home,target}=planningFront(),posts=s.cities.filter(c=>c.citySize==='small').slice(0,count);
  s.campaign.allAI=true;
  for(const [i,c] of posts.entries()){
   Object.assign(c,{x:2*i+2,y:0,owner:blocked&&i===0?target.owner:home.owner,gold:0,grain:0,manpower:0});
   c.domestic.owner=c.owner;
  }
  target.units=target.units.slice(0,1);
  target.manpower=target.gold=0;
  gateDurability(target).hp=gateDurability(target).maxHp;
  if(starved)home.grain=0;
  const route=[...posts,target].map(c=>c.id),grain=home.grain;
  s.roads=route.map((id,i)=>[i?route[i-1]:home.id,id]);
  for(const edge of s.roads)s.roadSegments[edgeKey(...edge)]={distance:1};
  if(crowded){
   // Many public roads reach the same frontier through distant, unstaffed
   // posts. They cannot all consume the bounded review before the short road.
   for(const c of s.cities.filter(c=>c.citySize==='small'&&!posts.includes(c)).slice(0,36)){
    Object.assign(c,{owner:home.owner,grain:0,gold:0,manpower:0});
    c.domestic.owner=c.owner;
    s.roads.push([c.id,target.id]);
    s.roadSegments[edgeKey(c.id,target.id)]={distance:500};
   }
  }
  initializeStrategicAI(s);initializeVision(s);planStrategicAI(s);validateStrategicAI(s);
  const plan=s.campaign.ai.plans.find(p=>p.faction===home.owner&&p.target===target.id);
  const army=s.armies.find(a=>a.faction===home.owner&&a.target===target.id);
  const sent=plan?.phase==='attack'&&plan.staging===home.id&&army?.homeCity===home.id
   &&army.route.join()===route.join()&&target.owner!==home.owner;
  return {s,home,target,posts,army,plan,grain,sent};
 }
 checks.directAssault=front(0).sent;
 const {s,home,target,posts,army,grain,sent}=front(2);
 checks.marchThroughFriendlyPosts=sent;
 checks.realDepartureStock=sent&&army.supply===armySupplyCapacity(army.units)&&home.grain===grain-army.supply
  &&posts.every(c=>!c.grain&&!c.gold&&!c.units.length);
 if(sent){
  s.campaign.phase='executing';
  for(let i=0;i<9&&target.owner!==home.owner;i++)advanceCampaignDay(s);
 }
 checks.defendedSeatChangesHands=sent&&isMainCity(target)&&target.owner===home.owner
  &&s.campaign.battles.some(b=>b.cityId===target.id&&b.kind==='siege'&&b.settled&&b.battle.result.winner===b.attackSide);
 checks.shortApproachSurvivesCrowding=front(1,{crowded:true}).sent;
 const cut=front(2,{blocked:true}),poor=front(1,{starved:true});
 checks.noBypassOfEnemyPost=!cut.plan&&!cut.army;
 checks.noUnfundedDeparture=!poor.army;
 return checks;
}
