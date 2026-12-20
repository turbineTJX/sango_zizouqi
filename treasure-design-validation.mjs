import {ANCIENT_TREASURES,THREE_KINGDOMS_MASTERPIECES,ADDITIONAL_TREASURES} from './data/design/treasure-origins.mjs';
import {fieldBondGrade} from './data/design/field-bonds.mjs';
import {TREASURE_BOND_IDS,GEAR_EFFECTS,ENTRY_EFFECTS,TREASURE_RULES,TREASURE_IDS,EYE_ACTIONS,validWeaponBonus} from './data/design/treasures.mjs';
import {TREASURE_INITIAL_HOLDERS} from './data/design/national-scenarios.mjs';
import {STATUS_DEFINITIONS} from './data/design/battle-statuses.mjs';
export function validateTreasureDesigns(tables,check){
 const {treasures:t,treasureRules:r,bonds,officers,domesticActions}=tables;
 check(t&&Object.keys(t).sort().join(',')===[...TREASURE_IDS].sort().join(','),'treasures','宝物目录必须是已接入的唯一目录');
 if(t)for(const [id,d] of Object.entries(t)){
  const path='treasures.'+id,fields=['name','kind','category','description',...(d.kind==='bond'?['bondId','bonus']:d.kind==='attribute'?['attribute','percent']:d.kind==='gear'?['effect']:['status','steps','fraction','cap'])];
  check(d&&Object.keys(d).every(k=>fields.includes(k))&&typeof d.name==='string'&&d.name.length>0&&typeof d.description==='string'&&d.description.length>0&&['book','weapon','horse','armor','medicine'].includes(d.category),path,'宝物字段或类别无效');
  const ref=ADDITIONAL_TREASURES[id];
  if(ref)check(t[ref.art]?.category===d.category&&!ADDITIONAL_TREASURES[ref.art],path,'新增宝物须引用同类图标');
  if(ANCIENT_TREASURES.includes(id))check(!TREASURE_INITIAL_HOLDERS[id]&&d.kind==='bond'&&fieldBondGrade(d.bondId)!=='B',path,'古代珍宝须未发现并提供高档羁绊');
  else if(d.kind==='bond'&&!THREE_KINGDOMS_MASTERPIECES.includes(id))check(fieldBondGrade(d.bondId)==='B',path,'一般三国宝物只提供基础档羁绊');
  if(d.kind==='bond')check(TREASURE_BOND_IDS.includes(d.bondId)&&bonds[d.bondId]?.special==='field'&&d.bonus===1,path,'宝物只可为开放的在场羁绊增加1点');
  else if(d.kind==='attribute')check(d.category==='weapon'&&validWeaponBonus(d.attribute,d.percent),path,'武器须持续提高一项有效属性1%至15%');
  else if(d.kind==='gear')check(d.category!=='weapon'&&Object.hasOwn(GEAR_EFFECTS,d.effect),path,'装备效果无效');
  else{
   check(d.category!=='weapon'&&d.kind==='entry'&&Object.hasOwn(ENTRY_EFFECTS,d.status)&&STATUS_DEFINITIONS[d.status]?.tone==='buff'&&Number.isInteger(d.steps)&&d.steps>0&&d.steps<=8,path,'入场增益或持续时间未接入');
   check(d.status==='shield'?d.fraction===.04&&d.cap===400:d.fraction===undefined&&d.cap===undefined,path,'宝物护盾额度无效');
  }
 }
 check(t&&new Set(Object.values(t).map(d=>d.name)).size===TREASURE_IDS.length,'treasures','宝物名称不能重复');
 check(r&&Object.keys(r).sort().join(',')===Object.keys(TREASURE_RULES).sort().join(',')&&r.version===TREASURE_RULES.version&&r.discoveryChance>=0&&r.discoveryChance<=.02&&r.eyeChance>=r.discoveryChance&&r.eyeChance<=.04&&r.captureChance>=0&&r.captureChance<=.05&&r.plunderChance>=r.captureChance&&r.plunderChance<=.10&&r.discoveryInterval>=30&&r.bondBonus===1&&r.bondCap===3&&r.minimumHolders===2&&r.plunderDamage>=.10&&r.plunderDamage<=1,'treasureRules','宝物强度、获取概率或贡献门槛无效');
 check(EYE_ACTIONS.every(k=>domesticActions[k]),'treasureEye','眼力须引用现有命令');
 for(const [id,row] of Object.entries(TREASURE_INITIAL_HOLDERS))check(t?.[id]&&Object.entries(row).every(([key,v])=>['absentBefore','absentAfter'].includes(key)?Number.isInteger(v):!!officers[v]),'treasureHolders.'+id,'宝物历史归属须引用真实人物');
}
