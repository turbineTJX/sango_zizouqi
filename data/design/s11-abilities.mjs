// SP11 editions 1 and 2. Slots 700–702 change between scenarios.
// Use game definitions only. A document never supplies executable abilities or their strength.
import {OFFICER_ASSIGNMENTS,TRAIT_IDS,STRATAGEM_IDS} from './assignments.mjs';
import {BOND_ASSIGNMENTS,BOND_IDS} from './bond-assignments.mjs';

// Both scenario editions use the same first set as the national and battle rosters.
const templates=new Map();
export function s11Template(o){
 const entry=templates.get(Number(o.id.slice(4))+o.name);
 return entry?.name===o.name?entry:undefined;
}
function register(key,profile){
 if(templates.has(key))throw Error('重复的剧本人物 '+key);
 templates.set(key,{...profile,name:key.replace(/^\d+/,'')});
}

// Only these verified identities inherit the original officer's personal abilities.
const counterparts={
 '6于禁':'jin','8卫瓘':'person-9','18袁绍':'shao','37王濬':'person-38','60贾诩':'person-61',
 '63郭嘉':'jia','69乐进':'person-70','78夏侯渊':'yuanxia','85夏侯惇':'dun','98关羽':'person-99',
 '118甘宁':'person-119','126吕布':'person-661','136姜维':'person-137','140刘备':'person-636','142诸葛亮':'person-290',
 '144许褚':'chu','150孙坚':'person-366','184曹操':'cao','185黄忠':'person-186','189皇甫嵩':'person-190',
 '227司马炎':'person-227','228王浑':'person-33','245周瑜':'person-246','254荀彧':'person-255','259荀攸':'yu',
 '262蒋琬':'person-263','263钟会':'person-264','282诸葛恪':'person-281','290徐晃':'person-291','338满宠':'person-567',
 '339曹植':'person-340','341曹仁':'person-342','347曹丕':'person-348','367孙权':'person-368','370孙策':'person-371',
 '376邓艾':'person-482','389太史慈':'person-390','395赵云':'person-396','401张华':'person-402','411张郃':'he',
 '419张昭':'person-420','432张飞':'person-433','439张辽':'liao','471典韦':'person-472','501杜预':'person-502',
 '515马超':'person-516','556法正':'person-557','557庞统':'person-558','577羊祜':'person-578','600陆抗':'person-601',
 '602陆逊':'person-603','623司马懿':'person-226','661吕蒙':'person-662','667鲁肃':'person-668','669卢植':'person-670',
 '698董卓':'person-494',
};
for(const [key,id] of Object.entries(counterparts)){
 register(key,{counterpart:id,role:'沿用本作同一人物',...OFFICER_ASSIGNMENTS[id],bonds:BOND_ASSIGNMENTS[id]||{}});
}

// Ties in the original five aptitude grades use this family. Choices still go
// through the current troop's repertoire, primary category and slot limits.
const styles={
 support:['halberd','cleanse relief purify fortify rally regrowth relay regroup'],
 scheme:['spear','ward doubt curse smoke poisonShot wildfire harass lure'],
 ambush:['spear','phalanx doubt bulwark smoke poisonShot wildfire gallop lure'],
 guard:['halberd','phalanx relief bulwark fortify rally regrowth relay regroup'],
 siege:['halberd','phalanx thrust bulwark cleave fire scatter gallop rush'],
 fire:['archer','ward doubt curse smoke fire wildfire harass lure'],
 bow:['archer','phalanx thrust bulwark cleave fire scatter gallop rush'],
 ride:['cavalry','phalanx thrust bulwark cleave fire scatter gallop rush'],
 march:['spear','phalanx thrust bulwark cleave fire scatter gallop rush'],
};
function assign(keys,role,style,traits,command){
 const [family,tactics]=styles[style]||[];
 const profile={role,family,preferred:tactics?.split(' '),traits:traits?traits.split(' '):[],stratagems:command?[command]:[]};
 for(const key of keys.split(' '))register(key,{...profile,bonds:{}});
}

