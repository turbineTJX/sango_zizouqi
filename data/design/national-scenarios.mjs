// Authoritative strategic scenarios. Historical territory is an adaptation of
// the reference project's cities and households, not an imported historical save.
// Additional standalone openings carry their own personnel and have no reference-era filters.
export {SP11_OPENINGS} from './s11-openings.mjs';
import {regionalOfficerId} from './han-regional.mjs';
export const EXTRA_FACTION_DESIGNS = {
 sunce:{name:'孙策',leaderName:'孙策',short:'孙',color:'#ac7a35'},
 liuzhang:{name:'刘璋',leaderName:'刘璋',short:'刘',color:'#667743'},
 lijue:{name:'李傕',leaderName:'李傕',short:'李',color:'#8b6856'},
 sunquan:{name:'孙权',leaderName:'孙权',short:'孙',color:'#b58b42'},
 gongsunkang:{name:'公孙康',leaderName:'公孙康',short:'公',color:'#587f91'},
 gongsungong:{name:'公孙恭',leaderName:'公孙恭',short:'公',color:'#587f91'},
 zhangyang:{name:'张杨',leaderName:'张杨',short:'张',color:'#987055'},
 shixie:{name:'士燮',leaderId:regionalOfficerId(125),short:'士',color:'#347f77'},
};
// Added atlas towns inherit a named regional anchor. Unassigned frontier towns
// stay neutral; their ownership is never guessed from a ruler's display color.
export const ATLAS_SCENARIO_ANCHORS = {
 'atlas-dunhuang':22,'atlas-zhangye':22,'atlas-xiping':22,'atlas-jincheng':20,'atlas-longxi':21,
 'atlas-chengle':6,'atlas-suifang':6,'atlas-pingcheng':6,'atlas-zhongshan':7,'atlas-pingyang':6,
 'atlas-linshi':8,'atlas-pengcheng':9,'atlas-qiao':14,'atlas-fuling':39,'atlas-yuzhang':27,
 'atlas-liucheng':2,'atlas-pingguo':1,'atlas-feiru':2,'atlas-wuchang':28,'atlas-zhongli':11,
 'atlas-hefei':11,'atlas-guangling':9,'atlas-jingkou':23,'atlas-houguan':25,'atlas-xunyang':27,
 'atlas-baling':32,'atlas-linchuan':27,'atlas-leling':4,'atlas-donglai':8,'atlas-lishi':6,
 'atlas-changzi':6,'atlas-jingxing':7,
};
const historicalNote='按当年战局分驻。登场须满十六岁并达到人物及剧本设定的年份。中立城可访贤。';
// Earliest playable year in the five Han openings. These are scenario choices,
// not changes to the source biographies or the dates in user-authored games.
export const HAN_DEBUT_FLOORS=Object.freeze({
 255:191,396:191,462:192,568:192, // 荀彧、赵云、程昱、毛玠
 367:194,449:194,567:194, // 孙乾、陈群、满宠
 145:195,243:195,268:195,662:195, // 许褚、周泰、蒋钦、吕蒙
 64:196,291:196,557:196,609:196,260:196, // 郭嘉、徐晃、法正、李通、荀攸
 267:199,388:199,242:200,646:200, // 二乔、周仓、廖化
 226:208,520:209, // 司马懿、马良
 // 南中自立与南征人物在当地登场，不能作为蜀中开局部曲。
 187:223,253:223,575:223,569:223,572:223,249:223,
 1:225,149:225,208:225,391:225,393:225,497:225,552:225,564:225,592:225,65:223,
});
// Inclusive last year for new openings only. 632 is the inspector of Yan,
// not the later officer of Cao Cao who also bore the name Liu Dai.
export const HAN_LAST_YEARS=Object.freeze({466:189,632:192,390:206});
// Generic tribe actors belong to the reference game's encounters, not its
// recruitable cast. Keep their catalogue records; exclude them in every template.
export const BUILTIN_PERSONNEL_EXCLUSIONS=Object.freeze([722,723,724,725,726,727,728,729]);
export const NATIONAL_SCENARIO_DESIGNS = [
 {id:'guandu-200',name:'官渡风云',year:200,era:'建安五年',kind:'historical',capital:'xuchang',description:'袁绍即将南下，刘备据小沛，关羽守下邳。曹操须在东征和北防之间取舍。孙策、刘表隔江相望，马腾、张鲁、刘璋各守一方。',hint:'曹操可先稳住陈留，刘备可联袁牵制曹操。汝南尚无主，刘辟、龚都在当地活动。',layout:'historical',rosterDistribution:'reference',note:historicalNote,
  cityGroups:{cao:[8,11,12,13,14,16,17,18,1011,1023],yuan:[2,3,4,5,6,7],'force-2':[9,10],sunce:[23,24,25,26,27],'force-7':[19,28,29,30,31,32,33,34,35],'force-4':[20,21,22],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-13':[1],shixie:[1015,1016]}},
 {id:'heroes-251',name:'英雄集结',year:251,era:'群英并起',kind:'fictional',capital:'xuchang',description:'曹操居中原，袁绍据河北，刘备领巴蜀荆襄，孙策控江东。四方群英同世，争夺关津与天下。',hint:'四方均有腹地与前线，先守住关隘和粮道，再集中军团突破。',factions:['cao','yuan','force-2','sunce'],note:'四势力架空试玩；来源在职人物按区域归并，在野保持在野，不限制生卒年。',layout:'legacy-heroes',rosterDistribution:'reference'},
 {id:'coalition-190',name:'群雄讨董',year:190,era:'初平元年',kind:'historical',capital:'chenliu',layout:'historical',rosterDistribution:'reference',description:'董卓据守关中与洛阳，关东诸侯各有城池。曹操、袁绍、孙坚与刘备从各自领地起兵。',hint:'小势力先稳住本城、招揽人才；关中势力依托关隘守备。',note:historicalNote,
  cityGroups:{cao:[13],yuan:[4],'force-6':[16,18,19,20],'force-2':[5],'force-3':[32],'force-4':[21,22],'force-5':[36,37,38,39,40,41,42],'force-7':[28,29,30,31,33,34,35],'force-9':[17],'force-12':[2],'force-13':[1],'force-14':[3,1005,1006,1007],'force-15':[7],'force-17':[8],'force-18':[12],'force-19':[9,10],'force-20':[15],zhangyang:[6],shixie:[1015,1016]}},
 {id:'warlords-194',name:'群雄割据',year:194,era:'兴平元年',kind:'historical',capital:'chenliu',layout:'historical',rosterDistribution:'reference',description:'吕布乘曹操东征占据濮阳，刘备驻小沛，陶谦守下邳。孙策在庐江自立，与袁术交好，隔江面对刘繇。',hint:'曹操可回师争兖州，孙策可稳住北面，再渡江攻建业。',note:historicalNote,
  officerExclusions:[615,185],
  cityGroups:{cao:[13,14,15],yuan:[4,7,1005,1006,1007],'force-2':[10],'force-11':[12],lijue:[16,18,20],'force-4':[21,22],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-7':[19,28,29,30,31,32,33,34,35],'force-9':[11,17],sunce:[26],'force-12':[2,3,5],'force-13':[1],'force-17':[8],'force-19':[9],'force-23':[25],'force-24':[24],'force-25':[23,27],zhangyang:[6],shixie:[1015,1016]}},
 {id:'red-cliffs-208',name:'赤壁风云',year:208,era:'建安十三年',kind:'historical',capital:'xuchang',layout:'historical',rosterDistribution:'reference',description:'曹操据有北方，刘备驻新野，孙权经营江东。荆襄、汉中与益州仍有独立势力。',hint:'荆州位于多方交界，港口驻军与实际粮道决定进退。',note:historicalNote,
  cityGroups:{cao:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18],'force-2':[29],sunquan:[23,24,25,26,27],'force-7':[19,28,30,31,32,33,34,35],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-4':[20,21,22],gongsunkang:[1],shixie:[1015,1016]}},
 {id:'hanzhong-219',name:'汉中争雄',year:219,era:'建安二十四年',kind:'historical',capital:'xuchang',layout:'historical',rosterDistribution:'reference',description:'夏侯渊、张郃守汉中，刘备与黄忠屯兵梓潼。关羽在荆州牵制曹军，孙权已领交州。',hint:'蜀地依托关隘北进，江东可沿长江转向荆州。',note:historicalNote,
  officerExclusions:[625],
  cityGroups:{cao:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,29,30,37],'force-2':[31,33,35,36,38,39,40,41,42],sunquan:[23,24,25,26,27,28,32,34,1015,1016],gongsungong:[1]}},
 {id:'all-heroes-251',name:'群雄集结',year:251,era:'群雄同世',kind:'fictional',capital:'xuchang',layout:'reference',rosterDistribution:'reference',description:'按参考项目的群雄版图开局，曹操、刘备、孙坚、董卓、吕布、张角等37位有城君主同世争雄。',hint:'每位君主保留独立势力，武将分守各城；可从地图或君主列表选择。',note:'沿用参考项目的城市归属，按剧本配置驻将；生卒年无效，新增城池按区域接入。'},
];
export const NATIONAL_SCENARIO_SOURCES = [
 ['人物与势力分布','Build/Content/Scenario/Scenario.json'],
 ['人物登场年复核','Data/Export/Scenario/剧本配置.xlsx · personSet.yearAvailable（对应运行数据 appearance）'],
 ['讨董、兖州与南征背景','https://www.quanxue.cn/ls_zhengshi/sanguozhi/sanguozhi01.html'],
 ['刘备与汉中背景','https://www.quanxue.cn/ls_zhengshi/sanguozhi/sanguozhi32.html'],
 ['孙权与江东背景','https://www.quanxue.cn/ls_zhengshi/sanguozhi/sanguozhi47.html'],
];
export {TREASURE_INITIAL_HOLDERS} from './treasure-origins.mjs';
