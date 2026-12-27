import {BRANCHES,FORM_BRANCH,OFFICER_BRANCHES} from './data/design/battle-branches.mjs';
import {combatType,carriedWeaponTactic,troopTypes} from './troop-equipment.mjs';
import {advanceBonds} from './bond-state.mjs';
import {OFFICER_BY_ID,officerTemplate} from './officer-catalog.mjs';
import {TACTICS_BOOK,specialTacticId} from './tactic-catalog.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {TROOP_TACTIC_REPERTOIRES,FIXED_ACTIONS,SHIP_TACTICS,SHARED_NAVAL_TACTICS} from './data/design/assignments.mjs';
import {tacticPrimaryCategory} from './data/design/tactic-selection.mjs';

// Current fixed configuration. Level and random seed never grant tactics.
export const LEARNING_TROOPS=troopTypes();
export function hasEquipmentAptitudes(u){
 const grades=OFFICER_BY_ID[u.id]?.aptitudes??u.aptitudes;
 return grades?.siege!=null&&grades.ship!=null;
}
export function troopAptitude(u,type=combatType(u)){
 const grades=OFFICER_BY_ID[u.id]?.aptitudes??u.aptitudes;
 const design=TROOP_DESIGNS[type];
 // Older snapshots and the ordinary roster have only land aptitudes.
 const family=design?.equipmentSlot&&!hasEquipmentAptitudes(u)?TROOP_DESIGNS[u.type]?.family:design?.family??type;
 return grades?.[family]??0;
}
export function smallTacticCategory(u){
 const o=OFFICER_BY_ID[u.id]||u;
 return tacticPrimaryCategory(o);
}
export function tacticPools(type){
 const p=TROOP_TACTIC_REPERTOIRES[type],ids=p?[...p.small,...p.large]:[];
 return {low:ids.filter(id=>TACTICS_BOOK[id].learningTier==='low'),high:ids.filter(id=>TACTICS_BOOK[id].learningTier==='high')};
}
const personalOrders=new Map();
export function branchIds(id,type){
 const branch=FORM_BRANCH[type],slots=BRANCHES[branch];
 if(!slots)return [];
 const record=OFFICER_BRANCHES[id]??officerTemplate(id)?.branches;
 // Unlisted generated troops use the first move of their current form.
 if(!record)return [slots[0]];
 if(!personalOrders.has(record))personalOrders.set(record,record.split(' ').map((order,i)=>Array.from(order,n=>BRANCHES[i][Number(n)-1])));
 return personalOrders.get(record)[branch];
}
export function selectedTactics(u,type=u.type){
 const fixed=FIXED_ACTIONS[type]?.[smallTacticCategory(u)];
 if(fixed)return {low:[...fixed.low],high:[...fixed.high]};
 const order=branchIds(u.id,type);
 return {low:order.filter(id=>TACTICS_BOOK[id].learningTier==='low'),high:order.filter(id=>TACTICS_BOOK[id].learningTier==='high'),order:[...order]};
}
export function tacticLearningLimits(u,type=combatType(u)){
 const {low,high}=selectedTactics(u,type);
 return {low:low.length,high:high.length};
}
const catalogLearning=new WeakMap();
function learningRecord(u){
 const officer=OFFICER_BY_ID[u.id];
 if(officer&&catalogLearning.has(officer))return catalogLearning.get(officer);
 const record=JSON.stringify({byTroop:Object.fromEntries(LEARNING_TROOPS.map(type=>[type,selectedTactics(u,type)])),special:!!specialTacticId(u.id)});
 // Edited catalogue entries have their own identity. Generated officers use
 // their saved personal attributes and must be evaluated individually.
 if(officer)catalogLearning.set(officer,record);
 return record;
}
export function createTacticLearning(u){
 return JSON.parse(learningRecord(u));
}
export function learnedTacticIds(u){
 if(!u.tacticLearning)return [];
 const record=u.tacticLearning,type=combatType(u);
 const pool=TROOP_DESIGNS[type]?.category==='equipment'?selectedTactics(u,type):record?.byTroop[type];
 if(!pool)return [];
 const special=record.special&&specialTacticId(u.id);
 return [...(special?[special]:[]),...(pool.order??[...pool.low,...pool.high])];
}
export function initializeTacticLearning(u,seed=0){
 advanceBonds(u,seed);
 u.tacticLearning=createTacticLearning(u);u.tactics=learnedTacticIds(u);return u;
}
export function advanceTacticLearning(u){

 u.tacticLearning=createTacticLearning(u);
 const ids=learnedTacticIds(u);
 u.tactics=ids;
 return [];
}
export function validTacticLearning(u){
 return JSON.stringify(u.tacticLearning)===learningRecord(u);
}

export function learnedWeaponTactic(u){
 const id=carriedWeaponTactic(u);
 return id&&u.tacticLearning&&branchIds(u.id,u.equipment.siege).includes(id)?id:null;
}
// Keep the saved personal branch separate from the actions contributed by
// equipment. Only the troop actually mustered can bring its orders aboard.
export function sharedNavalOrders(u){
 return learnedTacticIds({...u,formType:null}).filter(id=>SHARED_NAVAL_TACTICS.includes(id));
}
export function activeTacticIds(u){
 const ids=learnedTacticIds(u);
 if(!u.tacticLearning)return ids;
 const ship=u.equipment?.ship;
 if(ship&&u.formType===ship)return [...new Set([SHIP_TACTICS[ship],...ids,...sharedNavalOrders(u)])];
 const weapon=learnedWeaponTactic(u);
 if(weapon&&!ids.includes(weapon))ids.push(weapon);
 return ids;
}
export function allLearnedTacticIds(u){
 const ids=activeTacticIds({...u,formType:null});
 if(u.equipment?.ship)ids.push(...activeTacticIds({...u,formType:u.equipment.ship}));
 return [...new Set(ids)];
}
