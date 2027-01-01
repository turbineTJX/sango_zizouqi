import {DIPLOMACY_RULES as R} from './data/design/diplomacy-rules.mjs';
import {factionsHostile,diplomaticPassage,passageContract} from './diplomacy-relations.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {mapNodes,mapNode as town} from './road-network.mjs';
import {roadCost} from './road-metrics.mjs';
import {isMainCity} from './city-classification.mjs';

// Route queries, mission records and escort movement are independent of order dispatch.
const roadAdjacency=new WeakMap();let routeSession=null;

export function diplomaticRoute(s,from,to,faction,other,kind='envoy',contractId=null){
 const key=[from,to,faction,other,kind,contractId,s===routeSession?.state?'actual':'observed',s.campaign.playerFaction].join('|'),cache=routeSession&&routeSession.state.roads===s.roads?routeSession.cache:null;if(cache?.has(key)){const path=cache.get(key);return path?[...path]:null;}
 const nodes=new Map(mapNodes(s).map(n=>[n.id,n]));let adjacency=roadAdjacency.get(s.roads);if(!adjacency){adjacency=new Map([...nodes.keys()].map(id=>[id,[]]));for(const [a,b]of s.roads){adjacency.get(a).push(b);adjacency.get(b).push(a);}roadAdjacency.set(s.roads,adjacency);}
 const queue=[{id:from,cost:0,path:[]}],seen=new Set(),distance=new Map([[from,0]]);let answer=null;
 while(queue.length){queue.sort((a,b)=>a.cost-b.cost||a.id.localeCompare(b.id));const current=queue.shift(),id=current.id;if(seen.has(id))continue;seen.add(id);if(id===to){answer=current.path;break;}
  for(const next of adjacency.get(id)||[]){if(seen.has(next))continue;const n=nodes.get(next),owned=!n.owner||['neutral',faction].includes(n.owner),visitor=n.owner===other;
   if(!owned&&!visitor&&!(kind==='military'&&next===to&&factionsHostile(s,faction,n.owner))&&!diplomaticPassage(s,faction,next,kind,contractId))continue;
   if(s.campaign.battles.some(r=>!r.settled&&r.cityId===next))continue;
   if(s.armies.some(a=>!a.disbanded&&!a.travel&&a.location===next&&a.units.some(u=>u.troops>0)&&![faction,other].includes(a.faction)&&factionsHostile(s,faction,a.faction)))continue;
   const cost=current.cost+roadCost(s,id,next);if(cost<(distance.get(next)??Infinity)){distance.set(next,cost);queue.push({id:next,cost,path:[...current.path,next]});}
  }
 }if(cache)cache.set(key,answer);return answer?[...answer]:null;
}
export const routeDays=(s,from,path,speed=R.lightSpeed)=>{let cost=0;for(const to of path){cost+=roadCost(s,from,to);from=to;}return Math.ceil(cost/speed);};

export function withDiplomaticRouteQueries(s,evaluate){
 const previous=routeSession;routeSession={state:s,cache:new Map()};
 try{return evaluate();}finally{routeSession=previous;}
}

export function beginMission(s,unit,{faction,homeCity,targetCity,other,projectId,purpose='envoy',clauseId=null,route=null}){
 const path=route||diplomaticRoute(s,homeCity,targetCity,faction,other,purpose==='cargo'?'trade':'envoy',passageContract({purpose,projectId}));if(!path)return false;
 unit.mission={type:'diplomacy',actionId:projectId,projectId,clauseId,purpose,faction,homeCity,targetCity,location:homeCity,route:path,progress:0,phase:path.length?'outbound':'work',workDone:false,cancelled:false,lastDay:s.campaign.day,workStartDay:s.campaign.day+1,cargo:null};return true;
}

export function beginReturn(s,u,{lostHome=false,partner}={}){
 const m=u.mission;if(!m||m.phase==='return'&&!lostHome)return;
 const from=m.location,next=m.route[0],progress=m.progress,other=partner??town(s,m.targetCity)?.owner;
 const homes=s.cities.filter(c=>c.owner===m.faction&&isMainCity(c)).map(c=>({c,path:diplomaticRoute(s,from,c.id,m.faction,other,m.cargo?'trade':'envoy',passageContract(m))})).filter(x=>x.path).sort((a,b)=>routeDays(s,from,a.path)-routeDays(s,from,b.path)||a.c.id.localeCompare(b.c.id));
 const home=homes.find(x=>x.c.id===m.homeCity)||homes[0];if(!home){m.blocked='无合法返城路线';return;}
 m.phase='return';m.workDone=true;m.homeCity=home.c.id;delete m.blocked;
 if(lostHome&&progress>0&&home.path[0]===next)m.route=home.path;
 else if(next&&progress>0){m.location=next;m.route=[from,...home.path];m.progress=roadCost(s,next,from)-progress;}
 else {m.route=home.path;m.progress=0;}
 const prisoner=escortedCaptive(s,u);
 if(prisoner)updateEscortedPosition(prisoner,m);
}

export function escortedCaptive(s,u){
 const m=u.mission;
 return m.captiveId&&s.campaign.domestic.people.find(t=>t.id===m.captiveId&&t.status==='CAPTIVE'&&t.diplomaticEscort===u.id&&t.diplomaticLock===m.projectId);
}
export function updateEscortedPosition(prisoner,m){
 prisoner.cityId=m.location;
 if(m.route.length)prisoner.custody={destination:m.route.at(-1),route:[...m.route],progress:m.progress};
 else delete prisoner.custody;
}

export function validateDiplomaticMission(s,u){const m=u.mission;if(m?.type!=='diplomacy')return;const fail=ok=>{if(!ok)throw Error('外交人员移动存档无效');};fail(Number.isSafeInteger(m.projectId)&&m.projectId>0&&Object.hasOwn(FACTIONS,m.faction)&&[m.homeCity,m.targetCity,m.location].every(id=>town(s,id))&&['outbound','work','return'].includes(m.phase)&&Array.isArray(m.route)&&m.route.length<=mapNodes(s).length&&Number.isFinite(m.progress)&&m.progress>=0&&Number.isInteger(m.lastDay)&&m.lastDay<=s.campaign.day);let from=m.location;for(const to of m.route){fail(Number.isFinite(roadCost(s,from,to)));from=to;}fail(m.route.length?m.progress<roadCost(s,m.location,m.route[0]):m.progress===0);fail(!m.cargo||['grain','manpower'].includes(m.cargo.kind)&&Number.isSafeInteger(m.cargo.amount)&&m.cargo.amount>=0);}
