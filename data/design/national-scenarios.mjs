// Authoritative strategic scenarios. Historical territory is an adaptation of
// the reference project's cities and households, not an imported historical save.
// Additional standalone openings carry their own personnel and have no reference-era filters.
export {SP11_OPENINGS} from './s11-openings.mjs';
import {regionalOfficerId} from './han-regional.mjs';
export const EXTRA_FACTION_DESIGNS = {
 yuanshang:{name:'袁尚',leaderName:'袁尚',short:'袁',color:'#a55451'},
 machao:{name:'马超',leaderName:'马超',short:'马',color:'#995642'},
 caopi:{name:'曹丕',leaderName:'曹丕',short:'曹',color:'#507ea1'},
 caorui:{name:'曹叡',leaderName:'曹叡',short:'曹',color:'#507ea1'},
 caofang:{name:'曹芳',leaderName:'曹芳',short:'曹',color:'#507ea1'},
 caohuan:{name:'曹奂',leaderName:'曹奂',short:'曹',color:'#507ea1'},
 liushan:{name:'刘禅',leaderName:'刘禅',short:'刘',color:'#537d4b'},
 sunxiu:{name:'孙休',leaderName:'孙休',short:'孙',color:'#af583d'},
 gongsunyuan:{name:'公孙渊',leaderName:'公孙渊',short:'公',color:'#587f91'},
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
// Earliest playable year in the historical openings. These are scenario choices,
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

// 刘琮在来源表已于 207 年登场。仅荆州交接前后的三个开局取宗子入仕年龄。
export const HAN_COURT_DEBUT_AGES=Object.freeze({
 'liucheng-207':{631:12},'red-cliffs-208':{631:12},'changban-208':{631:12}
});
// Generic tribe actors belong to the reference game's encounters, not its
// recruitable cast. Keep their catalogue records; exclude them in every template.
export const BUILTIN_PERSONNEL_EXCLUSIONS=Object.freeze([722,723,724,725,726,727,728,729]);
export const NATIONAL_SCENARIO_DESIGNS = [
 {id:'guandu-200',change:'曹操收降张绣，击灭吕布，张辽归曹。袁绍平定幽州，孙策占据江东。',name:'官渡风云',year:200,era:'建安五年',kind:'historical',capital:'xuchang',description:'袁绍即将南下，刘备据小沛，关羽守下邳。曹操须在东征和北防之间取舍。孙策、刘表隔江相望，马腾、张鲁、刘璋各守一方。',hint:'曹操可先稳住陈留，刘备可联袁牵制曹操。汝南尚无主，刘辟、龚都在当地活动。',layout:'historical',rosterDistribution:'reference',note:historicalNote,
  cityGroups:{cao:[8,11,12,13,14,16,17,18,1011,1023],yuan:[2,3,4,5,6,7],'force-2':[9,10],sunce:[23,24,25,26,27],'force-7':[19,28,29,30,31,32,33,34,35],'force-4':[20,21,22],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-13':[1],shixie:[1015,1016]}},
 {id:'heroes-251',name:'英雄集结',year:251,era:'群英并起',kind:'fictional',capital:'xuchang',description:'曹操居中原，袁绍据河北，刘备领巴蜀荆襄，孙策控江东。四方群英同世，争夺关津与天下。',hint:'四方均有腹地与前线，先守住关隘和粮道，再集中军团突破。',factions:['cao','yuan','force-2','sunce'],note:'四势力架空试玩；来源在职人物按区域归并，在野保持在野，不限制生卒年。',layout:'legacy-heroes',rosterDistribution:'reference'},
 {id:'coalition-190',change:'黄巾主力已散，何进身亡。董卓控制朝廷，原先同营的将领各自起兵。',name:'群雄讨董',year:190,era:'初平元年',kind:'historical',capital:'chenliu',layout:'historical',rosterDistribution:'reference',description:'董卓据守关中与洛阳，关东诸侯各有城池。曹操、袁绍、孙坚与刘备从各自领地起兵。',hint:'小势力先稳住本城、招揽人才；关中势力依托关隘守备。',note:historicalNote,
  cityGroups:{cao:[13],yuan:[4],'force-6':[16,18,19,20],'force-2':[5],'force-3':[32],'force-4':[21,22],'force-5':[36,37,38,39,40,41,42],'force-7':[28,29,30,31,33,34,35],'force-9':[17],'force-12':[2],'force-13':[1],'force-14':[3,1005,1006,1007],'force-15':[7],'force-17':[8],'force-18':[12],'force-19':[9,10],'force-20':[15],zhangyang:[6],shixie:[1015,1016]}},
 {id:'warlords-194',change:'董卓已死，李傕据长安。袁绍取得邺城，孙策承父业，吕布转战兖州。',name:'群雄割据',year:194,era:'兴平元年',kind:'historical',capital:'chenliu',layout:'historical',rosterDistribution:'reference',description:'吕布乘曹操东征占据濮阳，刘备驻小沛，陶谦守下邳。孙策在庐江自立，与袁术交好，隔江面对刘繇。',hint:'曹操可回师争兖州，孙策可稳住北面，再渡江攻建业。',note:historicalNote,
  officerExclusions:[615,185],
  cityGroups:{cao:[13,14,15],yuan:[4,7,1005,1006,1007],'force-2':[10],'force-11':[12],lijue:[16,18,20],'force-4':[21,22],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-7':[19,28,29,30,31,32,33,34,35],'force-9':[11,17],sunce:[26],'force-12':[2,3,5],'force-13':[1],'force-17':[8],'force-19':[9],'force-23':[25],'force-24':[24],'force-25':[23,27],zhangyang:[6],shixie:[1015,1016]}},
 {id:'liucheng-207',change:'袁绍、袁谭已亡，袁氏余众退往辽西。孙权接掌江东，刘备依附刘表，驻新野。',name:'柳城风急',year:207,era:'建安十二年',kind:'historical',capital:'xuchang',layout:'historical',rosterDistribution:'reference',description:'袁尚、袁熙投奔乌桓，合据柳城。曹军北向，刘备驻新野，刘表守荆襄。孙权与黄祖争夺江夏。',hint:'曹操须取舍北征与南防。刘备与刘表结盟，屯新野守荆北。孙权正攻刘表，与刘备尚无同盟。',note:'柳城代表袁氏余众所依的乌桓据地。按年初战局分驻，人物登场沿用本作年表。',supplemental:true,
  cityGroups:{cao:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18],yuanshang:[1017],'force-2':[29],sunquan:[23,24,25,26,27],'force-7':[19,28,30,31,32,33,34,35],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-4':[20,21,22],gongsunkang:[1],shixie:[1015,1016]}},
 {id:'red-cliffs-208',change:'袁氏败亡，张郃已归曹操。孙权接掌江东，刘备南下依附刘表。',name:'赤壁风云',year:208,era:'建安十三年',kind:'historical',capital:'xuchang',layout:'historical',rosterDistribution:'reference',description:'曹操据有北方，刘备驻新野，孙权经营江东。荆襄、汉中与益州仍有独立势力。',hint:'刘备与刘表结盟，刘琮在襄阳。江东与新野各有打算，港口驻军与粮道决定进退。',note:historicalNote,
  cityGroups:{cao:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18],'force-2':[29],sunquan:[23,24,25,26,27],'force-7':[19,28,30,31,32,33,34,35],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-4':[20,21,22],gongsunkang:[1],shixie:[1015,1016]}},
 {id:'changban-208',change:'刘表去世，刘琮继位后降曹。刘备退往江夏，曹操进驻江陵。荆南四郡分守，江东与曹军隔江相望。',name:'长坂余波',year:208,era:'建安十三年',kind:'historical',capital:'xuchang',layout:'historical',rosterDistribution:'reference',description:'刘表病故，曹操领军江陵。刘备与刘琦守江夏、武昌，孙权在柴桑整军。孙刘尚未订盟。',hint:'江陵至江夏须经水路。柴桑可经夏口港驰援江夏，也可从陆路进入武昌。出兵仍须备妥船粮，跨境援军须另议军约。',note:'本局取长坂之后、孙刘结盟之前的局势。江夏和武昌共表刘琦与刘备的江夏防区，荆南四郡由各地守将独立经营。兵数沿用游戏规模。',officerExclusions:[80,176,191,532,637],supplemental:true,month:10,
  cityGroups:{cao:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,29,30,31],'force-2':[28],sunquan:[23,24,25,26,27],'force-32':[32],'force-33':[33],'force-34':[34],'force-35':[35],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-4':[20,21,22],gongsunkang:[1],shixie:[1015,1016]}},
 {id:'hanzhong-219',change:'曹操已取汉中，张鲁归降。荆南由孙刘分治，关羽守江陵，孙权得长沙、桂阳。',name:'汉中争雄',year:219,era:'建安二十四年',kind:'historical',capital:'xuchang',layout:'historical',rosterDistribution:'reference',description:'夏侯渊、张郃守汉中，刘备与黄忠屯兵梓潼。关羽在荆州牵制曹军，孙权已领交州。',hint:'蜀地依托关隘北进，江东可沿长江转向荆州。',note:historicalNote,
  officerExclusions:[625],
  cityGroups:{cao:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,29,30,37],'force-2':[31,33,35,36,38,39,40,41,42],sunquan:[23,24,25,26,27,28,32,34,1015,1016],gongsungong:[1]}},
 {id:'yellow-184',name:'黄巾蜂起',year:184,era:'中平元年',kind:'historical',capital:'luoyang',layout:'historical',rosterDistribution:'reference',description:'张角兄弟起兵，颍川、汝南与南阳相继响应。何进坐镇洛阳，卢植北上，皇甫嵩与朱俊分兵迎击。各地汉军合为一方。',hint:'黄巾可先打通河北与中原的粮道。汉军可由洛阳出兵，先解颍川之围。',change:'天下尚奉汉廷。曹操、孙坚、刘备都在汉军，尚未各自立足。',note:historicalNote,
  cityGroups:{'force-30':[1,2,3,4,6,8,9,10,11,13,16,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,1012,1015,1016],'force-29':[5,7,12,14,15,17]}},
 {id:'wan-197',name:'宛城之危',year:197,era:'建安二年',kind:'historical',capital:'xuchang',layout:'historical',rosterDistribution:'reference',description:'天子已迁许，曹操将南征张绣。吕布据下邳，刘备重返小沛。袁术坐拥淮南，孙策在江东立足。',hint:'张绣可倚刘表阻曹军。吕布可趁寿春与江东相争，夺取淮北。',change:'曹操收复兖州，张绣据宛。吕布从濮阳转到徐州，袁谭攻下北海。',officerExclusions:[74],note:historicalNote,
  cityGroups:{cao:[12,13,14,15,16],yuan:[4,5,6,7,8],'force-2':[10],'force-11':[9],'force-26':[17],lijue:[18,20],'force-4':[21,22],liuzhang:[36,38,39,40,41,42],'force-10':[37],'force-7':[19,28,29,30,31,32,33,34,35],'force-9':[11,26],sunce:[23,24,25,27],neutral:[1014],'force-12':[2,3],'force-13':[1],shixie:[1015,1016]}},
 {id:'tong-211',name:'潼关风雷',year:211,era:'建安十六年',kind:'historical',capital:'xuchang',layout:'historical',rosterDistribution:'reference',description:'曹操欲借道关中攻张鲁，马超、韩遂联兵相拒。刘备据江陵和荆南四郡，刘璋正为汉中之患求援。',hint:'马超可先夺长安，或回师天水解除后顾之忧。刘备若想入蜀，须给江陵留足守军。',change:'赤壁后，曹操退守襄阳，刘备立足荆州。马超接掌马腾旧部，士燮归附孙权。',officerExclusions:[194,609],note:historicalNote,
  cityGroups:{cao:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,29,30,21,26],machao:[20,22],'force-2':[31,32,33,34,35],sunquan:[23,24,25,27,28,1015,1016,1027],liuzhang:[36,38,39,40,41,42],'force-10':[19,37],gongsungong:[1]}},
 {id:'jing-215',name:'湘水争衡',year:215,era:'建安二十年',kind:'historical',capital:'ye',layout:'historical',rosterDistribution:'reference',description:'成都已定，关羽留镇江陵，郝普守零陵。孙权遣使索取荆州诸郡，吕蒙整军待发。曹操兵临汉中，张鲁仍守阳平。',hint:'刘备若把兵力都调往荆南，曹军一旦穿过汉中，便能直逼梓潼。',change:'刘璋交出成都，马超投奔刘备，庞德留在张鲁军中。孙权夺取皖城，进据庐江。',officerExclusions:[625],note:historicalNote,
  cityGroups:{cao:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,29,30,20,21,22],'force-2':[31,32,33,34,35,36,38,39,40,41,42],sunquan:[23,24,25,27,28,1015,1016,1027,26],'force-10':[19,37],gongsungong:[1]}},
 {id:'yiling-222',name:'夷陵交锋',year:222,era:'章武二年',kind:'historical',capital:'luoyang',layout:'historical',rosterDistribution:'reference',description:'刘备亲征，吴班、陈式领水军沿江东下。陆逊统领朱然、潘璋等将迎击，曹丕在北方观望两军胜负。',hint:'蜀军在永安集结，须提防上庸方向。吴军可以江陵为前线，借武昌水路接应。',change:'刘备取汉中却失荆州，关羽、张飞已故。曹丕代汉，孟达降魏，孙权移治武昌。',officerExclusions:[13,186,443],note:historicalNote,
  cityGroups:{caopi:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,29,30,19,20,21,22],'force-2':[36,38,39,40,41,42,37],sunquan:[23,24,25,27,28,1015,1016,1027,26,31,32,33,34,35],gongsungong:[1]}},
 {id:'nanzhong-225',name:'南征平叛',year:225,era:'建兴三年',kind:'historical',capital:'luoyang',layout:'historical',rosterDistribution:'reference',description:'诸葛亮准备从江州南下，魏延留镇汉中。雍闿、高定、朱褒各据一方，剧本合为孟获一军，分守建宁、云南。',hint:'蜀军要在北守与南征之间分兵。孟获可集中各部先争涪陵，或据险耗尽蜀军粮草。',change:'刘备病逝，刘禅继位。蜀吴重修旧好，南中诸部起兵。',officerExclusions:[13,386,443,516],note:historicalNote,
  cityGroups:{caopi:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,28,29,30],liushan:[36,37,38,39,40],sunquan:[23,24,25,26,27,31,32,33,34,35,1015,1016,1020],gongsungong:[1],'force-27':[41,42]}},
 {id:'qishan-228',name:'祁山北伐',year:228,era:'建兴六年',kind:'historical',capital:'luoyang',layout:'historical',rosterDistribution:'reference',description:'蜀军将出祁山，赵云、邓芝同在汉中待命。曹真、张郃守关中，马遵与姜维驻天水。江东的陆逊正与曹休隔江相持。',hint:'蜀军可先夺天水，阻断关中援军。魏军别忘了东线，主力西调会给吴军可乘之机。',change:'曹叡继位，南中已定。诸葛亮进驻汉中，姜维仍为魏将。',officerExclusions:[443,187,291,295],note:historicalNote,
  cityGroups:{caorui:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,28,29,30],liushan:[36,37,38,39,40,41,42],sunquan:[23,24,25,26,27,31,32,33,34,35,1015,1016,1020],gongsungong:[1]}},
 {id:'wuzhang-234',name:'五丈原',year:234,era:'建兴十二年',kind:'historical',capital:'luoyang',layout:'historical',rosterDistribution:'reference',description:'诸葛亮再集兵汉中，欲越秦岭与司马懿决胜关中。孙权称帝后迁都建业，陆逊坐镇武昌，合肥是吴军北进的要冲。',hint:'蜀军出关前宜备足军粮。魏军若守险待变，还得防吴军从合肥或江夏打开缺口。',change:'姜维已随诸葛亮北伐，司马懿接掌西线。公孙渊控辽东。',officerExclusions:[443,187,295,179,652],note:historicalNote,
  cityGroups:{caorui:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,28,29,30],liushan:[36,37,38,39,40,41,42],sunquan:[23,24,25,26,27,31,32,33,34,35,1015,1016,1020],gongsunyuan:[1]}},
 {id:'gaoping-249',name:'高平陵',year:249,era:'正始十年',kind:'historical',capital:'luoyang',layout:'historical',rosterDistribution:'reference',description:'高平陵之变前夕，曹爽与司马懿仍同在洛阳。夏侯霸尚属魏军，姜维在汉中伺机西进。孙权晚年，诸葛恪镇武昌。',hint:'魏军可趁两家名将齐在，先保住关中。蜀军可从汉中出击，让魏军难以兼顾淮南。',change:'辽东归魏，曹芳在位。诸葛亮、陆逊已逝，姜维、陆抗崭露头角。',officerExclusions:[187,326,626],note:historicalNote,
  cityGroups:{caofang:[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,28,29,30],liushan:[36,37,38,39,40,41,42],sunquan:[23,24,25,26,27,31,32,33,34,35,1015,1016,1020]}},
 {id:'jiange-263',name:'魏军伐蜀',year:263,era:'景耀六年',kind:'historical',capital:'luoyang',layout:'historical',rosterDistribution:'reference',description:'魏军正为伐蜀调兵，姜维与傅佥分守汉中一带，诸葛瞻留在成都。东吴陆抗驻江陵，进可争襄阳，退可保长江。',hint:'魏军可从两路压向汉中。蜀军须给梓潼留一支接应兵马，永安也不能空虚。',change:'曹奂、孙休相继即位，司马昭当国。邓艾、钟会分屯陇右与关中。',officerExclusions:[626,350],note:historicalNote,
  cityGroups:{caohuan:[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,28,29,30],liushan:[36,37,38,39,40,41,42],sunxiu:[23,24,25,26,27,31,32,33,34,35,1015,1016,1020]}},
 {id:'all-heroes-251',name:'群雄集结',year:251,era:'群雄同世',kind:'fictional',capital:'xuchang',layout:'reference',rosterDistribution:'reference',description:'按参考项目的群雄版图开局，曹操、刘备、孙坚、董卓、吕布、张角等37位有城君主同世争雄。',hint:'每位君主保留独立势力，武将分守各城；可从地图或君主列表选择。',note:'沿用参考项目的城市归属，按剧本配置驻将；生卒年无效，新增城池按区域接入。'},
];
export const NATIONAL_SCENARIO_SOURCES = [
 ['黄巾诸部与汉军进讨','https://zh.wikisource.org/zh-hans/後漢書/卷71'],
 ['建安、关中与汉中战局','https://zh.wikisource.org/zh-hans/三國志/卷01'],
 ['魏末与伐蜀','https://zh.wikisource.org/zh-hans/三國志/卷04'],
 ['辽东公孙氏','https://zh.wikisource.org/zh-hans/三國志/卷08'],
 ['南征、北伐与蜀汉末年','https://zh.wikisource.org/zh-hans/三國志/卷33'],
 ['诸葛亮北伐','https://zh.wikisource.org/zh-hans/三國志/卷35'],
 ['姜维转投与剑阁之守','https://zh.wikisource.org/zh-hans/三國志/卷44'],
 ['魏军江夏防区','https://zh.wikisource.org/zh-hans/三國志/卷18'],
 ['孙氏渡江','https://zh.wikisource.org/zh-hans/三國志/卷46'],
 ['荆州与夷陵','https://zh.wikisource.org/zh-hans/三國志/卷58'],
 ['人物与势力分布','Build/Content/Scenario/Scenario.json'],
 ['人物登场年复核','Data/Export/Scenario/剧本配置.xlsx · personSet.yearAvailable（对应运行数据 appearance）'],
 ['讨董、兖州与南征背景','https://www.quanxue.cn/ls_zhengshi/sanguozhi/sanguozhi01.html'],
 ['刘备与汉中背景','https://www.quanxue.cn/ls_zhengshi/sanguozhi/sanguozhi32.html'],
 ['孙权与江东背景','https://www.quanxue.cn/ls_zhengshi/sanguozhi/sanguozhi47.html'],
];
export {TREASURE_INITIAL_HOLDERS} from './treasure-origins.mjs';
