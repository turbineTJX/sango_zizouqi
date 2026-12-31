import {scenarios} from '../audit-historical-arc.mjs';
import {newCampaign} from '../../strategic-campaign.mjs';
import {victoryContext} from '../../strategic-context.mjs';
import {planVictoryStrategy} from '../../strategic-victory.mjs';
import {frontierProfile,hanFront} from '../../ai-policy/han-fronts.mjs';
import {frontierPreference,regionalPreference} from '../../ai-policy/faction-methods.mjs';
import {factionStrategicProfile} from '../../ai-policy/faction-assessment.mjs';
import {planStrategicScouting} from '../../strategic-scouting-ai.mjs';
import {factionLord} from '../../faction-lord.mjs';
import assert from 'node:assert/strict';
import {historicalHouse} from '../compare-historical-arc.mjs';
import {validateScouting} from '../../scouting.mjs';
import {CAMPAIGN_TIME} from '../../campaign-calendar.mjs';
import {cityFoodRelief} from '../../ai-policy/food-relief.mjs';
import {macroDefenseThreats} from '../../ai-policy/defense-threats.mjs';
import {isMainCity} from '../../city-classification.mjs';
import {OFFICER_BY_ID} from '../../officer-catalog.mjs';
import {cityGoldCommitment} from '../../city-budget.mjs';

const first=(w,f)=>w.campaign.scouting.tasks.find(t=>t.faction===f);
const matches=(task,choice)=>task?.homeCity===choice.base&&task?.targetCity===choice.target;
const label=(s,id)=>s.cities.find(c=>c.id===id)?.name;
const open=(year,seed)=>newCampaign(seed,scenarios[year],undefined,{allAI:true});

// Use the actual routine's frontier callback. Personnel, fee, route, vision,
// existing orders and diplomacy are checked before this callback is reached.
export function observeFront(s,faction){
  const ctx=victoryContext(s,faction);
  const {targets}=planVictoryStrategy(ctx,s.campaign.ai.factions[faction].strategy.victory);
  const profile=frontierProfile(s,ctx,factionStrategicProfile(s,faction));
  const regional=regionalPreference(ctx,profile),front=hanFront(ctx,profile);
  const geographic=hanFront(ctx,{...profile,traits:{initiative:50,attachment:50,temperament:50},rivals:{},ties:{}});
  const {initiative,attachment,temperament}=profile.traits;
  const traits={ambitious:initiative>50,cautious:initiative<50,loyal:attachment>50,smallDomain:ctx.ownCities.length<=2};
  const own=new Set(ctx.ownCities.map(c=>c.id));
  const world=structuredClone(s),choices=[],safe=new Map();
  planStrategicScouting(world,faction,{frontierValue:(base,target,days)=>{
    const city=ctx.territory.cities.find(c=>c.id===target);
    const from=ctx.territory.cities.find(c=>c.id===base);
    const origin=s.cities.find(c=>c.id===base);
    if(!safe.has(base))safe.set(base,!cityFoodRelief(s,origin).urgent&&!origin.hunger&&!origin.payroll?.arrears&&
      !macroDefenseThreats(s,origin).length && origin.gold>cityGoldCommitment(s,origin).total);
    const aim=front(base,target,{assaultDays:days})?.score||0;
    const theatre=geographic(base,target)?.score||0;
    const region=Number(regional({staging:base,targetCity:target}));
    const links=ctx.territory.edges.filter(([a,b])=>a===target&&own.has(b)||b===target&&own.has(a)).length;
    const signals={theatre,region,links,seat:Number(isMainCity(city)),province:Number(city.province===from.province),
      ties:attachment>50?Math.max(0,50-(profile.ties?.[city.owner]??50)):0,
      temperament:aim-theatre+(temperament>50?Number(links>1):0)};
    choices.push({base,target,days,safe:safe.get(base),signals});
    // Unchanged production reference at the first scouting slot.
    return (targets[target]?.score||0)+aim+region*6-1.5*days+frontierPreference(profile.approach,targets[target],days);
  }});
  const task=first(world,faction);
  const current=choices.findIndex(c=>matches(task,c));
  if(current<0)return null;
  validateScouting(world);
  const policy=s.campaign.ai.factions[faction];
  const committed=!!first(s,faction)||!!policy.strategy.goal||s.campaign.ai.plans.some(p=>p.faction===faction);
  const input={historical:Object.values(scenarios).includes(s.campaign.scenarioId),committed,
    traits,choices,current,allowance:CAMPAIGN_TIME.daysPerTurn};
  const ruler=OFFICER_BY_ID[profile.lordId]?.name||profile.lordId;
  return {faction,ruler,input,officer:task.officerId,orders:world.campaign.scouting.tasks.length};
}

export function replayDirection(s,example,index){
  const {input,faction}=example;
  const choice=input.choices[index],world=structuredClone(s);
  planStrategicScouting(world,faction,{frontierValue:(base,target)=>
    Number(base===choice.base && target===choice.target)});
  const task=first(world,faction);
  validateScouting(world);
  assert.ok(matches(task,choice) && task.officerId===example.officer,'The shared dispatch did not confirm this choice');
  const origin=world.cities.find(c=>c.id===task.homeCity);
  assert.ok(origin.gold>=0 && task.paidGold>=0);
  return {from:label(s,choice.base),to:label(s,choice.target),days:task.plannedDays,officer:task.officerId,
    paid:task.paidGold,orders:world.campaign.scouting.tasks.length};
}

// Later ownership is a weak, offline label. Never place it in the decision input.
export function historicalCases(years,seed,{keepWorlds=false}={}){
  const cases=[],worlds=new Map(),all=Object.keys(scenarios).map(Number);
  for(const year of years){
    const s=open(year,seed);
    const observations=Object.keys(s.campaign.ai.factions).map(f=>observeFront(s,f)).filter(Boolean);
    const nextYear=all[all.indexOf(year)+1],later=open(nextYear,seed);
    const owners=new Map(later.cities.filter(c=>c.owner!=='neutral')
      .map(c=>[c.id,historicalHouse(factionLord(later,c.owner))]));
    for(const o of observations){
      const house=historicalHouse(factionLord(s,o.faction));
      const labels=o.input.choices.flatMap((c,i)=>house && owners.get(c.target)===house?[i]:[]);
      cases.push({...o,year,nextYear,labels});
    }
    if(keepWorlds)worlds.set(year,s);
  }
  return {cases,worlds};
}
