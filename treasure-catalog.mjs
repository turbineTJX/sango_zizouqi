import {ADDITIONAL_TREASURES} from './data/design/treasure-origins.mjs';
import {validBondBonus,TREASURE_BOND_IDS,bondTreasure,TREASURE_DESIGNS,TREASURE_IDS,gear,entryTreasure,GEAR_EFFECTS,ENTRY_EFFECTS,attributeWeapon,validWeaponBonus} from './data/design/treasures.mjs';

export const TREASURE_EFFECTS=Object.freeze({rapidAdvance:'突进',resolve:'坚定',shield:'护盾',ward:'减伤',march:'移速',study:'谋略与军纪',aid:'受伤救治'});
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[<>\u0000-\u001f]/.test(v);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function validateTreasureCatalog(input){
 if(!input||Array.isArray(input)||Object.keys(input).sort().join()!==[...TREASURE_IDS].sort().join())throw Error('宝物目录须包含全部'+TREASURE_IDS.length+'件宝物');
 const result={},names=new Set();
 for(const id of TREASURE_IDS){
  const d=input[id],fail=message=>{throw Error((TREASURE_DESIGNS[id].name||id)+'：'+message);};
  if(!d||!text(d.name,30)||!text(d.description,500))fail('名称或效果说明无效');
  if(/["'&]/.test(d.name))fail('名称不能包含引号或&符号');
  if(d.name!==d.name.trim()||names.has(d.name))fail('名称不能重复或带首尾空格');names.add(d.name);
  if(d.category!==TREASURE_DESIGNS[id].category)fail('装备类别不能变更');
  const fields=['name','kind','category','description',...(d.kind==='bond'?['bondId','bonus']:d.kind==='attribute'?['attribute','percent']:d.kind==='gear'?['effect']:['status','steps',...(d.status==='shield'?['fraction','cap']:[])])];
  if(Object.keys(d).some(k=>!fields.includes(k)))fail('含有未接入字段');
  if(d.kind==='bond'){
   if(!TREASURE_BOND_IDS.includes(d.bondId)||!validBondBonus(d.bonus))fail('宝物只可为一种在场羁绊增加1至3点');
  }else if(d.kind==='attribute'){
   if(d.category!=='weapon'||!validWeaponBonus(d.attribute,d.percent))fail('武器属性增幅须为1%至15%的整数');
  }else if(d.kind==='gear'){
   if(d.category==='weapon'||!Object.hasOwn(GEAR_EFFECTS,d.effect))fail('装备效果无效');
  }else{
   if(d.category==='weapon'||d.kind!=='entry'||!Object.hasOwn(ENTRY_EFFECTS,d.status)||!Number.isInteger(d.steps)||d.steps<1||d.steps>8)fail('入场增益或持续时间无效');
   if(d.status==='shield'&&(d.fraction!==.04||d.cap!==400))fail('护盾须为4%、上限400');
  }
  result[id]=d.kind==='attribute'?attributeWeapon(d.name,d.attribute,d.percent):d.kind==='gear'?gear(d.name,d.category,d.effect):d.kind==='entry'?entryTreasure(d.name,d.category,d.status,d.steps):bondTreasure(d.name,d.category,d.bondId,d.bonus);
 }
 return result;
}
export function changeTreasureEffect(d,kind,effect,value=kind==='bond'?d.bonus??1:4){
 const allowed=d.category==='weapon'?['attribute','bond']:['entry','gear','bond'];
 if(!allowed.includes(kind))throw Error('该装备类别不支持此效果');
 if(kind==='bond'){
  if(!TREASURE_BOND_IDS.includes(effect))throw Error('该羁绊不接受宝物加点');
  return bondTreasure(d.name,d.category,effect,value);
 }
 if(kind==='attribute')return attributeWeapon(d.name,effect,value);
 if(Object.hasOwn(GEAR_EFFECTS,effect))return gear(d.name,d.category,effect);
 if(!Object.hasOwn(ENTRY_EFFECTS,effect))throw Error('该效果已退出正式状态表');
 return entryTreasure(d.name,d.category,effect,value);
}
export const treasureCatalog=s=>s?.treasureDesigns||TREASURE_DESIGNS;
export function installTreasureCatalog(s,input){
 const catalog=validateTreasureCatalog(input);
 const custom=!same(catalog,TREASURE_DESIGNS);
 function visit(o){
  if(!o||typeof o!=='object')return;
  if(o.sides){if(custom)o.treasureDesigns=structuredClone(catalog);else delete o.treasureDesigns;}
  if(o.name&&o.id&&(Array.isArray(o.treasureIds)||o.treasureId)){
   const ids=o.treasureIds||[o.treasureId];
   if(custom&&ids.length)o.treasureDesigns=Object.fromEntries(ids.map(id=>[id,structuredClone(catalog[id])]));else delete o.treasureDesigns;
  }
  for(const [key,v] of Object.entries(o))if(key!=='treasureDesigns')visit(v);
 }
 if(custom)s.treasureDesigns=catalog;else delete s.treasureDesigns;
 visit(s);return s;
}
// Unit snapshots contain only their equipment; worlds and battle snapshots keep
// the complete catalogue. No process-wide mutable catalogue is used.
export function validateTreasureSnapshots(s){
 const root=s.treasureDesigns?validateTreasureCatalog(s.treasureDesigns):TREASURE_DESIGNS;
 function visit(o,catalog,isRoot=false){
  if(!o||typeof o!=='object')return;
  if(o.sides&&o.treasureDesigns){catalog=validateTreasureCatalog(o.treasureDesigns);if(s.treasureDesigns&&!same(catalog,root))throw Error('战场与世界宝物配置不一致');}
  const ids=Array.isArray(o.treasureIds)?o.treasureIds:o.treasureId?[o.treasureId]:[];
  if(!isRoot&&!o.sides&&o.treasureDesigns){
   if(Object.keys(o.treasureDesigns).sort().join()!==[...ids].sort().join()||ids.some(id=>!same(o.treasureDesigns[id],catalog[id])))throw Error('武将宝物配置与存档不一致');
  }else if(o.name&&o.id&&ids.some(id=>!same(catalog[id],TREASURE_DESIGNS[id]))&&!o.treasureDesigns)throw Error('武将缺少宝物配置');
  for(const [key,v] of Object.entries(o))if(key!=='treasureDesigns')visit(v,catalog);
 }
 visit(s,root,true);return s;
}
// v2 editor packs stored all 70 items, including the defaults from rules 166.
// Upgrade untouched effects and preserve renames. Never rewrite saved battles.
const defaults166={
 redFirmament:'attack',darkSteel:'discipline',greatEdge:'martialPower',ganjiang:'attackSpeed',moye:'strategyPower',
 twinIronHalberds:'discipline',ironSerpent:'martialPower',threePointBlade:'attackSpeed',liGuangBow:'attack',
 artOfWar:'resolve',sixTeachings:'ward',threeStrategies:'shield',weiliao:'resolve',mozi:'ward',wuzi:'rapidAdvance',
 simaArt:'shield',sunBin:'rapidAdvance',twentyFour:'resolve',southernMap:'ward',
};
const retiredBonds=new Set(['bondEscort','bondSong','bondCrusher','bondSwift','bondPower','bondFinisher','bondScholar',
 'bondSteady','bondArmor','bondSiegebreak','bondHaste','bondMuster','bondBulwark','bondAntiHorse','bondSkirmish','bondVolley','bondRaid','bondSpread']);
const defaults168={
 wuzi:'bondSpear',sixTeachings:'bondRider',threeStrategies:'bondFleet',simaArt:'bondHalberd',weiliao:'bondSiege',
};
const defaults167={
 ...defaults168,
 redFirmament:'bondVanguard',darkSteel:'bondEscape',ganjiang:'bondDuel',artOfWar:'bondStrategist',
 mozi:'bondFortress',simaArt:'bondDebate',sunBin:'bondAmbush',threePointBlade:'bondHalberd',southernMap:'bondTerrain',
 legendaryBow:attributeWeapon('','attack',10),imperialSeal:entryTreasure('','book','resolve',8),
 hanFeizi:gear('','book','study'),warStates:gear('','book','study'),guanzi:entryTreasure('','book','ward',6),
 shangJun:entryTreasure('','book','resolve',6),
};
// v6 was the first pack in which the number of points could be customized.
// Match the old bond and value together, and preserve the user's name.
const changedV6={
 greatEdge:3,artOfWar:3,legendaryBow:3,imperialSeal:3,sixTeachings:2,mozi:2,moye:2,
 threeStrategies:2,guanzi:2,sunBin:2,
 simaArt:2,hanFeizi:2,warStates:2,zhugeCrossbow:2,qinScore:2,burntZither:2,
};
function expandLegacyCatalogue(items,version){
 if(!items||typeof items!=='object'||Array.isArray(items))throw Error('旧宝物配置无效');
 if(version<4){
  const previous=TREASURE_IDS.filter(id=>!Object.hasOwn(ADDITIONAL_TREASURES,id));
  if(Object.keys(items).length!==previous.length||!previous.every(id=>Object.hasOwn(items,id)))throw Error('旧宝物配置须包含原有全部70件');
  for(const id of Object.keys(ADDITIONAL_TREASURES))items[id]=structuredClone(TREASURE_DESIGNS[id]);
 }
 const oldDefaults=version>=5?{}:version===4?defaults168:defaults167;
 for(const id of TREASURE_IDS){
  if(version===6&&!Object.hasOwn(changedV6,id))continue;
  const current=TREASURE_DESIGNS[id],old=oldDefaults[id]??(id==='greatEdge'?'bondMight':current.bondId);
  if(!old)continue;
  const d=items[id],before=typeof old==='string'?bondTreasure('',current.category,old,version===6?changedV6[id]:1):old;
  if(d&&text(d.description,500)&&Object.keys(before).length===Object.keys(d).length&&
   Object.keys(before).every(k=>Object.hasOwn(d,k)&&(['description','name'].includes(k)||before[k]===d[k])))items[id]={...TREASURE_DESIGNS[id],name:d.name};
 }
}
// Only migrate unchanged pre-v8 effects. Custom names survive the upgrade.
const defaultsV7={
 phoenixRobe:gear('','armor','aid'),goddess:entryTreasure('','book','resolve',3),
 fireKnives:attributeWeapon('','attackSpeed',6),tigerBow:attributeWeapon('','attack',6),
 coldDamage:gear('','medicine','aid')
};
export function validateTreasurePack(input){
 if(input?.format!=='sango-treasure-pack'||![2,3,4,5,6,7,8].includes(input.version)||Object.keys(input).some(k=>!['format','version','treasures'].includes(k)))throw Error('宝物配置文件版本无效');
 const items=structuredClone(input.treasures);
 // Only migrate editor configurations. Battle snapshots use the new rules version.
 const replacements={haste:'march',nexus:'study',regrowth:'aid',camp:'ward',bulwark:'ward',phase:'rapidAdvance'};
 for(const [id,d] of Object.entries(items||{})){
  if(d?.kind!=='entry'||!Object.hasOwn(replacements,d.status))continue;
  const aid=d.status==='regrowth';
  const allowed=['name','description','category','kind','status','steps',...(aid?['fraction','cap','totalFraction','totalCap']:[])];
  if(!text(d.description,500)||Object.keys(d).some(k=>!allowed.includes(k))||!Number.isInteger(d.steps)||d.steps<1||d.steps>(aid?6:8)
   ||aid&&(d.fraction!==.01||d.cap!==100||d.totalFraction!==.06||d.totalCap!==600))throw Error('旧宝物配置无效');
  items[id]=changeTreasureEffect(d,'entry',replacements[d.status],d.steps);
 }
 if(input.version===2)for(const [id,item] of Object.entries(items||{})){
  const current=TREASURE_DESIGNS[id];
  if(!item||!current||current.category!==item.category||!text(item.description,500))continue;
  const oldBond=item.kind==='bond'&&item.bonus===1&&retiredBonds.has(item.bondId)&&
   Object.keys(item).every(k=>['name','category','kind','description','bonus','bondId'].includes(k));
  const effect=defaults166[id],previous=effect&&(item.category==='weapon'?attributeWeapon(item.name,effect,8):entryTreasure(item.name,item.category,effect,4));
  if(oldBond||previous&&Object.keys(previous).length===Object.keys(item).length&&Object.keys(previous).every(k=>previous[k]===item[k])){
   items[id]={...current,name:item.name};
  }
 }
 if(input.version<7)expandLegacyCatalogue(items,input.version);
 if(input.version<8)for(const [id,previous] of Object.entries(defaultsV7)){
  const item=items[id];
  if(item&&Object.keys(item).length===Object.keys(previous).length&&
    Object.keys(previous).every(k=>k==='name'?Object.hasOwn(item,k):previous[k]===item[k]))
   items[id]={...TREASURE_DESIGNS[id],name:item.name};
 }
 return {format:'sango-treasure-pack',version:8,treasures:validateTreasureCatalog(items)};
}
export const defaultTreasurePack=()=>({format:'sango-treasure-pack',version:8,treasures:structuredClone(TREASURE_DESIGNS)});
