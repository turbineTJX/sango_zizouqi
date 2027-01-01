import {BUILDING_DESIGNS,AUXILIARY_BUILDINGS} from './data/design/buildings.mjs';

// Site-local reads must not load watchtower placement or modify the world.
export const DURABLE_BUILDINGS={...BUILDING_DESIGNS,...AUXILIARY_BUILDINGS};
export const buildingUnitHp=key=>DURABLE_BUILDINGS[key].durability;
export const completedLevel=(c,key,siteId)=>AUXILIARY_BUILDINGS[key]?(siteId===c.id&&c.domestic.techs.includes('watchtower')?c.domestic.techs.includes('beaconNetwork')?2:1:0):siteId===c.id?Math.max(0,c[key]-(c.domestic.buildingSites[key]||[]).length):(c.domestic.buildingSites[key]||[]).filter(id=>id===siteId).length;
export const completedBuildingHp=(c,key,siteId=c.id)=>(key==='walls'&&siteId===c.id&&c.citySize!=='small'?12000:0)+completedLevel(c,key,siteId)*buildingUnitHp(key);
export const buildingDurability=(c,key,siteId=c.id)=>c.buildings?.[key]?.[siteId]||{hp:0,maxHp:0};
export const gateDurability=c=>buildingDurability(c,'walls');

// Completed levels can change administrator while a paid expansion is
// suspended. The receipt describes the one level added to the remaining
// structure. A repair instead starts at the actual damage on the work order.
export function completedWorkDurability(c,project){
 const {key,siteId,mode,startedHp}=project;
 const {hp,maxHp}=buildingDurability(c,key,siteId);
 return {mode,beforeHp:mode==='build'?maxHp-buildingUnitHp(key):startedHp,afterHp:hp,maxHp};
}

export function buildingWorkMode(c,key,siteId=c.id){
 const a=buildingDurability(c,key,siteId);
 return a.maxHp>completedBuildingHp(c,key,siteId)?'resume':a.hp<a.maxHp?'repair':'build';
}
