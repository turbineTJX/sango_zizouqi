import {emptyEquipment} from './troop-equipment.mjs';
import {OFFICER_BY_ID,officerProfile} from './officer-catalog.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {initializeTacticLearning} from './tactic-learning.mjs';
import {officerStratagems,commanderStratagems} from './stratagems.mjs';

// Automatic appointment must consider commands that the leader cannot supply.
// Explicit appointments in campaigns and player-managed armies stay untouched.
export function chooseArmyAdvisor(army) {
  const known=new Set(officerStratagems(army.leader));
  const added=u=>commanderStratagems({id:u.id,role:'advisor'}).filter(key=>!known.has(key)).length;
  return [...army.units].filter(u=>u.troops>0).sort((a,b)=>added(b)-added(a)||b.intellect-a.intellect||a.id.localeCompare(b.id))[0]?.id;
}
export const TACTICS = { balanced: '稳健', aggressive: '激进', defensive: '防守' };
export function makeOfficer(id, troops = 3000, index = 0, level = 1, learningSeed = 521200, initialType) {
  const source=OFFICER_BY_ID[id];
  if(!Object.hasOwn(OFFICER_BY_ID,id))throw new Error('未知武将');
  const unit={...officerProfile(id),id,name:source.name,courtesy:source.courtesy,leadership:source.leadership,force:source.force,intellect:source.intellect,politics:source.politics,charm:source.charm,
    skill:source.skill,type:initialType||source.type,equipment:structuredClone(source.equipment||emptyEquipment()),formation:source.formation,trait:source.trait,
    troops,wounded:0,first:index<6,loyalty:100,level,merit:0};
  if(!Number.isInteger(level)||level<1||level>10)throw new Error('武将等级须为 1～10');
  if(!Number.isSafeInteger(troops)||troops<0||troops>troopCapacity(unit))throw new Error(`${unit.name}带兵须为 0～${troopCapacity(unit)} 人`);
  initializeTacticLearning(unit,learningSeed);
  return unit;
}
