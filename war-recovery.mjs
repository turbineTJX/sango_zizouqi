import {MIN_UNIT_TROOPS} from './troop-capacity.mjs';
import {WAR_RECOVERY_RULES as R} from './data/design/domestic-actions.mjs';

export const reliefPosts=Object.freeze({commerce:'markets',agriculture:'fields',military:'disorder',talent:'displaced'});
export const warLabels=Object.freeze({markets:'市面萧条',fields:'田地荒废',disorder:'治安损失',displaced:'民户流离'});
export const newWarDamage=()=>({markets:0,fields:0,disorder:0,displaced:0});
export function validWarDamage(c){
 const r=c.domestic?.war;
 return !!r&&Object.keys(r).length===4&&Object.keys(warLabels).every(k=>Number.isSafeInteger(r[k])&&r[k]>=0&&r[k]<=R.limit)
  &&Number.isSafeInteger(c.order)&&c.order>=0&&c.order+r.disorder<=100;
}
export function warDamageText(c){
 const r=c.domestic?.war;
 return r?Object.keys(warLabels).filter(k=>r[k]).map(k=>warLabels[k]+r[k]+(k==='disorder'?'点':'%')).join('，'):'';
}
export function productionLoss(c,key){
 const w=c.domestic?.war;if(!w)return 0;
 const direct=key==='gold'?w.markets:key==='grain'?w.fields:w.displaced;
 return Math.min(R.productionCap,direct+Math.floor(w.disorder/R.orderDivisor)+(key==='manpower'?0:Math.floor(w.displaced/R.flightDivisor)));
}
export const productionFactor=(c,key)=>(100-productionLoss(c,key))/100;
export function applyWarDamage(c,kind,guards=watchOfficers(c).length){
 const w=c.domestic.war,impact=R[kind];
 for(const k of Object.keys(warLabels)){
  const protect=k==='disorder'||k==='displaced'?Math.min(Math.floor(impact[k]/2),guards):0;
  const added=Math.min(R.limit-w[k],impact[k]-protect,k==='disorder'?c.order:Infinity);
  if(k==='disorder')c.order-=added;
  w[k]+=added;
 }
}
export function restoreCommunity(c,key,amount){
 const w=c.domestic.war,n=Math.min(w[key],Math.max(0,Math.floor(amount)));
 w[key]-=n;if(key==='disorder')c.order+=n;
 return n;
}
// A siege can last through several planning intervals. Only days actually
// spent under siege count. The final assault is accounted for at settlement.
export function sufferSiegeDay(s,emit){
 const day=s.campaign.day;
 for(const b of s.campaign.battles){
  if(b.settled||b.kind!=='siege'||(day-b.startedDay+1)%R.siegeInterval!==0)continue;
  const c=s.cities.find(c=>c.id===b.cityId);
  if(!c||c.owner==='neutral')continue;
  applyWarDamage(c,'siege',b.cityWatch);
  emit(s,{cityId:c.id},'event',c.name+'久围受损。'+warDamageText(c)+'。');
 }
}
// Battlefield records reference the city operating each physical site. A
// single raid may hit several facilities; count it only once per city.
export function settleWarDamage(s,r,changes,captured){
 const cities=new Set();
 if(r.kind==='siege'){
  const c=s.cities.find(t=>t.id===r.cityId);
  if(c&&c.owner!=='neutral'&&(captured||changes.some(a=>a.hp<a.before)||r.battle.tick>0&&!r.diplomaticCeasefire)){
   applyWarDamage(c,captured?'capture':'assault',r.cityWatch);cities.add(c.id);
  }
 }
 for(const row of changes){
  if(row.hp>=row.before||cities.has(row.cityId)||!R.economic.includes(row.key))continue;
  const c=s.cities.find(t=>t.id===row.cityId);
  if(!c||c.owner==='neutral')continue;
  applyWarDamage(c,'raid',watchOfficers(c,s).length);cities.add(c.id);
 }
 return [...cities];
}

// The watch uses formed units already supplied by the city. They remain
// available for an order. Only actual service protects the population.
export const watchLimit=c=>Math.min(R.watchMaximum,1+Math.floor(c.walls/2)+Math.floor((c.farm+c.commerce)/4)+(c.domestic.war.disorder?2:0));
const armed=u=>u.troops>=MIN_UNIT_TROOPS&&!u.scouting&&!u.mission;
export function watchOfficers(c,s){
 return c.units.filter(u=>armed(u)&&u.id!==c.governor&&c.domestic.watch.some(w=>w.id===u.id)&&
  (!s||![s.campaign.domestic.assignments,s.campaign.diplomacy.assignments,s.campaign.scouting.tasks].some(rows=>rows.some(a=>a.officerId===u.id))));
}
export const validCityWatch=n=>Number.isSafeInteger(n)&&n>=0&&n<=R.watchMaximum;
export function assignWatches(s){
 const {day,domestic,diplomacy,talent}=s.campaign;
 const busy=new Set([...domestic.assignments,...diplomacy.assignments,...s.campaign.scouting.tasks].map(a=>a.officerId));
 for(const c of s.cities){
  if(c.owner==='neutral'){c.domestic.watch=[];continue;}
  const pool=c.units.filter(u=>armed(u)&&u.id!==c.governor&&!busy.has(u.id));
  const cap=watchLimit(c),roster=c.domestic.watch.filter(w=>w.until>=day&&pool.some(u=>u.id===w.id)).slice(0,cap);
  const wait=u=>talent.records[u.id]?.idleDays||0;
  const previous=new Set(c.domestic.watch.map(w=>w.id));
  if(roster.length<cap)for(const u of pool.sort((a,b)=>wait(b)-wait(a)||Number(previous.has(a.id))-Number(previous.has(b.id))||a.id.localeCompare(b.id))){
   if(roster.some(w=>w.id===u.id))continue;
   roster.push({id:u.id,until:day+R.watchDays-1});
   if(roster.length===cap)break;
  }
  c.domestic.watch=roster;
 }
}
export function validWatch(c,day,officers){
 const w=c.domestic.watch;
 return Array.isArray(w)&&w.length<=R.watchMaximum&&w.every(p=>p&&officers[p.id]&&Number.isSafeInteger(p.until)&&p.until>=day-1&&p.until<day+R.watchDays)
  &&new Set(w.map(p=>p.id)).size===w.length;
}