// Individual choices anchored in the local biographies and historical examples in 剧本编辑器.md.
assign('0齐小白','尊贤会盟','support','talentHire speakerHandoff','morale-bulwark');
assign('1管夷吾','相齐通货、富国理财','support','merchantReach taxOrder storageRescue');
assign('2鲍叔牙','知人荐管仲','support','recommendTalent talentHire');
assign('3晏婴','出使与谏政','scheme','speakerHandoff talentPersuade');
assign('5司马穰苴','整肃军纪','guard','defenseDrill patrolReadiness','cleanse');
assign('7田因齐','稷下延士、整饬吏治','support','hallConstruction talentHire');
assign('11田单','即墨坚守与火牛反攻','fire','wallRepair urgentRepair','seize-opening');
assign('12孙膑','围魏救赵、马陵诱敌','scheme','lightMarch','ambush');
assign('17孔丘','授徒兴学、周游列国','support','recommendTalent hallConstruction talentCalm');
assign('20墨翟','守城与工巧','guard','wallRepair craftsmanResearch','fortify');
assign('23先轸','城濮奇正相用','scheme','defenseDrill','ambush');
assign('24鲁班','器械与工艺','siege','craftsmanResearch focusedResearch masterResearch');
assign('31赵雍','胡服骑射','ride','defenseDrill drillConstruction','swift');
assign('35赵奢','阏与救援','march','forcedMarch taxOrder','reinforce');
assign('36廉颇','长平持重坚守','guard','wallInspection defenseDrill','hold-relief');
assign('38蔺相如','出使与折冲','scheme','speakerHandoff talentPersuade');
assign('40李牧','雁门备边、诱敌而击','bow','patrolReadiness defenseDrill','ambush');
assign('45魏无忌','窃符救赵、礼贤下士','march','talentHire hallConstruction','reinforce');
assign('46李悝','尽地力与平籴','support','farmYield purchaseFill');
assign('47西门豹','治邺引水灌田','support','irrigationYield farmConstruction');
assign('50吴起','选练魏武卒、治军变法','guard','defenseDrill recruitFill patrolReadiness','cao-wuchao');
assign('62商鞅','变法、重农与军功激励','support','taxOrder recruitFill farmYield');
assign('66张仪','连横游说','scheme','speakerHandoff talentPersuade');
assign('71白起','长平断援、分割围困','siege','forcedMarch','blockade');
assign('72王翦','伐楚持重、蓄锐而发','guard','provision defenseDrill','seize-opening');
assign('73嬴政','一统后推行政令与营建','support','laborDeal militaryConstruction taxOrder');
assign('74吕不韦','经商与延揽宾客','support','merchantReach marketYield hallConstruction');
assign('77蒙恬','北边筑塞','guard','militaryConstruction wallInspection','fortify');
assign('84司马错','经略巴蜀','march','forcedMarch','seize-opening');
assign('90孙叔敖','治水兴农','support','irrigationYield farmYield');
assign('92养由基','善射','bow','defenseDrill');
assign('105越勾践','休养生息、积蓄国力','support','reserveGrain recruitFill','refresh');
assign('106范蠡','辅越谋国、陶朱经商','scheme','merchantReach grainSale partnershipDeal','focused-plan');
assign('113孙武','兵法谋攻与治军','scheme','defenseDrill patrolReadiness','focused-plan');
assign('114伍员','经营吴都、辅吴用兵','siege','militaryConstruction wallRepair','seize-opening');
assign('119乐毅','合纵伐齐、抚定城邑','march','talentCalm speakerHandoff','heal');
assign('120苏秦','合纵游说','scheme','speakerHandoff talentPersuade');
assign('129范增','辅项献策','scheme','talentPersuade','focused-plan');
assign('131彭越','扰楚后方、截粮','march','lightMarch forcedMarch','blockade');
assign('132韩信','井陉背水、奇兵易帜','ambush','lightMarch defenseDrill','reinforce');
assign('137陈平','离间与解围','scheme','speakerHandoff','disrupt');
assign('141刘彻','用人开边','support','talentHire recruitFill');
assign('143萧何','守关中、转漕补军、荐韩信','support','relayCargo provision recommendTalent','refresh');
assign('151周亚夫','细柳治军、平叛断粮','guard','defenseDrill wallInspection','blockade');
assign('158桑弘羊','盐铁与平准','support','taxOrder marketYield purchaseFill');
assign('162卫青','骑军远征、漠北会战','ride','forcedMarch defenseDrill','cao-wuchao');
assign('163刘基','辅明筹谋','scheme','talentPersuade','focused-plan');
assign('164霍去病','轻骑深入、远征河西','ride','lightMarch forcedMarch','swift');
assign('169张骞','出使西域、通商','support','speakerHandoff merchantReach');
assign('170李广','骑射与边防','bow','patrolReadiness','seize-opening');
assign('173赵充国','屯田筹粮、持重安边','guard','armyFarm provision','hold-relief');
assign('182徐达','北伐统军、治军严整','march','defenseDrill forcedMarch','cao-wuchao');
assign('208班超','经营西域、联络诸国','march','speakerHandoff lightMarch','ambush');
assign('225赵匡胤','禁军整顿与统一筹划','guard','defenseDrill talentHire','cao-wuchao');
assign('231谢玄','组建北府兵、淝水决战','siege','recruitFill defenseDrill','seize-opening');
assign('248朱棣','北征与营建','ride','militaryConstruction forcedMarch','swift');
assign('266姚广孝','靖难谋划','scheme','recommendTalent','focused-plan');
assign('269慕容恪','统骑列阵','ride','defenseDrill','morale-bulwark');
assign('270慕容垂','统骑用奇、复燕','ride','forcedMarch','ambush');
assign('289张良','运筹帷幄、联络诸侯','scheme','speakerHandoff recommendTalent','focused-plan');
assign('306王猛','治秦理政、整顿吏治','support','taxOrder talentHire patrolReadiness','cleanse');
assign('310郑和','远航与外交','support','relayCargo speakerHandoff merchantReach');
assign('319刘裕','北伐与水陆并进','march','forcedMarch relayCargo','seize-opening');
assign('359陈庆之','北进连克诸城','march','forcedMarch','swift');
assign('365朱元璋','屯田筑城、整军立制','guard','armyFarm militaryConstruction recruitFill','fortify');
assign('377拓跋焘','统骑远征','ride','forcedMarch','swift');
assign('378元宏','迁都改制','support','taxOrder laborDeal talentHire');
assign('404宇文泰','军制与统军','guard','defenseDrill recruitFill','cao-wuchao');
assign('424武曌','选才与察吏','support','talentHire recommendTalent taxOrder');
assign('447韦孝宽','玉壁坚守、用间','guard','wallRepair wallInspection','disrupt');
assign('453杨坚','开皇治政与积谷','support','storageRescue reserveGrain taxOrder');
assign('455高熲','辅政、规划平陈','support','taxOrder provision','focused-plan');
assign('475李世民','虎牢统军、临阵破敌与用人','march','defenseDrill talentHire forcedMarch','seize-opening');
assign('481刘秀','昆阳驰援、中兴用人','march','talentHire talentCalm','reinforce');
assign('484魏徵','直谏与察人','support','recommendTalent talentCalm');
assign('485李靖','远袭定襄、出奇制胜','ride','lightMarch forcedMarch','ambush');
assign('491薛仁贵','骑射建功','bow','defenseDrill','seize-opening');
assign('506郭子仪','平叛统军与招抚','guard','talentCalm speakerHandoff','morale-bulwark');
assign('518李愬','雪夜入蔡州','march','lightMarch forcedMarch','ambush');
assign('526张巡','睢阳守城','guard','wallInspection urgentRepair','hold-relief');
assign('531王守仁','平乱、讲学','scheme','talentCalm hallConstruction','disrupt');
assign('552李克用','沙陀骑军','ride','forcedMarch','swift');
assign('560李存孝','勇冠军中、冲阵','ride','lightMarch');
assign('635刘邦','知人用将、联结诸侯','support','talentHire recommendTalent speakerHandoff','morale-bulwark');
assign('640范仲淹','西北守边、兴学','guard','wallInspection hallConstruction','fortify');
assign('644王安石','新法与农田水利','support','irrigationYield taxOrder marketYield');
assign('653岳飞','岳家军严整、练兵御敌','guard','defenseDrill patrolReadiness drillConstruction','morale-bulwark');
assign('655韩世忠','水军拒敌','guard','patrolReadiness','blockade');
assign('660项籍','巨鹿破釜沉舟、勇决','siege','forcedMarch','all-out');
assign('662于谦','京师保卫、整备城防','guard','urgentRepair militaryConstruction','fortify');
assign('663杨再兴','轻骑陷阵','ride','lightMarch');
assign('678张居正','清丈与赋役改革','support','taxOrder farmYield');
assign('681戚继光','东南练兵、蓟镇修防','guard','defenseDrill wallRepair drillConstruction','cleanse');
assign('692郑成功','海上进军与经略','march','relayCargo armyFarm','blockade');
assign('700冒顿单于','整合与统率骑军','ride','defenseDrill forcedMarch','ambush');
assign('700秦驷','用张仪、拓展秦地','support','talentHire speakerHandoff');
assign('701蒯彻','纵横献策','scheme','talentPersuade');
assign('701秦荡','好力尚勇','siege','recruitFill');
assign('702李左车','井陉献策','scheme','lightMarch','blockade');
assign('702秦稷','用将扩张','support','talentHire recruitFill');

