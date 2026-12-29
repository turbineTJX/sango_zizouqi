import {RULES_VERSION} from './combat-rules.mjs';
import {OFFICER_BY_ID,officerProfile,PROFILE_FIELDS,RELATION_LIST_FIELDS} from './officer-catalog.mjs';
import {generatedOfficer,validGeneratedOfficer} from './generated-officers.mjs';
import {TROOPS} from './unit-stats.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {validLoadout} from './tactics.mjs';
import {validTacticLearning} from './tactic-learning.mjs';
import {validEquipment} from './troop-equipment.mjs';
import {validTreasureLoadout} from './treasure-equipment.mjs';
import {validBondGrowth} from './bonds.mjs';
import {validRetreatAt} from './battle-retreat.mjs';
import {meritNeeded} from './progression.mjs';

export const requireSave = (condition, message = '存档数据损坏') => { if (!condition) throw new Error(message); };
export const saveInteger = (v, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const saveText = (v, max = 250) => typeof v === 'string' && v.length <= max && !/[<>"'&]/.test(v);

export const SAVE_VERSION=2;
// Only SP11 snapshots changed the active personal tactics and formation partners.
export const officerDataVersion=library=>Array.isArray(library?.officers)&&library.officers.some(o=>o?.s11Edition)?12:5;

export function validateSaveHeader(value){
  requireSave(value?.version===SAVE_VERSION,'存档版本不兼容，请重新开始');
  requireSave(value.rulesVersion===RULES_VERSION,'存档不是当前规则版本，请重新开始');
  requireSave(value.officerDataVersion===officerDataVersion(value.officerLibrary),'存档不是当前武将数据版本，请重新开始');
  requireSave(saveInteger(value.turn)&&value.turn>0&&saveInteger(value.seed),'存档日期或种子无效');
}

export function validateSavedOfficer(u, {strategic=false, combat=false}={}) {
  requireSave(validTacticLearning(u),'战法学习记录无效');
  requireSave(validLoadout({...u,formType:null},u.tactics)||validLoadout(u,u.tactics),'战法配置无效');
  requireSave(validTreasureLoadout(u),'宝物装备无效');
  requireSave(validEquipment(u.equipment),'携带装备无效');
  requireSave(u && TROOPS[u.type]?.category==='troop' && ['front', 'middle', 'back', 'left', 'right'].includes(u.formation) && saveInteger(u.troops) && saveInteger(u.wounded) && typeof u.first === 'boolean', '武将数据无效');
  requireSave(u.retreatAt===undefined||validRetreatAt(u.retreatAt),'撤离设置无效');
  requireSave(u.meritCapacity===undefined||saveInteger(u.meritCapacity,troopCapacity({...u,level:10}))&&u.meritCapacity>troopCapacity(u),'降级整编上限无效');
  requireSave(u.troops+u.wounded<=(u.meritCapacity||troopCapacity(u)),'现役与伤兵总数超过武将带兵上限');
  const profile=generatedOfficer(u)||officerProfile(u.id);
  for(const key of PROFILE_FIELDS)requireSave(u[key]===profile[key],'武将人物资料不匹配');
  const relation=u.relations;
  requireSave(relation&&typeof relation==='object'&&!Array.isArray(relation)&&Object.keys(relation).length===6,'人物关系数据无效');
  for(const key of ['fatherId','motherId'])requireSave(relation[key]===profile.relations[key],'人物关系数据无效');
  for(const key of RELATION_LIST_FIELDS)requireSave(Array.isArray(relation[key])&&relation[key].length===profile.relations[key].length&&relation[key].every((id,i)=>id===profile.relations[key][i]),'人物关系数据无效');
  requireSave(validBondGrowth(u),'羁绊成长数据无效');
  requireSave(saveInteger(u.level,10)&&u.level>=1&&saveInteger(u.merit)&&(u.level===10||u.merit<meritNeeded(u.level)),'武将等级或功绩无效');
  requireSave(u.skillRouteType===undefined||Object.hasOwn(TROOPS,u.skillRouteType),'通用技能路线无效');
  if (Object.hasOwn(OFFICER_BY_ID,u.id)) {
    const source=OFFICER_BY_ID[u.id];
    const keys=['name','courtesy','leadership','force','intellect','politics','charm','skill','trait'];
    requireSave(u.loyalty===100,'武将基础数据不匹配');
    for(const key of keys)requireSave(u[key]===source[key],'武将基础数据不匹配');
  } else {
    requireSave(strategic&&validGeneratedOfficer(u)||(combat && /^g-[a-z]+-\d$/.test(u.id)) && saveText(u.name, 20) && saveText(u.skill) && saveInteger(u.leadership, 100) && saveInteger(u.force, 100) && saveInteger(u.intellect, 100) && saveInteger(u.politics,100), '守军或随机贼将数据无效');
  }
  for(const key of ['spoilsGold','spoilsGrain'])requireSave(u[key]===undefined||saveInteger(u[key]),'战利品须为非负整数');
}
