import {BOND_DESIGNS} from './bonds.mjs';
// One physical instance per world; both modes read this authoritative catalogue.
export const TREASURE_RULES=Object.freeze({version:4,discoveryChance:.02,eyeChance:.04,captureChance:.05,plunderChance:.10,discoveryInterval:30,bondBonus:1,bondCap:3,totalBondCap:6,minimumHolders:[1,3,6],plunderDamage:.10});
const bond=(name,bondId)=>({name,kind:'bond',bondId,bonus:1,category:'book',description:'已获得的'+BOND_DESIGNS[bondId].name+'羁绊贡献增加1点，单项最多3点、个人合计最多6点；第二档至少3名、最高档至少6名真实在场持有者。'});
export const WEAPON_ATTRIBUTES=Object.freeze({attack:'攻击',attackSpeed:'攻速',martialPower:'武技威力',strategyPower:'谋略威力',discipline:'军纪'});
export const validWeaponBonus=(attribute,percent)=>Object.hasOwn(WEAPON_ATTRIBUTES,attribute)&&Number.isInteger(percent)&&percent>=1&&percent<=15;
export const attributeWeapon=(name,attribute,percent)=>({name,category:'weapon',kind:'attribute',attribute,percent,description:`装备期间，本队${WEAPON_ATTRIBUTES[attribute]}提高${percent}%。`});
const entry=(name,status,steps,description,category,budget={})=>({name,kind:'entry',status,steps,category,description:'本队每场首次实际上场时'+description+'；每场一次。',...budget});
export const TREASURE_DESIGNS=Object.freeze({
 redFirmament:{...bond('赤霄剑','bondPower'),category:'weapon'},
 darkSteel:{...bond('湛卢剑','bondEscort'),category:'weapon'},
 greatEdge:{...bond('泰阿剑','bondFinisher'),category:'weapon'},
 artOfWar:bond('孙子兵法','bondScholar'),
 sixTeachings:bond('六韬','bondEscort'),
 threeStrategies:bond('三略','bondSteady'),
 weiliao:bond('尉缭子','bondArmor'),
 mozi:bond('墨子','bondSiegebreak'),
 skyHalberd:attributeWeapon('方天画戟','attack',12),
 greenDragon:attributeWeapon('青龙偃月刀','attack',10),
 serpentSpear:attributeWeapon('丈八蛇矛','attackSpeed',15),
 blueSteel:attributeWeapon('青釭剑','martialPower',10),
 heavenSword:attributeWeapon('倚天剑','attack',8),
 ancientBlade:attributeWeapon('古锭刀','attack',9),
 twinSwords:attributeWeapon('双股剑','discipline',10),
 legendaryBow:attributeWeapon('养由基弓','attack',10),
 brightArmor:entry('明光铠','shield',8,'获得护盾，额度为初始兵力4%、最多400，持续8回合','armor',{fraction:.04,cap:400}),
 redHare:entry('赤兔','haste',8,'获得疾行，移速增加25个百分点，每回合最多移动1格，持续8回合','horse'),
 dillu:entry('的卢','haste',8,'获得疾行，移速增加25个百分点，每回合最多移动1格，持续8回合','horse'),
 shadow:entry('绝影','phase',3,'获得穿阵，暂时无视敌方拦截，持续3回合；不免俘','horse'),
 yellowLightning:entry('爪黄飞电','haste',6,'获得疾行，移速增加25个百分点，每回合最多移动1格，持续6回合','horse'),
 medicineBook:entry('青囊书','regrowth',6,'获得休整，每回合救治初始兵力1%、最多100名已有伤兵，6回合累计最多6%且不超过600','medicine',{fraction:.01,cap:100,totalFraction:.06,totalCap:600}),
 mengde:entry('孟德新书','nexus',4,'获得阵枢，谋略威力及军纪提高20%，持续4回合','book'),
 peaceBook:entry('太平要术','resolve',6,'获得坚定，免疫七种控制，持续6回合；不驱散、不获得魔免','book'),
 sevenStarBlade:attributeWeapon('七星宝刀','discipline',12),
 ganjiang:{...bond('干将','bondHaste'),category:'weapon'},
 moye:{...bond('莫邪','bondMuster'),category:'weapon'},
 hundredSteel:attributeWeapon('百辟刀','attack',8),
 wuHook:attributeWeapon('吴钩','attackSpeed',10),
 ringPommel:attributeWeapon('环首刀','attack',6),
 serratedBlade:attributeWeapon('锯齿刀','attack',7),
 twinIronHalberds:{...bond('双铁戟','bondBulwark'),category:'weapon'},
 ironSerpent:{...bond('铁脊蛇矛','bondAntiHorse'),category:'weapon'},
 threePointBlade:{...bond('三尖刀','bondSkirmish'),category:'weapon'},
 phoenixBeak:attributeWeapon('凤嘴刀','martialPower',8),
 eyebrowBlade:attributeWeapon('眉尖刀','attackSpeed',8),
 goldenLance:attributeWeapon('金马槊','martialPower',9),
 liGuangBow:{...bond('李广弓','bondVolley'),category:'weapon'},
 luBuBow:attributeWeapon('吕布之弓','attack',12),
 dongHuBow:attributeWeapon('东胡飞弓','attackSpeed',8),
 tanBow:attributeWeapon('檀弓','attack',6),
 meteorHammer:attributeWeapon('流星锤','martialPower',8),
 whiteFeatherFan:attributeWeapon('白羽扇','strategyPower',12),
 whiteDragon:entry('白龙','haste',7,'获得疾行，移速增加25个百分点，每回合最多移动1格，持续7回合','horse'),
 dayuan:entry('大宛马','haste',6,'获得疾行，移速增加25个百分点，每回合最多移动1格，持续6回合','horse'),
 guoxia:entry('果下马','resolve',5,'获得坚定，免疫七种控制，持续5回合；不驱散已有异常','horse'),
 whiteHorse:entry('白马','haste',4,'获得疾行，移速增加25个百分点，每回合最多移动1格，持续4回合','horse'),
 liangzhou:entry('凉州马','camp',6,'获得营垒，防御提高25%，持续6回合','horse'),
 fourWheels:entry('四轮车','bulwark',6,'获得坚阵，防御提高30%、军纪提高20%，移动力减半，持续6回合','horse'),
 wuzi:{...bond('吴子','bondRaid'),category:'book'},
 simaArt:{...bond('司马法','bondSpread'),category:'book'},
 sunBin:{...bond('孙膑兵法','bondSwift'),category:'book'},
 twentyFour:{...bond('兵法二十四篇','bondScholar'),category:'book'},
 hanFeizi:entry('韩非子','nexus',6,'获得阵枢，谋略威力及军纪提高20%，持续6回合','book'),
 guanzi:entry('管子','camp',6,'获得营垒，防御提高25%，持续6回合','book'),
 shangJun:entry('商君书','resolve',6,'获得坚定，免疫七种控制，持续6回合；不驱散已有异常','book'),
 warStates:entry('战国策','nexus',5,'获得阵枢，谋略威力及军纪提高20%，持续5回合','book'),
 coldDamage:entry('伤寒杂病论','regrowth',6,'获得休整，每回合救治初始兵力1%、最多100名已有伤兵，6回合累计最多6%且不超过600','medicine',{fraction:.01,cap:100,totalFraction:.06,totalCap:600}),
 clearPeace:entry('太平清领道','resolve',6,'获得坚定，免疫七种控制，持续6回合；不驱散已有异常','medicine'),
 dunjia:entry('遁甲天书','phase',4,'获得穿阵，暂时无视敌方拦截，持续4回合；保留占位、水陆与定身限制','book'),
 westernShuMap:entry('西蜀地形图','phase',3,'获得穿阵，暂时无视敌方拦截，持续3回合；保留占位、水陆与定身限制','book'),
 southernMap:{...bond('平蛮指掌图','bondSteady'),category:'book'},
 mirrorArmor:entry('镜铠','shield',8,'获得护盾，额度为初始兵力4%、最多400，持续8回合','armor',{fraction:.04,cap:400}),
 goldenArmor:entry('黄金铠','camp',8,'获得营垒，防御提高25%，持续8回合','armor'),
 silverArmor:entry('白银铠','bulwark',6,'获得坚阵，防御提高30%、军纪提高20%，移动力减半，持续6回合','armor'),
 linkedArmor:entry('连环铠','shield',6,'获得护盾，额度为初始兵力4%、最多400，持续6回合','armor',{fraction:.04,cap:400}),
 dragonScaleArmor:entry('龙鳞铠','bulwark',8,'获得坚阵，防御提高30%、军纪提高20%，移动力减半，持续8回合','armor'),
 phoenixRobe:entry('凤凰羽衣','regrowth',6,'获得休整，每回合救治初始兵力1%、最多100名已有伤兵，6回合累计最多6%且不超过600','armor',{fraction:.01,cap:100,totalFraction:.06,totalCap:600}),
 imperialSeal:entry('玉玺','resolve',8,'获得坚定，免疫七种控制，持续8回合；不驱散已有异常','book'),
 bronzeBird:entry('铜雀','nexus',6,'获得阵枢，谋略威力及军纪提高20%，持续6回合','book')
});
export const TREASURE_IDS=Object.freeze(Object.keys(TREASURE_DESIGNS));
export const treasureDesign=(id,context)=>context?.treasureDesigns?.[id]||TREASURE_DESIGNS[id]||null;
export const validTreasureId=id=>id===null||id===undefined||Object.hasOwn(TREASURE_DESIGNS,id);
export const EYE_ACTIONS=Object.freeze(['fair','merchants','build_farm','store','inspect','repair','patrol','build_drill','explore','craftsmen','hire','persuade']);
export const TREASURE_HIDE_REGIONS=Object.freeze({weapon:['关中','中原'],book:['中原','荆州','江东','巴蜀'],armor:['中原','关中'],horse:['关中','中原','荆州'],medicine:['中原','荆州','江东','巴蜀']});
export const DISCOVERY_CATEGORIES=Object.freeze({commerce:['weapon','armor','horse','book'],agriculture:['weapon','book'],military:['book','armor'],martial:['weapon','armor'],technology:['book','medicine'],talent:['book','medicine','weapon']});
export default {schemaVersion:1,id:'treasures',name:'宝物一览表',integration:'integrated',records:TREASURE_IDS.map(id=>({id,...TREASURE_DESIGNS[id]}))};
