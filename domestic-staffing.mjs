import {DOMESTIC_STAFFING_RULES as RULES,DOMESTIC_DIRECTIONS} from './data/design/domestic-actions.mjs';
import {BUILDING_DESIGNS} from './data/design/buildings.mjs';

// No focus record means manual management. Local preferences never replace the
// faction-wide tie-break order or confer military command or spending authority.
export const CITY_FOCUS=Object.freeze({
 manual:'手动委任',balanced:'均衡发展',commerce:'重视商业',agriculture:'重视农业',
 military:'重视军事',technology:'重视技术',talent:'重视人才'
});
export const cityFocus=c=>c?.domestic?.focus?.mode??'manual';
// Multiple officers in the same post count as one covered city.
export function staffingCoverage(s,faction){
 const cities=new Set(s.cities.filter(c=>c.owner===faction&&c.citySize!=='small').map(c=>c.id));
 const jobs=s.campaign.domestic.assignments.filter(a=>cities.has(a.cityId));
 const covered=key=>new Set(jobs.filter(a=>a.direction===key).map(a=>a.cityId)).size;
 return {total:cities.size,appointed:jobs.length,covered};
}
// Saves can contain full scheduling notes or approval errors. Only show the
// relevant state in personnel lists, officer details and activity records.
export function domesticWaitingStatus(reason=''){
 if(reason==='本城访贤')return reason;
 if(reason.startsWith('协助'))return reason.includes('待提案')?'协作待批':'协助研究';
 if(reason.startsWith('提案暂缓'))return '提案暂缓';
 if(reason.startsWith('太守缓办'))return '太守缓办';
 if(reason.startsWith('资源冲突'))return '待裁决';
 if(reason.includes('预算不足'))return '预算不足';
 if(reason.includes('钱粮或兵源不足'))return '资源不足';
 if(reason.includes('工地')||reason.includes('施工地点'))return '无可用工地';
 if(reason.startsWith('离间目标'))return '目标失效';
 if(reason.startsWith('围城'))return '围城暂停';
 if(reason.startsWith('手动委任'))return '手动优先';
 if(reason.startsWith('前线')||reason.startsWith('敌军'))return '留守';
 if(reason.includes('暂无值得执行')||reason.startsWith('暂无无需批准'))return '暂无事务';
 if(reason.includes('未扣费用')||reason.includes('暂不能开办'))return '条件变化';
 return '待命';
}
export function focusDirections(mode){
 return mode==='military'?['military','martial']:Object.hasOwn(DOMESTIC_DIRECTIONS,mode)?[mode]:[];
}
export function cityPriority(c,order){
 const first=focusDirections(cityFocus(c));
 return first.length?[...first,...order.filter(d=>!first.includes(d))]:order;
}
export function validCityFocus(c,officers){
 const f=c.domestic.focus;
 return f===undefined||!!f&&c.owner!=='neutral'&&typeof f.mode==='string'&&f.mode!=='manual'&&Object.hasOwn(CITY_FOCUS,f.mode)
  &&Array.isArray(f.excluded)&&new Set(f.excluded).size===f.excluded.length&&f.excluded.every(id=>typeof id==='string'&&Object.hasOwn(officers,id));
}
export const manualDirection=(s,cityId,direction)=>s.campaign.domestic.assignments.some(a=>a.cityId===cityId&&a.direction===direction&&!a.automatic)
 ||s.campaign.domestic.orders.some(q=>q.kind==='assign'&&q.cityId===cityId&&q.direction===direction);

// Expansion is permanent municipal organization. Damage, a blocked road or the
// loss of an external facility never removes an already unlocked appointment.
export function domesticStaffingBonuses(c){
 const levels=Object.keys(BUILDING_DESIGNS).reduce((n,key)=>n+(c[key]||0),0),saved=c.domestic.staffingExpansion;
 return {
  construction:Math.max(saved.construction,Math.min(RULES.constructionBonusMaximum,Math.floor(Math.max(0,levels-RULES.initialBuildingLevels)/RULES.buildingLevelsPerSlot))),
  technology:Math.max(saved.technology,Math.min(RULES.technologyBonusMaximum,Math.floor(new Set(c.domestic.techs).size/RULES.technologiesPerSlot)))
 };
}
export const expandDomesticStaffing=c=>{c.domestic.staffingExpansion=domesticStaffingBonuses(c);};
export const domesticStaffingLimit=c=>c.citySize==='small'?0:Math.min(RULES.maximum,RULES.base+Object.values(domesticStaffingBonuses(c)).reduce((n,v)=>n+v,0));
export function domesticStaffing(s,cityId,direction,{replacing=[]}={}){
 const c=s.cities.find(c=>c.id===cityId),assigned=new Set(),reserved=new Set();
 for(const a of s.campaign.domestic.assignments)if(a.cityId===cityId&&a.direction===direction)assigned.add(a.officerId);
 // A replacement command releases that person's old reservation, not their
 // actual appointment. A waiting change still occupies its original job.
 for(const q of s.campaign.domestic.orders)if(q.kind==='assign'&&q.cityId===cityId&&q.direction===direction)for(const id of q.officerIds)if(!replacing.includes(id)&&!assigned.has(id))reserved.add(id);
 const limit=domesticStaffingLimit(c),used=new Set([...assigned,...reserved]);
 return {assigned:assigned.size,reserved:reserved.size,used:used.size,limit,remaining:Math.max(0,limit-used.size),officerIds:used};
}
export function domesticAssignmentError(s,cityId,direction,officerIds){
 const c=s.cities.find(c=>c.id===cityId);if(!c||!DOMESTIC_DIRECTIONS[direction])return '内政方向无效';
 const slots=domesticStaffing(s,cityId,direction,{replacing:officerIds});
 return new Set([...slots.officerIds,...officerIds]).size>slots.limit?`${c.name}${DOMESTIC_DIRECTIONS[direction]}人数已达上限（${slots.limit}人，含待执行委任），请减少人选或先解除委任`:null;
}
export function validDomesticStaffingExpansion(c){
 const x=c.domestic.staffingExpansion;
 return !!x&&Object.keys(x).sort().join(',')==='construction,technology'&&Number.isSafeInteger(x.construction)&&x.construction>=0&&x.construction<=RULES.constructionBonusMaximum&&Number.isSafeInteger(x.technology)&&x.technology>=0&&x.technology<=RULES.technologyBonusMaximum;
}