// Shared roles, by explicit roster. No skill is granted for a stat threshold or a guessed SIRE trait.
assign('4田恒 68魏冉 160吕雉 166霍光 415高澄 483长孙无忌 596徐温','执掌朝政','support','successor');
assign('13薛文 34赵胜 101黄歇 117郭隗 115燕职','广纳门客','support','hallConstruction talentHire');
assign('14邹忌 127叔向 153贾谊 154袁盎 157主父偃 218杜乔 251陈元达 371方孝孺 391高允 510李绦 519陆贽','谏议','support','talentCalm');
assign('15邹衍 55韩非 56庄周 103老聃 165杨朱 280扬雄','诸子学说','scheme','steadyResearch');
assign('19孟轲 104荀况 159董仲舒 181宋濂 210郑玄 524韩愈 676朱熹','讲学授业','support','hallConstruction recommendTalent');
assign('16鲁仲连 30张孟谈 67公孙衍 91申公巫臣 93申包胥 99陈轸 111吴季札 121苏代 172苏武 273富弼 276郦食其 392李顺 448陆贾 528费禕 651娄敬 758赵延寿','使节游说','scheme','speakerHandoff talentPersuade');
assign('21晋重耳 44魏斯 57秦任好 61秦渠梁 86熊旅 109吴阖闾 125项梁 304苻坚 343李渊','延揽贤才','support','talentHire recommendTalent');
assign('22狐偃 33荀罃 59蹇叔 64樗里疾 81尉缭 116谢安 237温峤 256张宾 283皇甫真 287权翼 297王买德 390崔浩 472李密 513李泌 538敬翔 565郭崇韬 625赵普 755郗超','军政谋划','scheme','recommendTalent','focused-plan');
assign('25荀息 70范雎 88士蒍 155晁错 408斛斯椿 466徐阶 597严可求 785袁袭 792李振','谋划离间','scheme','talentPersuade');
assign('26赵衰 48翟璜 186邓禹 202李膺 320刘穆之 342王俭 407王潮 497张九龄 521裴度 522高拱 762韩企先','荐贤辅政','support','recommendTalent');
assign('27赵盾 53韩厥 177萧望之 260苏章 216李固 241王坦之 333蔡兴宗 375杨士奇 387杨溥 431崔暹 496狄仁杰 499宋璟 548杨廷和 609徒单镒 633李沆 641包拯 652赵鼎 763纥石烈良弼 777士会','整饬吏治','support','successor talentCalm');
assign('41韩武 54申不害 75李斯 128子产 397李冲 446苏绰 638苏威 699王莽 781熊疑','制度与赋役','support','taxOrder successor');
assign('42魏绦 203祭肜 212张奂 462长孙晟 773王崇古 788由余','抚边交涉','support','speakerHandoff talentCalm');
assign('52惠施 100屈平 161司马相如 168司马迁 207班固 240王羲之 356范云 357沈约 449庾信 457李德林 512颜真卿 543苏轼 642欧阳修 643司马光 697完颜希尹','文史著述','support','steadyResearch');
assign('58百里奚 87令尹子文 139张俭 176丙吉 178魏相 226王导 288尹纬 294吕夷简 303苻雄 337王弘 386杨荣 433杨愔 498姚崇 587范质 588王溥 613赵季良 760萧孝穆','内政治理','support','successor');
assign('83赵佗 97沈诸梁 204窦融 219沐英 222张轨 264慕容廆 278冯跋 298李暠 316李雄 317刘隐 429王审知 468贺娄子干 525韦皋 607王建','安民开拓','support','talentCalm farmConstruction');
assign('107文种 179李善长 188寇恂 281阳骛 381元澄 469文彦博 564张承业 761刘彦宗','留守供给','support','provision storageRescue');
assign('133萧绰 138韩德让 480房玄龄 482杜如晦 523李德裕 586王朴 634寇准 666虞允文 796胡宗宪','军政统筹','support','talentHire provision','focused-plan');
assign('145曹参 192冯异 233陶侃 277陈蒨 340萧道成 430留从效 509高崇文 555李嗣源 578刘知远 581郭威 599徐知诰 626曹彬','抚众治军','guard','talentCalm patrolReadiness','heal');
assign('211张衡 558祖冲之 677沈括 691徐光启','历算与工艺','support','steadyResearch craftsmanResearch');
assign('229庾亮 252游子远 279封弈 305苻融 321谢晦 380元勰 451王轨 563盖寓 576桑维翰 589魏仁浦 617梁震 632张齐贤 687完颜宗干 770窦婴 771韩安国 798薛赞','辅佐谋议','scheme','talentPersuade');
assign('234刘琨 476李隆基 590王峻 668辛弃疾','文武振众','support','recruitFill');
assign('272韩琦 355张全义 536娄师德 689熊廷弼','边地营田','support','armyFarm provision');
assign('291姚兴 318范长生 353萧衍','教化安众','support','talentCalm');
assign('520刘晏 598骆知祥 601宋齐丘 620高郁 793杨炎','理财度支','support','taxOrder marketYield');
assign('572任圜 580冯道 612孟知祥 619马殷 757韩延徽','经营地方','support','merchantReach marketConstruction');
assign('605钱镠','修堤治水','guard','irrigationYield wallRepair');
assign('49董安于 215朱文正 334臧质 345垣崇祖 361昌义之 450王思政 493耿恭 527杜杲 534张仁愿 542余玠 603刘仁赡 688孙承宗 690袁崇焕 787秦开','修城守塞','guard','wallInspection wallRepair','fortify');
assign('224苟唏 238郗鉴 302苻健 346柳世隆 358韦叡 364羊侃 368王琳 427段韶 562李嗣昭 648赵方 649李纲 650宗泽 656吴玠 657吴璘 658刘錡 671孟珙 765仆散揆','固守待机','guard','patrolReadiness','hold-relief');
assign('171李陵 257田横 672文天祥 673达奚长儒 767完颜彝 797张煌言','危局坚守','guard','urgentRepair');
assign('195祭遵 214皇甫规 322檀道济 382长孙嵩 434于谨 479仆散忠义 500王忠嗣 507李光弼 511段秀实 516马燧 567符存审 631耶律仁先 679谭纶 680俞大猷','整军训练','guard','defenseDrill','cleanse');
assign('418杨一清 529张议潮 530唐休璟 637曹玮 645王韶 646章楶 683李成梁','经营边防','guard','patrolReadiness militaryConstruction','fortify');
assign('89桓石虔 146樊哙 148夏侯婴 199铫期 300朱能 344周盘龙 474李穆 487秦琼 488尉迟恭 517浑瑊 570元行钦 571夏鲁奇','亲卫救援','guard','patrolReadiness');
assign('112吴庆忌 123盖延 193贾复 200马武 249李庠 307张蚝 354李唐宾 373周文育 398杨大眼 409拓跋虔 422彭乐 442侯莫陈崇 444杨忠 489罗士信 540葛从周 549王彦章 569李建及 579史弘肇 584药元福 591薛万均 615赵廷隐 618苻生 682刘綎 786周本','临阵勇力','siege','');
assign('95成得臣 130英布 198常遇春 258冉闵 308邓羌 332薛安都 349萧摩诃 400崔延伯 417高敖曹 428高长恭 438李弼 467张须陀 490程知节 592薛万彻 628杨业 659岳云 783杨存中','冲锋陷阵','siege','lightMarch');
assign('124完颜银术可 134耶律休哥 147灌婴 167完颜娄室 187吴汉 201耿秉 205李文忠 220蓝玉 267慕容翰 384于栗磾 405拓跋仪 426斛律光 458史万岁 477李道宗 508仆固怀恩 533契苾何力 554马芳 566周德威 568史建瑭 573高行周 594朱瑾 759高模翰 780完颜斡鲁','骑军突击','ride','forcedMarch','swift');
assign('152耶律德光 180拓跋珪 243刘渊 253石勒 265慕容皝 336耶律亿 406尔朱荣 414高欢 539安禄山 553李存勖 636耶律大石 664完颜旻 768完颜宗弼','统率骑军','ride','defenseDrill','seize-opening');
assign('206窦宪 312吕光 492苏定方 502高仙芝 535侯君集 684李如松 772冯胜','远征奔袭','march','forcedMarch lightMarch','swift');
assign('175陈汤 221马隆 244刘聪 246徒单克宁 247刘曜 327朱超石 399奚康生 413贺拔岳 425斛律金 445蔡佑 514李晟 574符彦卿 754孟观 790张永德','远射牵制','bow','patrolReadiness');
assign('110吴夫差 268侯瑱 350陈显达 366王僧辩 372杜僧明 374吴明彻 454杨素 478李孝恭 561李存进 604林仁肇 606顾全武 611许德勋 614李仁罕 675李宝 694廖永忠','水上转运与进军','march','relayCargo','reinforce');
assign('494刘仁轨 546钱元瓘 595李神福 627潘美','水陆火攻','fire','lightMarch','zhou-redcliffs');
assign('223张方 250王弥 255石虎 420侯景 551史思明 616高季兴 629王全斌','攻取辎重','march','treasurePlunder');
assign('9匡章 10田忌 102项燕 135耶律斜轸 209虞诩 239谢艾 261潘崇彻 286姚苌 295沮渠蒙逊 299赫连勃勃 324王镇恶 325沈田子 328沈林子 335耶律曷鲁 360裴邃 423慕容绍宗 459韩擒虎 465于仲文 495裴行俭 537朱温 550刘鄩 639狄青 670毕再遇','出奇制胜','ambush','lightMarch','ambush');
assign('28赵鞅 29赵毋恤 51荀瑶 94沈尹戌 108耶律挞烈 156耶律屋质 174冯奉世 242桓冲 402邢峦 464宇文述 461纥石烈志宁 504哥舒翰 630李继隆 764完颜合达 789李重进','统军协同','guard','defenseDrill','morale-bulwark');
assign('39庞煖 43魏舒 82章邯 191岑彭 194耿弇 230桓温 235祖逖 348陈霸先 416高洋 435宇文邕 486李绩 582郭荣 693李定国 779栾书','统军进取','march','recruitFill defenseDrill','seize-opening');
assign('65甘茂 76蒙骜 79王贲 96昭阳 149周勃 217傅友德 293张玉 326朱龄石 396慕容白曜 412秦彦晖 452尉迟迥 460贺若弼 622张辅 686完颜宗望 695邓愈','攻取城邑','siege','militaryConstruction','seize-opening');
assign('80李信 183郦商 190来歙 196马援 232刘牢之 274慕容隆 275慕容农 315李流 330沈庆之 363兰钦 369侯安都 388叔孙建 421窦泰 443达奚武 456梁睿 503封常清 541朱珍 545氏叔琮 559李从珂 583郭崇 608华洪 610许存 647种谔 784李显忠 791刘知俊 795完颜撒离喝','机动进军','march','forcedMarch');
assign('704义渠戎王 705蜀王 706巴王','无列传，沿用通用分配','','');
assign('32周访 197梁慬 213段熲 323刘道规 379元英 385奚斤 410徒单合喜 436宇文宪 437独孤信 473杨义臣 505秦良玉 532黑齿常之 547杨师厚 585慕容延钊 593杨行密 674完颜宗翰 685麻贵 696汤和 766仆散安贞 769完颜宗辅 775尉元 799姚硕德','独当一面','guard','defenseDrill','morale-bulwark');
assign('122剧辛 309吕婆楼 311梁平老 394古弼 654张浚 665完颜撒改 776荀林父','军政参议','scheme','successor');
assign('236王敦 271慕容德 284姚弋仲 285姚襄 292乞伏乾归 296秃发傉檀 301苻洪 313苻登 314李特 463杨玄感 470王世充 575石敬瑭 621周行逢 624赵光义 703戴偃','聚众经营','support','recruitFill');
assign('329王玄谟 331柳元景 351裴叔业 352崔慧景 362曹景宗 383长孙道生 393陆俟 403李崇 440赵贵 441李虎 544庞师古 756杨安 774源贺 778郤克 782景阳','带兵出征','siege','patrolReadiness');
assign('794高骈','筑城与守边','guard','militaryConstruction');

