// Controlled geometry comparison. Only the destination's own sight is used
// for warning. No other garrisons, orders, supply losses or combat are simulated.
import {newCampaign} from '../strategic-campaign.mjs';
import {scoutJourney,scoutTargets,scoutRoute,scoutingDurationRange} from '../scouting.mjs';
import {withRoadMetricQueries,chosenRoad} from '../road-metrics.mjs';
import {marchItinerary,movementPoints,roadPoint} from '../strategic-movement.mjs';
import {armyVisionRadius,sourceContains,visionSources} from '../strategic-vision.mjs';
import {mapNode} from '../map-node-data.mjs';
import {CAMPAIGN_TIME} from '../combat-rules.mjs';

const turn=CAMPAIGN_TIME.daysPerTurn;
const types=['cavalry','spear','halberd','siege'];

function column(type){
  return {leader:'u',morale:80,hunger:0,units:[{id:'u',type,troops:2000,leadership:80,intellect:80,equipment:{ship:'ship'}}]};
}
function distribution(values){
  const v=values.sort((a,b)=>a-b);
  const median=(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2;
  return {min:v[0],median,p90:v[Math.floor(v.length*.9)],max:v.at(-1)};
}

function travel(s,home,target,path,army,defender){
  const radius=armyVisionRadius(army),trip=marchItinerary(s,home.id,path,army);
  let day=0,contact=null,warning=null;
  for(const leg of trip.legs){
    const a=mapNode(s,leg.from),b=mapNode(s,leg.to);
    const terrain=chosenRoad(s,a.id,b.id).terrain;
    const speed=movementPoints({...army,travel:{terrain}});
    for(let i=1;i<=leg.days;i++){
      day++;
      const point=roadPoint(a,b,Math.min(i*speed/leg.cost,1));
      if(contact===null&&sourceContains({...point,kind:'army',radius},target))contact=day;
      // A sighting on the arrival date leaves no intervening planning phase.
      if(defender&&warning===null&&day%turn===0&&day<trip.days&&sourceContains(defender,point))warning=trip.days-day;
    }
  }
  return {days:trip.days,contact,warning};
}

function measure(s){
  const rows=[],defenders=new Map();
  for(const faction of Object.keys(s.campaign.vision.factions)){
    for(const v of visionSources(s,faction))if(v.kind==='city')defenders.set(v.id,v);
  }
  for(const home of s.cities){
    for(const target of scoutTargets(s,home.id).filter(n=>n.units)){
      const path=scoutRoute(s,home.id,target.id),quote=scoutJourney(s,home.id,path);
      const row={from:home.name,to:target.name,scout:quote.days,fee:quote.gold,defended:defenders.has(target.id)};
      for(const type of types)row[type]=travel(s,home,target,path,column(type),defenders.get(target.id));
      rows.push(row);
    }
  }
  const defended=rows.filter(r=>r.defended);
  const result={routes:rows.length,defended:defended.length,days:{scout:distribution(rows.map(r=>r.scout))},
    noPlanningWarning:{},intelByDayTen:{},intelNoLaterThanScout:{},warningGaps:{}};
  for(const key of types){
    result.days[key]=distribution(rows.map(r=>r[key].days));
    result.warningGaps[key]=defended.filter(r=>r[key].warning===null).map(r=>[r.from,r.to]);
    result.noPlanningWarning[key]=result.warningGaps[key].length;
    result.intelByDayTen[key]=rows.filter(r=>r[key].contact!==null&&r[key].contact<=turn).length;
    result.intelNoLaterThanScout[key]=rows.filter(r=>r[key].contact!==null&&r[key].contact<=r.scout).length;
  }
  result.earlyCavalry=rows.filter(r=>r.cavalry.contact!==null&&r.cavalry.contact<=r.scout)
    .map(({from,to,cavalry,scout})=>({from,to,contact:cavalry.contact,scout}));
  result.duration=Object.fromEntries([0,40,80,100].map(n=>[n,scoutingDurationRange(n)]));
  result.siegeOver180=rows.filter(r=>r.siege.days>180).length;
  result.examples=rows.filter(r=>r.from==='陈留'&&r.to==='许昌'||r.from==='江陵'&&r.to==='武昌');
  return result;
}

const s=newCampaign(203,'coalition-190','cao');
console.log(JSON.stringify(withRoadMetricQueries(s,()=>measure(s)),null,2));
