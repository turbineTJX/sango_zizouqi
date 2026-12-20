import {FIELD_BONDS} from './field-bonds.mjs';
// One physical instance per world; both modes read this authoritative catalogue.
export const TREASURE_RULES=Object.freeze({version:4,discoveryChance:.02,eyeChance:.04,captureChance:.05,plunderChance:.10,discoveryInterval:30,bondBonus:1,bondCap:3,minimumHolders:2,plunderDamage:.10});
export const WEAPON_ATTRIBUTES=Object.freeze({attack:'攻击',attackSpeed:'攻速',martialPower:'武技威力',strategyPower:'谋略威力',discipline:'军纪'});
export const validWeaponBonus=(attribute,percent)=>Object.hasOwn(WEAPON_ATTRIBUTES,attribute)&&Number.isInteger(percent)&&percent>=1&&percent<=15;
export const attributeWeapon=(name,attribute,percent)=>({name,category:'weapon',kind:'attribute',attribute,percent,description:`装备期间，本队${WEAPON_ATTRIBUTES[attribute]}提高${percent}%。`});
const entry=(name,status,steps,description,category,budget={})=>({name,kind:'entry',status,steps,category,description:'本队每场首次实际上场时'+description+'；每场一次。',...budget});
export const GEAR_EFFECTS=Object.freeze({
 march:'装备期间移速增加25个百分点，每回合最多移动1格。',
 study:'装备期间谋略威力、军纪各提高10%。',
 aid:'每场一次，回合开始有可救伤兵且现役不超过八成时，救治初始兵力6%、最多600名伤兵。',
});
export const gear=(name,category,effect)=>({name,category,kind:'gear',effect,description:GEAR_EFFECTS[effect]});
export const ENTRY_EFFECTS=Object.freeze({
 rapidAdvance:'获得突进，移动力+1，无视普通拦截，枪兵仍可拦截骑兵',
 resolve:'获得坚定，免疫新的眩晕、混乱与封技',
 shield:'获得护盾，额度为初始兵力4%、最多400',
 ward:'获得减伤，直接伤害降低20%',
});
export function entryTreasure(name,category,status,steps){
 return entry(name,status,steps,ENTRY_EFFECTS[status]+'，持续'+steps+'回合',category,status==='shield'?{fraction:.04,cap:400}:{});
}
export function bondTreasure(name,category,bondId){
 const label=FIELD_BONDS[bondId].name;
 return {name,category,kind:'bond',bondId,bonus:TREASURE_RULES.bondBonus,
  description:'装备者原有'+label+' 1 或 2 点时，'+label+' +1。同方同项宝物合计最多 +1，至少两名持有者在场才激活。'};
}
export const TREASURE_DESIGNS=Object.freeze({
 redFirmament:bondTreasure('赤霄剑','weapon','bondVanguard'),
 darkSteel:bondTreasure('湛卢剑','weapon','bondEscape'),
 greatEdge:bondTreasure('泰阿剑','weapon','bondMight'),
 artOfWar:bondTreasure('孙子兵法','book','bondStrategist'),
 sixTeachings:bondTreasure('六韬','book','bondRider'),
 threeStrategies:bondTreasure('三略','book','bondFleet'),
 weiliao:bondTreasure('尉缭子','book','bondSiege'),
 mozi:bondTreasure('墨子','book','bondFortress'),
 skyHalberd:attributeWeapon('方天画戟','attack',12),
 greenDragon:attributeWeapon('青龙偃月刀','attack',10),
 serpentSpear:attributeWeapon('丈八蛇矛','attackSpeed',15),
 blueSteel:attributeWeapon('青釭剑','martialPower',10),
 heavenSword:attributeWeapon('倚天剑','attack',8),
 ancientBlade:attributeWeapon('古锭刀','attack',9),
 twinSwords:attributeWeapon('双股剑','discipline',10),
 legendaryBow:attributeWeapon('养由基弓','attack',10),
 brightArmor:entryTreasure('明光铠','armor','shield',8),
 redHare:gear('赤兔','horse','march'),
 dillu:gear('的卢','horse','march'),
 shadow:entryTreasure('绝影','horse','rapidAdvance',3),
 yellowLightning:gear('爪黄飞电','horse','march'),
 medicineBook:gear('青囊书','medicine','aid'),
 mengde:gear('孟德新书','book','study'),
 peaceBook:entryTreasure('太平要术','book','resolve',6),
 sevenStarBlade:attributeWeapon('七星宝刀','discipline',12),
 ganjiang:bondTreasure('干将','weapon','bondDuel'),
 moye:bondTreasure('莫邪','weapon','bondDefiant'),
 hundredSteel:attributeWeapon('百辟刀','attack',8),
 wuHook:attributeWeapon('吴钩','attackSpeed',10),
 ringPommel:attributeWeapon('环首刀','attack',6),
 serratedBlade:attributeWeapon('锯齿刀','attack',7),
 twinIronHalberds:bondTreasure('双铁戟','weapon','bondTiger'),
 ironSerpent:bondTreasure('铁脊蛇矛','weapon','bondVeteran'),
 threePointBlade:bondTreasure('三尖刀','weapon','bondHalberd'),
 phoenixBeak:attributeWeapon('凤嘴刀','martialPower',8),
 eyebrowBlade:attributeWeapon('眉尖刀','attackSpeed',8),
 goldenLance:attributeWeapon('金马槊','martialPower',9),
 liGuangBow:bondTreasure('李广弓','weapon','bondArcher'),
 luBuBow:attributeWeapon('吕布之弓','attack',12),
 dongHuBow:attributeWeapon('东胡飞弓','attackSpeed',8),
 tanBow:attributeWeapon('檀弓','attack',6),
 meteorHammer:attributeWeapon('流星锤','martialPower',8),
 whiteFeatherFan:attributeWeapon('白羽扇','strategyPower',12),
 whiteDragon:gear('白龙','horse','march'),
 dayuan:gear('大宛马','horse','march'),
 guoxia:entryTreasure('果下马','horse','resolve',5),
 whiteHorse:gear('白马','horse','march'),
 liangzhou:entryTreasure('凉州马','horse','ward',6),
 fourWheels:entryTreasure('四轮车','horse','ward',6),
 wuzi:bondTreasure('吴子','book','bondSpear'),
 simaArt:bondTreasure('司马法','book','bondDebate'),
 sunBin:bondTreasure('孙膑兵法','book','bondAmbush'),
 twentyFour:bondTreasure('兵法二十四篇','book','bondMinister'),
 hanFeizi:gear('韩非子','book','study'),
 guanzi:entryTreasure('管子','book','ward',6),
 shangJun:entryTreasure('商君书','book','resolve',6),
 warStates:gear('战国策','book','study'),
 coldDamage:gear('伤寒杂病论','medicine','aid'),
 clearPeace:entryTreasure('太平清领道','medicine','resolve',6),
 dunjia:entryTreasure('遁甲天书','book','rapidAdvance',4),
 westernShuMap:entryTreasure('西蜀地形图','book','rapidAdvance',3),
 southernMap:bondTreasure('平蛮指掌图','book','bondTerrain'),
 mirrorArmor:entryTreasure('镜铠','armor','shield',8),
 goldenArmor:entryTreasure('黄金铠','armor','ward',8),
 silverArmor:entryTreasure('白银铠','armor','ward',6),
 linkedArmor:entryTreasure('连环铠','armor','shield',6),
 dragonScaleArmor:entryTreasure('龙鳞铠','armor','ward',8),
 phoenixRobe:gear('凤凰羽衣','armor','aid'),
 imperialSeal:entryTreasure('玉玺','book','resolve',8),
 bronzeBird:gear('铜雀','book','study')
});
// Only bonds with a designated treasure are available in the editor.
export const TREASURE_BOND_IDS=Object.freeze(Object.values(TREASURE_DESIGNS).filter(d=>d.kind==='bond').map(d=>d.bondId));
export const TREASURE_IDS=Object.freeze(Object.keys(TREASURE_DESIGNS));
export const treasureDesign=(id,context)=>context?.treasureDesigns?.[id]||TREASURE_DESIGNS[id]||null;
export const validTreasureId=id=>id===null||id===undefined||Object.hasOwn(TREASURE_DESIGNS,id);
export const EYE_ACTIONS=Object.freeze(['fair','merchants','build_farm','store','inspect','repair','patrol','build_drill','explore','craftsmen','hire','persuade']);
export const TREASURE_HIDE_REGIONS=Object.freeze({weapon:['关中','中原'],book:['中原','荆州','江东','巴蜀'],armor:['中原','关中'],horse:['关中','中原','荆州'],medicine:['中原','荆州','江东','巴蜀']});
export const DISCOVERY_CATEGORIES=Object.freeze({commerce:['weapon','armor','horse','book'],agriculture:['weapon','book'],military:['book','armor'],martial:['weapon','armor'],technology:['book','medicine'],talent:['book','medicine','weapon']});
export default {schemaVersion:1,id:'treasures',name:'宝物一览表',integration:'integrated',records:TREASURE_IDS.map(id=>({id,...TREASURE_DESIGNS[id]}))};