// Fixed caps. Keep the top tier of each common bond attainable by six units,
// and keep the roster of advanced bonds small. The two original 背水 members
// in this cast are joined by four officers, with 韩信 as the two-point core.
function grant(bond,three,two,one){
 for(const [index,keys] of [one,two,three].entries()){
  if(!keys)continue;
  for(const key of keys.split(' ')){
   const entry=templates.get(key);
   if(!entry||entry.counterpart||entry.bonds[bond])throw Error('无效的剧本羁绊 '+key+' '+bond);
   entry.bonds[bond]=index+1;
  }
 }
}
grant('bondPower','','50吴起 71白起 198常遇春 258冉闵 319刘裕',
 '95成得臣 123盖延 193贾复 200马武 231谢玄 249李庠 307张蚝 308邓羌 329王玄谟 331柳元景 351裴叔业 352崔慧景 354李唐宾 362曹景宗 373周文育 383长孙道生 393陆俟 398杨大眼 400崔延伯 403李崇 409拓跋虔 422彭乐 438李弼 440赵贵 441李虎 442侯莫陈崇 444杨忠 489罗士信 490程知节 540葛从周 544庞师古 549王彦章 569李建及 579史弘肇 584药元福 591薛万均 592薛万彻 615赵廷隐 618苻生 628杨业 659岳云 682刘綎 701秦荡 756杨安 774源贺 778郤克 782景阳 783杨存中 786周本');
