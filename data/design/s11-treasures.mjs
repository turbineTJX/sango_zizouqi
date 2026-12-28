import {TREASURE_DESIGNS,attributeWeapon,bondTreasure,gear,entryTreasure} from './treasures.mjs';

// 六个内置剧本各自使用现有目录的同类槽位，保留装备、编辑、缴获和赏赐规则。
export const S11_RELICS=Object.freeze({
 ironSerpent:attributeWeapon('霸王枪','martialPower',12),
 shadow:entryTreasure('乌骓','horse','rapidAdvance',5),
 threePointBlade:bondTreasure('沥泉枪','weapon','bondSpear'),
 guling:bondTreasure('小商河铁枪','weapon','bondDefiant'),
 cutShip:bondTreasure('破浪刀','weapon','bondFleet'),
 anguo:attributeWeapon('武安君剑','attack',11),
 ironBow:attributeWeapon('天山弓','attackSpeed',12),
 battleAxe:bondTreasure('宣花斧','weapon','bondVanguard'),
 divination:bondTreasure('淮阴兵法','book','bondRelief'),
 institutions:bondTreasure('卫公兵法','book','bondAmbush'),
 legalCode:bondTreasure('纪效新书','book','bondHalberd'),
 government:gear('百战奇略','book','study'),
 surrender:bondTreasure('武经总要','book','bondSiege'),
 politics:bondTreasure('守城录','book','bondFortress'),
 writing:bondTreasure('练兵实纪','book','bondVeteran'),
 swiftSail:entryTreasure('飒露紫','horse','resolve',6)
});

// 同一人每栏至多一件。武经总要、练兵实纪留在地图上待寻。
export const S11_OWNERS=Object.freeze({
 ironSerpent:'660项籍',shadow:'660项籍',threePointBlade:'653岳飞',guling:'663杨再兴',cutShip:'692郑成功',
 anguo:'71白起',ironBow:'491薛仁贵',battleAxe:'490程知节',divination:'132韩信',institutions:'485李靖',
 legalCode:'681戚继光',government:'163刘基',politics:'526张巡',swiftSail:'475李世民',
 artOfWar:'113孙武',wuzi:'50吴起',sunBin:'12孙膑',liGuangBow:'170李广',legendaryBow:'92养由基',
 threeStrategies:'289张良',mozi:'20墨翟',weiliao:'81尉缭',guanzi:'1管夷吾',shangJun:'62商鞅',
 hanFeizi:'55韩非',simaArt:'5司马穰苴',greatEdge:'73嬴政',dayuan:'164霍去病',brightArmor:'475李世民',
 goldenLance:'560李存孝',wuHook:'114伍员',dongHuBow:'40李牧',ringPommel:'162卫青',whiteHorse:'359陈庆之',
 tanBow:'31赵雍',liangzhou:'130英布',linkedArmor:'72王翦',mirrorArmor:'77蒙恬',silverArmor:'231谢玄',
 whiteDragon:'481刘秀',meteorHammer:'659岳云',dragonScaleArmor:'506郭子仪',surpriseSail:'655韩世忠',
 skyHalberd:'126吕布',greenDragon:'98关羽',serpentSpear:'432张飞',blueSteel:'395赵云',mengde:'184曹操',
 dillu:'140刘备',eightMap:'142诸葛亮',tigerSpear:'515马超',twinIronHalberds:'471典韦',shortHalberd:'389太史慈',
 crimsonBlade:'185黄忠',pacifier:'245周瑜',summons:'18袁绍',liaoBlade:'439张辽',windBow:'78夏侯渊',
 wuRainbow:'367孙权',tenWins:'63郭嘉',brocadeBell:'118甘宁',whiteCloak:'661吕蒙'
});

// 输入已由宝物编辑器的校验器规范化。逐件保留手改效果及名称，避免与自定义名称重名。
export function s11TreasureCatalog(base=TREASURE_DESIGNS){
 const result={...base},names=new Set(Object.values(base).map(d=>d.name));
 for(const [id,d] of Object.entries(S11_RELICS)){
  if(!names.has(d.name)&&JSON.stringify(base[id])===JSON.stringify(TREASURE_DESIGNS[id]))result[id]=d;
 }
 return result;
}
