import {CAREER_RULES as R} from './data/design/talent-loyalty.mjs';
import {isMainCity} from './city-classification.mjs';
import {cityRoads} from './road-network.mjs';
import {residentOfficer} from './city-personnel.mjs';

const town=(s,id)=>s.cities.find(c=>c.id===id);
export const officeKinds=['command','governor','district'];
export const officeName={command:'请领军',governor:'请任太守',district:'请督两城'};
export const officeDays={command:R.commandDays,governor:R.governorDays,district:R.districtDays};
const underSiege=(s,id)=>s.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===id);
export const districtOf=(s,id)=>s.campaign.districts.find(d=>d.id===id);
const touches=(d,id)=>d.home===id||d.peer===id;

// A main road may pass a single friendly ward, port or pass. No jurisdiction
// across a foreign town, a second main city or a shortcut through the fog.
function linked(s,home,peer,permanent=false){
 const roads=cityRoads(s),near=new Set();
 for(const [a,b] of roads)if(a===home.id||b===home.id)near.add(a===home.id?b:a);
 if(near.has(peer.id))return true;
 for(const [a,b] of roads){
  if(a!==peer.id&&b!==peer.id)continue;
  const mid=a===peer.id?b:a;if(!near.has(mid))continue;
  const c=town(s,mid);
  if(c&&!isMainCity(c)&&(permanent||c.owner===home.owner))return true;
 }
 return false;
}
export function governorInSeat(s,c){
 const o=c?.governor&&residentOfficer(s,c.governor);
 return o&&o.location===c.id&&o.faction===c.owner&&!o.unit.scouting&&!o.unit.mission?o.unit:null;
}
export function districtOptions(s,home,id){
 if(!isMainCity(home)||governorInSeat(s,home)?.id!==id||underSiege(s,home.id))return [];
 const busy=c=>s.campaign.districts.some(d=>touches(d,c.id));
 if(busy(home))return [];
 return s.cities.filter(c=>c.id!==home.id&&c.owner===home.owner&&isMainCity(c)&&!busy(c)&&
  !underSiege(s,c.id)&&linked(s,home,c));
}
export function districtState(s,d){
 const home=town(s,d.home),peer=town(s,d.peer);
 if(home?.owner!==d.faction||peer?.owner!==d.faction||!linked(s,home,peer))return 'lost';
 if(home.governor!==d.id)return 'removed';
 if(!governorInSeat(s,home)||underSiege(s,home.id)||underSiege(s,peer.id))return 'paused';
 return 'active';
}
export function supervisingDistrict(s,c){
 const d=s.campaign.districts?.find(d=>d.faction===c.owner&&touches(d,c.id));
 if(!d||districtState(s,d)!=='active')return null;
 return {unit:governorInSeat(s,town(s,d.home)),local:d.home===c.id};
}
export function validateDistricts(s,fail){
 const used=new Set(),leaders=new Set();
 fail(Array.isArray(s.campaign.districts),'都督任命表缺失');
 for(const d of s.campaign.districts){
  const pay=s.campaign.stipends[d?.id],q=pay?.career?.request,home=town(s,d?.home),peer=town(s,d?.peer);
  fail(d&&q?.kind==='district'&&q.home===d.home&&pay.faction===d.faction&&q.progress<R.districtDays&&
   isMainCity(home)&&isMainCity(peer)&&home!==peer&&linked(s,home,peer,true)&&
   !used.has(d.home)&&!used.has(d.peer)&&!leaders.has(d.id)&&Number.isSafeInteger(d.since)&&
   d.since>q.opened&&d.since<=s.campaign.day&&d.since%10===1&&q.progress<=s.campaign.day-d.since+1,'都督任期或辖城无效');
  used.add(d.home);used.add(d.peer);leaders.add(d.id);
 }
 for(const [id,pay] of Object.entries(s.campaign.stipends)){
  const q=pay.career.request;
  if(q?.kind==='district'&&q.progress>0&&q.progress<R.districtDays)fail(leaders.has(id),'缺少都督任命');
 }
}