grant('bondArmor','','36廉颇 72王翦 269慕容恪 507李光弼 681戚继光',
 '215朱文正 224苟唏 334臧质 345垣崇祖 361昌义之 450王思政 487秦琼 539安禄山 562李嗣昭 593杨行密 603刘仁赡 650宗泽 662于谦 673达奚长儒 765仆散揆 768完颜宗弼');
grant('bondHaste','560李存孝','198常遇春 217傅友德 349萧摩诃 428高长恭 467张须陀',
 '80李信 183郦商 190来歙 196马援 232刘牢之 274慕容隆 275慕容农 315李流 330沈庆之 363兰钦 369侯安都 388叔孙建 421窦泰 443达奚武 456梁睿 503封常清 541朱珍 545氏叔琮 559李从珂 583郭崇 608华洪 610许存 647种谔 784李显忠 791刘知俊 795完颜撒离喝');
grant('bondSpirit','481刘秀','21晋重耳 235祖逖 304苻坚 664完颜旻',
 '0齐小白 7田因齐 17孔丘 19孟轲 28赵鞅 34赵胜 44魏斯 57秦任好 61秦渠梁 86熊旅 107文种 109吴阖闾 115燕职 116谢安 117郭隗 125项梁 133萧绰 141刘彻 204窦融 234刘琨 291姚兴 343李渊 353萧衍 424武曌 476李隆基 635刘邦');
