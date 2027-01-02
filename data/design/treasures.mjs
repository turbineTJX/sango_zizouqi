import {treasureDays} from '../../skill-time.mjs';
import {FIELD_BONDS,CORE_BOND_OFFICERS} from './field-bonds.mjs';
// One physical instance per world; both modes read this authoritative catalogue.
export const TREASURE_RULES=Object.freeze({version:5,discoveryChance:.02,eyeChance:.04,captureChance:.05,plunderChance:.10,discoveryInterval:30,minBondBonus:1,maxBondBonus:3,plunderDamage:.10});
export const WEAPON_ATTRIBUTES=Object.freeze({attack:'攻击',attackSpeed:'攻速',martialPower:'武技威力',strategyPower:'谋略威力',discipline:'军纪'});
export const validWeaponBonus=(attribute,percent)=>Object.hasOwn(WEAPON_ATTRIBUTES,attribute)&&Number.isInteger(percent)&&percent>=1&&percent<=15;
export const attributeWeapon=(name,attribute,percent)=>({name,category:'weapon',kind:'attribute',attribute,percent,description:`装备期间，本队${WEAPON_ATTRIBUTES[attribute]}提高${percent}%。`});
const entry=(name,status,steps,description,category,budget={})=>({name,kind:'entry',status,steps,category,description:'本队每场首次实际上场时'+description+'；每场一次。',...budget});
export const GEAR_EFFECTS=Object.freeze({
 march:'装备期间移速增加25个百分点，移速上限100%。',
 study:'装备期间谋略威力、军纪各提高10%。',
 aid:'每场一次，战斗中有可救伤兵且现役不超过八成时，救治初始兵力6%、最多600名伤兵。',
});
export const gear=(name,category,effect)=>({name,category,kind:'gear',effect,description:GEAR_EFFECTS[effect]});
export const ENTRY_EFFECTS=Object.freeze({
 rapidAdvance:'获得突进，移动力+1，无视普通拦截，枪兵仍可拦截骑兵',
 resolve:'获得坚定，免疫新的眩晕、混乱与封技',
 shield:'获得护盾，额度为初始兵力4%、最多400',
 ward:'获得减伤，直接伤害降低20%',
});
export function entryTreasure(name,category,status,steps){
 return entry(name,status,steps,ENTRY_EFFECTS[status]+'，持续'+treasureDays(steps)+'天',category,status==='shield'?{fraction:.04,cap:400}:{});
}
export const validBondBonus=n=>Number.isInteger(n)&&n>=TREASURE_RULES.minBondBonus&&n<=TREASURE_RULES.maxBondBonus;
// Default catalogue only. Editors can still opt into the full 1–3 point range.
export function defaultPrizeBondBonus(id,bondId){
 if(bondId==='bondWarlord')return id==='redFirmament'?3:1;
 // Four points already hide ranged targets on forest and hill cells.
 if(bondId==='bondTerrain')return 1;
 return FIELD_BONDS[bondId]?.actions.length===3?1:2;
}
export function bondTreasure(name,category,bondId,bonus=1){
 if(!validBondBonus(bonus))throw Error('羁绊点数须为1至3的整数');
 const label=FIELD_BONDS[bondId].name;
 return {name,category,kind:'bond',bondId,bonus,
  description:'装备者获得'+label+' +'+bonus+'，已有点数照加。同一人同项宝物取最高，不同人相加。在场合计满2点即激活，单将也可。'+(CORE_BOND_OFFICERS[bondId]?'满档须有'+CORE_BOND_OFFICERS[bondId]+'在场。':'')};
}
export const TREASURE_DESIGNS=Object.freeze({
 redFirmament:bondTreasure('赤霄剑','weapon','bondWarlord',3),
 darkSteel:bondTreasure('湛卢剑','weapon','bondFortress',2),
 greatEdge:bondTreasure('泰阿剑','weapon','bondDuel',1),
 artOfWar:bondTreasure('孙子兵法','book','bondScheme',1),
 sixTeachings:bondTreasure('六韬','book','bondScheme',1),
 threeStrategies:bondTreasure('三略','book','bondWarlord',1),
 weiliao:bondTreasure('尉缭子','book','bondFortress',2),
 mozi:bondTreasure('墨子','book','bondEngineer',1),
 skyHalberd:attributeWeapon('方天画戟','attack',12),
 greenDragon:attributeWeapon('青龙偃月刀','attack',10),
 serpentSpear:attributeWeapon('丈八蛇矛','attackSpeed',15),
 blueSteel:attributeWeapon('青釭剑','martialPower',10),
 heavenSword:attributeWeapon('倚天剑','attack',8),
 ancientBlade:attributeWeapon('古锭刀','attack',9),
 twinSwords:attributeWeapon('双股剑','discipline',10),
 legendaryBow:bondTreasure('养由基弓','weapon','bondArcher',2),
 brightArmor:entryTreasure('明光铠','armor','shield',8),
 redHare:gear('赤兔','horse','march'),
 dillu:gear('的卢','horse','march'),
 shadow:entryTreasure('绝影','horse','rapidAdvance',3),
 yellowLightning:gear('爪黄飞电','horse','march'),
 medicineBook:gear('青囊书','medicine','aid'),
 mengde:gear('孟德新书','book','study'),
 peaceBook:entryTreasure('太平要术','book','resolve',6),
 sevenStarBlade:attributeWeapon('七星宝刀','discipline',12),
 ganjiang:bondTreasure('干将','weapon','bondVanguard',2),
 moye:bondTreasure('莫邪','weapon','bondDefiant',1),
 hundredSteel:attributeWeapon('百辟刀','attack',8),
 wuHook:attributeWeapon('吴钩','attackSpeed',10),
 ringPommel:attributeWeapon('环首刀','attack',6),
 serratedBlade:attributeWeapon('锯齿刀','attack',7),
 twinIronHalberds:bondTreasure('双铁戟','weapon','bondTiger',1),
 ironSerpent:bondTreasure('铁脊蛇矛','weapon','bondVeteran',1),
 threePointBlade:bondTreasure('三尖刀','weapon','bondDuel',1),
 phoenixBeak:attributeWeapon('凤嘴刀','martialPower',8),
 eyebrowBlade:attributeWeapon('眉尖刀','attackSpeed',8),
 goldenLance:attributeWeapon('金马槊','martialPower',9),
 liGuangBow:bondTreasure('李广弓','weapon','bondArcher',2),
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
 wuzi:bondTreasure('吴子','book','bondVanguard',2),
 simaArt:bondTreasure('司马法','book','bondMirror',1),
 sunBin:bondTreasure('孙膑兵法','book','bondTerrain',1),
 twentyFour:bondTreasure('兵法二十四篇','book','bondMinister',1),
 hanFeizi:bondTreasure('韩非子','book','bondPoison',1),
 guanzi:bondTreasure('管子','book','bondWarlord',1),
 shangJun:bondTreasure('商君书','book','bondFortress',2),
 warStates:bondTreasure('战国策','book','bondMirror',1),
 coldDamage:bondTreasure('伤寒杂病论','medicine','bondMercy'),
 clearPeace:entryTreasure('太平清领道','medicine','resolve',6),
 dunjia:entryTreasure('遁甲天书','book','rapidAdvance',4),
 westernShuMap:entryTreasure('西蜀地形图','book','rapidAdvance',3),
 southernMap:bondTreasure('平蛮指掌图','book','bondAmbush',1),
 mirrorArmor:entryTreasure('镜铠','armor','shield',8),
 goldenArmor:entryTreasure('黄金铠','armor','ward',8),
 silverArmor:entryTreasure('白银铠','armor','ward',6),
 linkedArmor:entryTreasure('连环铠','armor','shield',6),
 dragonScaleArmor:entryTreasure('龙鳞铠','armor','ward',8),
 phoenixRobe:bondTreasure('凤凰羽衣','armor','bondCharm'),
 imperialSeal:bondTreasure('玉玺','book','bondWarlord',1),
 bronzeBird:gear('铜雀','book','study'),
 // Personal equipment, writings and artefacts of the Three Kingdoms.
 dragonSpear:bondTreasure('龙胆亮银枪','weapon','bondEscape',1),
 tigerSpear:bondTreasure('虎头湛金枪','weapon','bondDuel',1),
 tigerBlade:attributeWeapon('虎痴大刀','attack',6),
 xuAxe:attributeWeapon('徐晃大斧','martialPower',6),
 shortHalberd:bondTreasure('太史慈手戟','weapon','bondDuel',1),
 ironWhip:bondTreasure('黄盖铁鞭','weapon','bondVeteran',1),
 fireKnives:bondTreasure('祝融飞刀','weapon','bondHeroine'),
 spikedMace:bondTreasure('铁蒺藜骨朵','weapon','bondTiger',1),
 cloudSabre:attributeWeapon('山云刀','attack',6),
 tenThousand:bondTreasure('万人刀','weapon','bondEscape',1),
 newPavilion:attributeWeapon('新亭侯刀','attack',6),
 crimsonBlade:bondTreasure('赤血刀','weapon','bondVeteran',1),
 pacifier:bondTreasure('荡寇将军刀','weapon','bondStrategist',1),
 simaSabre:attributeWeapon('司马刀','attackSpeed',5),
 youping:bondTreasure('幼平刀','weapon','bondTiger',1),
 cutShip:attributeWeapon('断蒙刀','attack',6),
 guling:bondTreasure('固陵刀','weapon','bondRelief',1),
 anguo:attributeWeapon('安国刀','discipline',6),
 generalBlade:bondTreasure('宜为将刀','weapon','bondTiger',1),
 summons:attributeWeapon('思召刀','discipline',6),
 darkBlade:attributeWeapon('玄黑刀','attack',5),
 taiyi:attributeWeapon('太一刀','martialPower',6),
 ironBow:attributeWeapon('铁胎弓','attack',6),
 battleAxe:bondTreasure('开山大斧','weapon','bondDuel',1),
 pearAxe:bondTreasure('梨花开山斧','weapon','bondAmbush',1),
 liaoBlade:bondTreasure('张辽长刀','weapon','bondAmbush',1),
 deBlade:attributeWeapon('庞德大刀','martialPower',6),
 windBow:attributeWeapon('夏侯渊强弓','attackSpeed',6),
 tigerBow:bondTreasure('孙尚香雕弓','weapon','bondHeroine'),
 doubleWhip:bondTreasure('文鸯钢鞭','weapon','bondEscape',1),
 wuRainbow:attributeWeapon('白虹剑','attack',7),
 wuLightning:attributeWeapon('紫电剑','attackSpeed',7),
 wuWard:attributeWeapon('辟邪剑','discipline',7),
 wuStar:attributeWeapon('流星剑','attackSpeed',6),
 wuSky:attributeWeapon('青冥剑','strategyPower',6),
 wuDistance:attributeWeapon('百里剑','martialPower',6),
 wuHundred:attributeWeapon('百链刀','attack',6),
 wuCalf:attributeWeapon('青犊刀','discipline',5),
 wuDawn:attributeWeapon('漏景刀','attackSpeed',5),
 weiShadow:attributeWeapon('飞景剑','attackSpeed',7),
 weiLights:attributeWeapon('流采剑','attack',6),
 weiRainbow:attributeWeapon('华铤剑','discipline',6),
 weiSpirit:attributeWeapon('灵宝刀','martialPower',6),
 weiPattern:attributeWeapon('含章刀','strategyPower',6),
 weiPlain:attributeWeapon('素质刀','attack',5),
 weiIce:attributeWeapon('清刚匕首','attackSpeed',5),
 weiSun:attributeWeapon('杨文匕首','attack',5),
 weiScales:attributeWeapon('龙鳞匕首','discipline',5),
 zhugeCrossbow:bondTreasure('诸葛连弩','weapon','bondEngineer',1),
 jadeChaser:entryTreasure('玉追','horse','rapidAdvance',2),
 whiteCrane:bondTreasure('白鹄','horse','bondEscape',1),
 surpriseSail:bondTreasure('惊帆','horse','bondRelief',1),
 curlyHare:entryTreasure('卷毛赤兔','horse','rapidAdvance',2),
 wanSteed:entryTreasure('千里征宛马','horse','rapidAdvance',2),
 swiftSail:entryTreasure('快航','horse','rapidAdvance',2),
 flowerRobe:bondTreasure('百花战袍','armor','bondDuel',1),
 lionHelm:entryTreasure('狮盔','armor','resolve',3),
 rhinoMail:entryTreasure('犀皮甲','armor','shield',3),
 rattanMail:entryTreasure('藤甲','armor','ward',3),
 youngHelm:bondTreasure('孙策兜鍪','armor','bondDuel',1),
 brocadeBell:bondTreasure('锦帆铜铃','book','bondAmbush',1),
 whiteCloak:bondTreasure('白衣渡江图','armor','bondAmbush',1),
 woodOx:entryTreasure('木牛流马图','book','rapidAdvance',2),
 eightMap:bondTreasure('八阵图','book','bondFortress',2),
 tenWins:bondTreasure('十胜十败论','book','bondStrategist',1),
 twelveCounsels:bondTreasure('十二奇策','book','bondAmbush',1),
 sunZiNotes:bondTreasure('孙子略解','book','bondStrategist',1),
 couchPlan:bondTreasure('榻上策','book','bondDebate',1),
 longzhong:bondTreasure('隆中对','book','bondMinister',1),
 counsel:entryTreasure('出师表','book','resolve',4),
 understanding:entryTreasure('诫子书','book','resolve',3),
 qinScore:bondTreasure('胡笳十八拍','book','bondMusic',1),
 burntZither:bondTreasure('焦尾琴','book','bondMusic',1),
 goddess:bondTreasure('洛神赋','book','bondCharm'),
 letters:entryTreasure('典论','book','resolve',3),
 declaration:entryTreasure('讨曹檄文','book','resolve',3),
 healer:entryTreasure('五禽戏谱','medicine','resolve',3),
 divination:entryTreasure('管辂卜筮书','book','ward',3),
 chronicles:entryTreasure('三国志','book','resolve',4),
 legalCode:entryTreasure('蜀科','book','resolve',3),
 surrender:entryTreasure('仇国论','book','resolve',3),
 waterClock:bondTreasure('乾象历注','book','bondDebate',1),
 institutions:entryTreasure('万机论','book','resolve',3),
 government:entryTreasure('治论','book','ward',3),
 springAnnals:entryTreasure('春秋左传集解','book','resolve',3),
 politics:entryTreasure('时要论','book','ward',3),
 writing:entryTreasure('宣示表','book','resolve',3),
 secretBelt:entryTreasure('衣带诏','book','resolve',3),
 redHeadgear:entryTreasure('江东赤帻','armor','resolve',2),
 yiling:bondTreasure('夷陵火攻图','book','bondStrategist',1),
});
// Keep all previously editable branches available for explicit custom loadouts.
export const TREASURE_BOND_IDS=Object.freeze([...new Set([
 ...Object.values(TREASURE_DESIGNS).filter(d=>d.kind==='bond').map(d=>d.bondId),
 'bondRider','bondFleet','bondSpear','bondHalberd','bondSiege','bondMight',
])]);
const treatiseNotes={
 wuzi:'选练锐卒，让轻捷精兵先行',
 sixTeachings:'隐蔽意图，出奇制胜',
 threeStrategies:'任用贤才，统率全军',
 simaArt:'严明号令，临乱不惊',
 weiliao:'坚守城池，待援解围',
};
export function treatiseNote(id,d){
 const base=TREASURE_DESIGNS[id];
 return d?.kind==='bond'&&d.name===base?.name&&d.bondId===base.bondId?treatiseNotes[id]||'':'';
}
export const TREASURE_IDS=Object.freeze(Object.keys(TREASURE_DESIGNS));
export const treasureDesign=(id,context)=>context?.treasureDesigns?.[id]||TREASURE_DESIGNS[id]||null;
export const validTreasureId=id=>id===null||id===undefined||Object.hasOwn(TREASURE_DESIGNS,id);
export const EYE_ACTIONS=Object.freeze(['fair','merchants','build_farm','store','inspect','repair','patrol','build_drill','explore','craftsmen','hire','persuade']);
export const TREASURE_HIDE_REGIONS=Object.freeze({weapon:['关中','中原'],book:['中原','荆州','江东','巴蜀'],armor:['中原','关中'],horse:['关中','中原','荆州'],medicine:['中原','荆州','江东','巴蜀']});
export const DISCOVERY_CATEGORIES=Object.freeze({commerce:['weapon','armor','horse','book'],agriculture:['weapon','book'],military:['book','armor'],martial:['weapon','armor'],technology:['book','medicine'],talent:['book','medicine','weapon']});
export default {schemaVersion:1,id:'treasures',name:'宝物一览表',integration:'integrated',records:TREASURE_IDS.map(id=>({id,...TREASURE_DESIGNS[id]}))};
