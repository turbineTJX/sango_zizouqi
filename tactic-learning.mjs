import {combatType,allowedFormTypes,troopTypes} from './troop-equipment.mjs';
import {advanceBonds} from './bonds.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {TACTICS_BOOK,specialTacticId} from './tactics.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {TROOP_TACTIC_REPERTOIRES,FIXED_ACTIONS} from './data/design/assignments.mjs';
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
// A high aptitude still improves combat stats. It never adds a second ordinary action.
export function selectedTactics(u,type=u.type){
 const {low,high}=FIXED_ACTIONS[type][smallTacticCategory(u)];
 return {low:[...low],high:[...high]};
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
 return [...(special?[special]:[]),...pool.low,...pool.high];
}
export function initializeTacticLearning(u,seed=0){
 advanceBonds(u,seed);
 u.tacticLearning=createTacticLearning(u);u.tactics=learnedTacticIds(u);return u;
}
export function advanceTacticLearning(u){
 const order=u.tactics||[];
 u.tacticLearning=createTacticLearning(u);
 const ids=learnedTacticIds(u);
 u.tactics=[...order.filter(id=>ids.includes(id)),...ids.filter(id=>!order.includes(id))];
 return [];
}
export function validTacticLearning(u){
 return JSON.stringify(u.tacticLearning)===learningRecord(u);
}

export function allLearnedTacticIds(u){return [...new Set(allowedFormTypes(u).flatMap(type=>learnedTacticIds({...u,formType:type===u.type?null:type})))];}