grant('bondSuppress','71白起','94沈尹戌 114伍员 163刘基 194耿弇 513李泌',
 '12孙膑 22狐偃 33荀罃 39庞煖 59蹇叔 64樗里疾 81尉缭 102项燕 129范增 131彭越 151周亚夫 209虞诩 214皇甫规 239谢艾 283皇甫真 287权翼 297王买德 390崔浩 472李密 538敬翔 565郭崇韬 625赵普 755郗超');
grant('bondRaid','','31赵雍 132韩信 182徐达 359陈庆之 475李世民 660项籍',
 '9匡章 10田忌 39庞煖 43魏舒 82章邯 191岑彭 194耿弇 205李文忠 230桓温 235祖逖 253石勒 267慕容翰 330沈庆之 348陈霸先 377拓跋焘 416高洋 423慕容绍宗 435宇文邕 438李弼 458史万岁 486李绩 492苏定方 505秦良玉 553李存勖 566周德威 639狄青 664完颜旻 686完颜宗望 693李定国 779栾书');
grant('bondEscort','','146樊哙 148夏侯婴 199铫期 474李穆 488尉迟恭 517浑瑊',
 '2鲍叔牙 26赵衰 89桓石虔 166霍光 288尹纬 300朱能 303苻雄 344周盘龙 382长孙嵩 487秦琼 511段秀实 570元行钦 571夏鲁奇');
grant('bondSwift','164霍去病','31赵雍 134耶律休哥 147灌婴 162卫青 220蓝玉 377拓跋焘',
 '35赵奢 124完颜银术可 152耶律德光 167完颜娄室 180拓跋珪 187吴汉 201耿秉 205李文忠 206窦宪 243刘渊 248朱棣 253石勒 265慕容皝 267慕容翰 312吕光 336耶律亿 384于栗磾 405拓跋仪 406尔朱荣 414高欢 426斛律光 458史万岁 477李道宗 492苏定方 502高仙芝 508仆固怀恩 533契苾何力 535侯君集 539安禄山 552李克用 553李存勖 554马芳 566周德威 568史建瑭 573高行周 594朱瑾 636耶律大石 684李如松 700冒顿单于 759高模翰 768完颜宗弼 772冯胜 780完颜斡鲁');
grant('bondBulwark','526张巡','36廉颇 447韦孝宽 662于谦',
 '20墨翟 49董安于 77蒙恬 171李陵 173赵充国 215朱文正 224苟唏 238郗鉴 257田横 302苻健 334臧质 345垣崇祖 346柳世隆 358韦叡 361昌义之 364羊侃 368王琳 427段韶 450王思政 493耿恭 527杜杲 534张仁愿 542余玠 562李嗣昭 603刘仁赡 605钱镠 640范仲淹 648赵方 649李纲 650宗泽 655韩世忠 656吴玠 657吴璘 658刘錡 671孟珙 672文天祥 673达奚长儒 688孙承宗 690袁崇焕 765仆散揆 767完颜彝 787秦开 794高骈 797张煌言');
grant('bondVolley','','40李牧 92养由基 170李广 491薛仁贵 514李晟 656吴玠',
 '171李陵 175陈汤 221马隆 244刘聪 246徒单克宁 247刘曜 327朱超石 399奚康生 413贺拔岳 425斛律金 426斛律光 445蔡佑 462长孙晟 574符彦卿 657吴璘 754孟观 783杨存中 790张永德');
grant('bondLastStand','','132韩信','526张巡 660项籍 663杨再兴');
grant('bondScholar','','1管夷吾 106范蠡 113孙武 163刘基 289张良 390崔浩',
 '3晏婴 7田因齐 15邹衍 17孔丘 19孟轲 22狐偃 26赵衰 33荀罃 48翟璜 52惠施 55韩非 56庄周 59蹇叔 64樗里疾 74吕不韦 81尉缭 100屈平 103老聃 104荀况 116谢安 122剧辛 133萧绰 138韩德让 159董仲舒 161司马相如 165杨朱 168司马迁 181宋濂 186邓禹 202李膺 207班固 210郑玄 211张衡 229庾亮 237温峤 240王羲之 252游子远 279封弈 280扬雄 283皇甫真 287权翼 297王买德 305苻融 309吕婆楼 311梁平老 320刘穆之 321谢晦 342王俭 356范云 357沈约 380元勰 394古弼 407王潮 424武曌 449庾信 451王轨 455高熲 457李德林 472李密 480房玄龄 482杜如晦 497张九龄 512颜真卿 521裴度 522高拱 523李德裕 524韩愈 531王守仁 538敬翔 543苏轼 558祖冲之 563盖寓 565郭崇韬 576桑维翰 586王朴 589魏仁浦 617梁震 625赵普 632张齐贤 634寇准 642欧阳修 643司马光 654张浚 665完颜撒改 666虞允文 676朱熹 677沈括 687完颜宗干 691徐光启 697完颜希尹 755郗超 762韩企先 770窦婴 771韩安国 776荀林父 796胡宗宪 798薛赞');
grant('bondSpread','454杨素','310郑和 478李孝恭',
 '110吴夫差 169张骞 191岑彭 268侯瑱 324王镇恶 326朱龄石 350陈显达 366王僧辩 372杜僧明 374吴明彻 561李存进 604林仁肇 606顾全武 610许存 611许德勋 614李仁罕 655韩世忠 675李宝 692郑成功 694廖永忠 696汤和');
grant('bondFinisher','','92养由基 130英布 332薛安都 428高长恭 560李存孝',
 '95成得臣 124完颜银术可 183郦商 308邓羌 349萧摩诃 400崔延伯 417高敖曹 467张须陀 490程知节 555李嗣源 592薛万彻 628杨业 659岳云');
grant('bondAntiHorse','40李牧','653岳飞',
 '77蒙恬 173赵充国 196马援 203祭肜 212张奂 221马隆 418杨一清 500王忠嗣 529张议潮 530唐休璟 542余玠 637曹玮 640范仲淹 645王韶 646章楶 658刘錡 671孟珙 683李成梁 688孙承宗 689熊廷弼 690袁崇焕');
grant('bondSiegebreak','79王贲','324王镇恶 359陈庆之',
 '24鲁班 65甘茂 76蒙骜 84司马错 96昭阳 119乐毅 149周勃 217傅友德 293张玉 326朱龄石 396慕容白曜 412秦彦晖 452尉迟迥 460贺若弼 622张辅 686完颜宗望 692郑成功 695邓愈');
grant('bondSteady','50吴起','151周亚夫 653岳飞 681戚继光',
 '2鲍叔牙 5司马穰苴 14邹忌 27赵盾 28赵鞅 29赵毋恤 32周访 38蔺相如 42魏绦 46李悝 47西门豹 51荀瑶 53韩厥 58百里奚 87令尹子文 90孙叔敖 108耶律挞烈 119乐毅 127叔向 139张俭 145曹参 153贾谊 154袁盎 156耶律屋质 157主父偃 174冯奉世 176丙吉 177萧望之 178魏相 192冯异 195祭遵 197梁慬 203祭肜 212张奂 213段熲 214皇甫规 216李固 218杜乔 226王导 233陶侃 241王坦之 242桓冲 251陈元达 260苏章 277陈蒨 288尹纬 294吕夷简 303苻雄 306王猛 322檀道济 323刘道规 333蔡兴宗 337王弘 340萧道成 371方孝孺 375杨士奇 378元宏 379元英 382长孙嵩 385奚斤 386杨荣 387杨溥 391高允 402邢峦 410徒单合喜 430留从效 431崔暹 433杨愔 434于谨 436宇文宪 437独孤信 461纥石烈志宁 462长孙晟 464宇文述 473杨义臣 479仆散忠义 484魏徵 496狄仁杰 498姚崇 499宋璟 500王忠嗣 504哥舒翰 505秦良玉 509高崇文 510李绦 511段秀实 516马燧 519陆贽 532黑齿常之 547杨师厚 548杨廷和 555李嗣源 567符存审 578刘知远 581郭威 585慕容延钊 587范质 588王溥 593杨行密 599徐知诰 609徒单镒 613赵季良 626曹彬 630李继隆 631耶律仁先 633李沆 641包拯 652赵鼎 674完颜宗翰 678张居正 679谭纶 680俞大猷 685麻贵 696汤和 760萧孝穆 763纥石烈良弼 764完颜合达 766仆散安贞 769完颜宗辅 773王崇古 775尉元 777士会 788由余 789李重进 799姚硕德');
grant('bondMuster','365朱元璋','73嬴政 404宇文泰 582郭荣',
 '4田恒 13薛文 34赵胜 41韩武 45魏无忌 54申不害 62商鞅 68魏冉 75李斯 83赵佗 97沈诸梁 101黄歇 105越勾践 107文种 115燕职 117郭隗 128子产 141刘彻 143萧何 158桑弘羊 160吕雉 166霍光 179李善长 188寇恂 204窦融 219沐英 222张轨 236王敦 264慕容廆 271慕容德 272韩琦 278冯跋 281阳骛 284姚弋仲 285姚襄 292乞伏乾归 296秃发傉檀 298李暠 301苻洪 313苻登 314李特 316李雄 317刘隐 355张全义 381元澄 397李冲 415高澄 429王审知 446苏绰 453杨坚 463杨玄感 468贺娄子干 469文彦博 470王世充 483长孙无忌 520刘晏 525韦皋 536娄师德 564张承业 572任圜 575石敬瑭 580冯道 596徐温 598骆知祥 601宋齐丘 607王建 612孟知祥 619马殷 620高郁 621周行逢 624赵光义 638苏威 644王安石 689熊廷弼 699王莽 700秦驷 702秦稷 703戴偃 757韩延徽 761刘彦宗 781熊疑 793杨炎');
grant('bondSkirmish','485李靖','131彭越 164霍去病 270慕容垂 518李愬 639狄青',
 '135耶律斜轸 223张方 250王弥 255石虎 261潘崇彻 286姚苌 295沮渠蒙逊 299赫连勃勃 325沈田子 328沈林子 335耶律曷鲁 360裴邃 420侯景 459韩擒虎 465于仲文 495裴行俭 537朱温 550刘鄩 551史思明 616高季兴 629王全斌 670毕再遇 702李左车');
grant('bondSong','','225赵匡胤 475李世民 481刘秀 506郭子仪 635刘邦',
 '0齐小白 5司马穰苴 21晋重耳 44魏斯 57秦任好 61秦渠梁 86熊旅 109吴阖闾 125项梁 197梁慬 234刘琨 291姚兴 304苻坚 318范长生 323刘道规 343李渊 353萧衍 404宇文泰 476李隆基 582郭荣 590王峻 668辛弃疾');
grant('bondCrusher','','114伍员 182徐达 319刘裕',
 '32周访 82章邯 112吴庆忌 213段熲 230桓温 255石虎 332薛安都 362曹景宗 366王僧辩 388叔孙建 420侯景 460贺若弼 473杨义臣 533契苾何力 541朱珍 693李定国 778郤克 791刘知俊');
grant('bondDoubt','','137陈平 256张宾',
 '25荀息 70范雎 88士蒍 155晁错 157主父偃 160吕雉 208班超 266姚广孝 408斛斯椿 414高欢 466徐阶 513李泌 531王守仁 597严可求 701蒯彻 785袁袭 792李振');
grant('bondLure','12孙膑','239谢艾 270慕容垂',
 '9匡章 10田忌 23先轸 102项燕 135耶律斜轸 209虞诩 261潘崇彻 286姚苌 295沮渠蒙逊 299赫连勃勃 325沈田子 328沈林子 335耶律曷鲁 360裴邃 423慕容绍宗 459韩擒虎 465于仲文 495裴行俭 537朱温 550刘鄩 670毕再遇');
grant('bondFire','','11田单 494刘仁轨',
 '23先轸 45魏无忌 110吴夫差 231谢玄 268侯瑱 350陈显达 358韦叡 372杜僧明 374吴明彻 454杨素 478李孝恭 546钱元瓘 595李神福 604林仁肇 606顾全武 611许德勋 614李仁罕 627潘美 666虞允文 675李宝 680俞大猷 694廖永忠');
grant('bondChain','','66张仪 120苏秦',
 '16鲁仲连 30张孟谈 38蔺相如 42魏绦 67公孙衍 70范雎 91申公巫臣 93申包胥 99陈轸 111吴季札 121苏代 169张骞 172苏武 208班超 273富弼 276郦食其 310郑和 392李顺 448陆贾 528费禕 651娄敬 758赵延寿');
grant('bondMartial','','258冉闵 398杨大眼 417高敖曹 491薛仁贵 663杨再兴',
 '112吴庆忌 123盖延 193贾复 200马武 249李庠 307张蚝 354李唐宾 373周文育 409拓跋虔 422彭乐 442侯莫陈崇 444杨忠 489罗士信 540葛从周 549王彦章 569李建及 579史弘肇 584药元福 591薛万均 615赵廷隐 618苻生 682刘綎 786周本');
grant('bondDisciplineBreak','137陈平','266姚广孝 447韦孝宽',
 '4田恒 25荀息 30张孟谈 66张仪 88士蒍 91申公巫臣 99陈轸 120苏秦 121苏代 155晁错 408斛斯椿 466徐阶 597严可求 785袁袭 792李振');
grant('bondEnfeeble','289张良','106范蠡 113孙武 129范增 256张宾',
 '3晏婴 14邹忌 16鲁仲连 52惠施 67公孙衍 93申包胥 111吴季札 172苏武 237温峤 273富弼 276郦食其 392李顺 448陆贾 528费禕 651娄敬 758赵延寿');

// Keep identities and roles, including verified counterparts, without importing a
// second pool of personal actions or allowing templates to bypass the roster limit.
for(const entry of templates.values()){
 entry.traits=entry.traits.filter(id=>TRAIT_IDS.includes(id)).slice(0,1);
 entry.stratagems=entry.stratagems.filter(id=>STRATAGEM_IDS.includes(id)).slice(0,1);
 entry.bonds=Object.fromEntries(Object.entries(entry.bonds).filter(([id])=>BOND_IDS.includes(id)).slice(0,1));
}
