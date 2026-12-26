import {MOVES,PERSONAL_UPGRADES} from './battle-branches.mjs';
// Fixed points by stable officer ID. Groups give one, two and three points respectively.
export const FIELD_BONDS={
 bondMusic:{
  name:'音律',group:'支援',actions:["全军入场战意 +3","全军入场战意 +6","各队每种普通战法第一次施放时，当场完整再奏一次。两次只花一次次数"],
  plan:"把最想连放的战法带上。火计能连烧两次，整队也能连给两轮盾",counter:"分开站，别让同一片人吃两遍范围伤害",
  groups:[["person-267","person-388","person-246"],["person-216"],[]]},
 bondMercy:{
  name:'仁心',group:'支援',actions:["每 10 回合救回各队现有伤兵的 5%","每 10 回合救回各队现有伤兵的 10%","各队第一次遭致命一击时留 1 兵，立即救回本队全部可救伤兵，原地再战"],
  plan:"把重兵压在最难守的一路，主力倒下时能靠自己的伤兵再顶一轮",counter:"盯住已经起死回生的队伍，集中打第二轮",
  groups:[["person-549","person-532","person-636"],["person-199"],[]]},
 bondEngineer:{
  name:'巧匠',group:'支援',actions:["全军对护盾的伤害 +25%","全军对护盾的伤害 +50%","全军各带一架自动连弩，每 3 回合独立射击 4 格内一敌，行军或近战时仍能发射，弩矢穿盾"],
  plan:"可以带六队近战推进，接敌前就有六架连弩开火",counter:"利用地形遮蔽，或用重兵替轻兵吸收弩矢",
  groups:[["person-642","person-509","person-290"],["person-166"],[]]},
 bondTiger:{
  name:'虎卫',group:'支援',actions:["全军受到的战法伤害 −6%","全军受到的战法伤害 −12%","入场兵力最多的一队替最少的一队分担一半直接伤害","兵力最多的一队替最少的两队各分担一半直接伤害","全军共用一面大盾，盾量等于兵力最多一队的入场兵力。盾在时全军免控，破盾后恢复两队分担"],
  plan:"给许褚重兵，盾量就跟着变厚。少兵主力可以分守两翼",counter:"用群攻快速耗尽共用盾，再压住代挡者",
  groups:[["person-243","person-457","person-122","person-77","jin","person-610","person-132","person-646","person-242","person-25","person-356","person-547","person-56","person-163","person-641","person-442","person-408","person-87","person-536","person-204","person-107","person-397","person-586","person-156","person-142","person-335","person-640","person-237","person-551","person-336","person-342"],["person-472","person-396"],["chu"]]},
 bondMirror:{
  name:'明镜',group:'支援',actions:["全军受控时间 −20%","全军受控时间 −40%","全军免疫敌方施加的控制和减益，原样反给施加者，整场有效"],
  plan:"主力可以直闯控制阵。敌人想晕我军前锋，自己先被晕住",counter:"换直接伤害和灼烧，避开反制",
  groups:[["person-419","person-292","person-610"],["person-299"],[]]},
 bondEscape:{
  name:'血路',group:'支援',actions:["全军撤离移速 +25%","全军撤离移速 +50%","撤离中的部队不受拦截，仍须走到出口","撤离时立即带走现役和伤兵。已有后备就从原地接防，无需再从后方赶路"],
  plan:"给少兵先锋设撤离线，让满兵主力直接在交锋处换上来",counter:"以爆发越过撤离线，或用范围战法压住换防点",
  groups:[["person-99","person-636","person-543","person-513","person-641","person-646","person-116","person-533","person-367","person-123","person-35","person-191","person-439","person-118","person-396","jin","person-556"],["person-652"],["person-337"]]},
 bondRider:{
  name:'骑将',group:'兵科',actions:["骑兵移速 +10%","骑兵移速 +20%","骑兵优先绕击后排","骑兵优先绕击后排，忽略普通拦截","保留绕后和免普通拦截。接敌时凿穿最多两排敌军，沿途出枪，直落敌后"],
  plan:"正面有空隙就绕，有人墙就凿穿。冲过前排后可以直接切入射手阵中",counter:"用枪兵强拦，或堵住敌后落点",
  groups:[["wen","person-663","person-416","person-338","person-559","person-518","person-513","person-184","person-180","yan","person-183","person-110","person-109","person-15","cao","person-396","person-390","person-371"],["dun","person-181","person-506","person-661","liao"],["person-516"]]},
 bondFleet:{
  name:'水将',group:'兵科',actions:["舰船普攻伤害 +10%","舰船普攻伤害 +20%","舰船普攻额外射击一队，副箭半威力","舰船普攻额外射击两队，副箭半威力","保留分射。航行中也能发动两舷齐射，同时射击射程内所有敌军"],
  plan:"把楼船开到多支敌舰之间，两舷同时开火",counter:"分散船队，在敌船射界外争水道",
  groups:[["person-164","person-220","person-395","person-652","person-470","person-295","person-268","person-355","person-167","person-601","person-578","person-176","person-547","person-366","person-33","person-38","person-99","person-376"],["person-662","person-117","person-246","person-119","person-603"],["person-243"]]},
 bondArcher:{
  name:'弓将',group:'兵科',actions:["弓弩普攻伤害 +10%","弓弩普攻伤害 +20%","弓弩优先点射射程内兵力最少的敌军","保留点射，弓弩普攻射程增加 1 格","保留点射和额外射程。未被贴身时，向射程内或友军正贴身接战的可见敌军中兵力最少者连射两箭。距离至少 4 格且无友军贴住目标接应时，每箭威力降至 55%"],
  plan:"派骑兵绕到敌军后排接敌，引导弓手越过前线点杀",counter:"用骑兵贴住射手，或控住深入后排的接应者",
  groups:[["person-343","person-332","person-163","person-604","person-670","person-348","person-360","person-268","person-46","person-559","person-395","person-601","person-578","person-502","person-596","person-55","person-598","person-176"],["yuanxia","person-376","person-424","person-126","person-155"],["person-186"]]},
 bondSpear:{
  name:'枪将',group:'兵科',actions:["枪兵受到的普攻伤害 −10%","枪兵受到的普攻伤害 −20%","枪兵第三级战法附加一次缴械","枪兵第二、第三级战法附加一次缴械","全部枪兵战法附加一次缴械。两格内有敌军时，枪阵自动齐刺。对被其他友军枪兵强拦的骑兵，齐刺威力提高 50%。三格内含自身有四队可行动且未脱离的友军枪兵时，本队造成的直接伤害 +50%，所受直接伤害 −20%，与掩护取强"],
  plan:"用四队枪兵守住三格间距，让侧枪拦骑，中枪齐刺",counter:"拉到两格外，用战法输出或用坚定抵御缴械",
  groups:[["person-122","person-457","person-27","person-294","person-470","person-125","person-108","person-117","person-435","person-441","person-436","person-190","person-482","person-366","jin","person-337","shao","person-170"],["person-137","person-247","person-99","person-433","person-70"],["person-396"]]},
 bondHalberd:{
  name:'戟将',group:'兵科',actions:["戟兵普攻伤害 +10%","戟兵普攻伤害 +20%","戟兵普攻同时扫两格，额外目标受半伤","戟兵普攻横扫正面三格，额外目标受半伤","普攻横扫身边六格，额外目标受半伤。挨近身攻击时反扫一圈。相邻戟兵均可行动且未脱离时，造成的直接伤害 +50%，所受直接伤害 −52%，与掩护取强"],
  plan:"两队戟兵并肩顶住围攻，再让侧翼切入",counter:"先控制一队或推开拆阵，再集火。持续伤害能穿过互保",
  groups:[["person-77","person-242","person-567","person-237","person-249","person-569","person-593","person-65","person-153","person-385","person-110","person-404","person-342","person-108","person-547","person-69","person-161","person-147"],["person-125","person-459","person-208","person-291","person-295"],["person-390"]]},
 bondSiege:{
  name:'攻坚',group:'兵科',actions:["携带兵器的部队攻门伤害 +15%","携带兵器的部队攻门伤害 +30%","兵器可按自身射程普攻城门。持有者领枪戟单独接战一队时，自身和 1 格内友军受到的普攻与战法直接伤害减 25%","兵器随普攻独立轰门并波及门旁敌军。持有者领枪戟单独接战一队时，自身和 2 格内友军受到的普攻与战法直接伤害减 50%，不叠加"],
  plan:"高顺领枪顶在前面，弓弩跟在两格内，贯甲时能互相掩护",counter:"让两队贴住同一名护卫，或让护卫眩晕、混乱、脱离接战，都能拆掉掩护。灼烧不受减伤影响",
  groups:[["person-642","person-509","person-304","person-411","person-428","person-264","person-596","person-567","person-655","person-211","person-662","person-9","person-456"],["person-70","person-38"],["person-170"]]},
 bondCharm:{
  name:'倾国',group:'谋略',actions:["敌军普攻伤害 −6%","敌军普攻伤害 −12%","敌军发起攻势时，策反兵力最多的两队 8 回合。上一轮结束后，保持满档施放军略可再策反新目标。跳过眩晕、混乱和本场已倒戈者"],
  plan:"等上一轮倒戈结束，用军略控制一翼，让貂蝉策反另一翼",counter:"分兵出击，先逼退貂蝉或协助她的同伴",
  groups:[["person-267","person-388","person-301"],["person-425"],[]]},
 bondStrategist:{
  name:'谋主',group:'谋略',actions:["全军谋略战法伤害 +8%","全军谋略战法伤害 +16%","截下敌军第一招对敌战法，我军不受其影响","夺取敌军前两招对敌战法，原招直接落在施法者及其所在敌阵，我军免受这两招"],
  plan:"看到对面带火计或震喝，敢把主力集中到狭路",counter:"用低代价战法先试，或改用普攻强攻",
  groups:[["person-61","person-558","yu","person-246","person-603","person-137"],["person-226","jia","cao"],["person-290"]]},
 bondScheme:{
  name:'奇策',group:'谋略',actions:["全军群体战法伤害 +8%","全军群体战法伤害 +16%","全军对敌战法的打击区域向外扩一圈，取消人数上限。单体招也能覆盖七格"],
  plan:"一发狙击打整团，突刺也能打穿密集前排",counter:"拉开队距，蓄势期间离开锁定区域",
  groups:[["person-557","jia","person-447"],["person-558"],[]]},
 bondPoison:{
  name:'毒士',group:'谋略',actions:["敌军获得的救治量 −20%","敌军获得的救治量 −40%","首次满档时，在场敌军各有 1/8 现役转为伤兵。已有可救伤兵的部队改为 1/4。均禁疗 8 回合"],
  plan:"开局先削敌军现役，或等敌方出现伤兵后再从后备补满",counter:"把主力放在第二批，待毒发后入场",
  groups:[["person-605","person-462","person-494"],["person-61"],[]]},
 bondDebate:{
  name:'论客',group:'谋略',actions:["敌军施放战法所需战意 +3","敌军施放战法所需战意 +6","每名持有者各能驳回一支敌军的首招，令该招落空、战意清零，返还施放次数"],
  plan:"用两位名士封住两队先手，选四位普通论客就能拦四队",counter:"用攒战意快的部队抢先出招，主力稍后进场",
  groups:[["person-123","person-3","person-367","person-307","person-114","person-152","person-265","person-421","person-454","person-493","person-531","person-619","person-475","person-305","person-259","person-191","person-144","person-456","person-450","person-51","person-60"],["person-487","person-283","person-668"],[]]},
 bondMight:{
  name:'猛将',group:'武技',actions:["持有者普攻伤害 +10%","持有者普攻伤害 +20%","武力最高的一队普攻连击，骑兵受枪兵强拦时失去连击","武力第一可连击、斩溃和反扫。第二须突进，或第一正贴住本次对手接战，或该对手有眩晕、混乱、破甲、封技或灼烧。本轮普攻或连击打掉主目标现役且连击后不足两成兵力时斩溃。近战第二击横扫邻敌，对主目标或来袭者威力 100%，其余 60%。自身突进或该敌有上述状态时为 150%。贴身受伤且身边至少有两支可攻击的敌军时，每回合可半威力反扫一次。扫击实伤的 25% 救治本队伤兵。缴械不能反扫，骑兵被枪兵强拦时三项都失效"],
  plan:"让武力第一的主力接敌，另一翼先破甲或封技，再让第二位猛将跟进",counter:"只派一队近身，其余在远处输出。用枪兵强拦骑将，或缴械打断反扫",
  groups:[["person-433","person-472","person-186","person-125"],["person-99"],["person-661"]]},
 bondDuel:{
  name:'斗将',group:'武技',actions:["持有者受到的近身伤害 −12%","持有者受到的近身伤害 −24%","每名持有者首次近身接敌时挑一队单挑 3 回合。若正突进或对手有眩晕、混乱、破甲、封技、灼烧之一，改为 6 回合。双方只能相互攻击"],
  plan:"让张飞顶着敌军火力，单挑守在最前面的强将",counter:"派耐打的轻兵先接战，让主力绕开",
  groups:[["person-147","person-536","person-550","person-573","person-528","person-132","person-560","person-562","person-41","person-400","person-109","person-101","person-204","person-339","wen","person-516","person-661","person-390","person-371","person-445"],["person-96","yan"],["person-433"]]},
 bondHeroine:{
  name:'巾帼',group:'武技',actions:["我方女将所率部队伤害 +10%","我方女将所率部队伤害 +20%","女将入场即满战意，所有已学普通战法整场按进阶形态施放"],
  plan:"让女将分领不同兵种，一入场就能用进阶突击、强控或救援",counter:"用顶得住先手的前排接战，等首轮强招过去",
  groups:[["person-376","person-506","person-555"],["person-663"],[]]},
 bondDefiant:{
  name:'死士',group:'武技',actions:["持有者受到的直接伤害 −8%","持有者受到的直接伤害 −16%","持有者首次濒死时留 1 兵，接下来 8 回合免死、免控，按入场兵力作战"],
  plan:"把重兵敢死队投入最危险的一翼，即使剩一兵也能全力作战",counter:"用机动部队拖过这 8 回合，转攻其他目标",
  groups:[["person-356","person-142","person-556","person-304","person-542","person-173","person-426","person-286","person-628","person-551","person-238","person-442"],["person-540","person-336"],[]]},
 bondWarlord:{
  name:'枭雄',group:'统御',actions:["我方军略蓄势速度 +10%","我方军略蓄势速度 +20%","军略蓄势能存两份，首次达到 4 点时补一份","可存两份，首次达到 4 点或以上时补一份。每份蓄势可连下两道军略，第二道可改招、改落点"],
  plan:"让曹操统军、刘备任军师。先在一翼立盾，第二道令可以留给另一翼",counter:"分散主力，避免两道军略同时决定胜负",
  groups:[["person-368","shao","person-494"],["person-636"],["cao"]]},
 bondMinister:{
  name:'王佐',group:'统御',actions:["我军溃败造成的战意损失 −25%","我军溃败造成的战意损失 −50%","本方一队溃败，其他友军不再损失战意","保留溃败免损。入场兵力最多的两队各在首次兵力减半时回满战意，恢复整套普通战法的次数和冷却"],
  plan:"把擅长多种战法的主力放在前排，半兵时能重打一轮",counter:"绕过重兵打侧翼，或集中火力击溃一队",
  groups:[["person-449","person-263","person-529","person-642","yu"],["person-420","person-290"],["person-255"]]},
 bondVanguard:{
  name:'先锋',group:'统御',actions:["我军入场后的前 8 回合移速 +10%","我军入场后的前 8 回合移速 +20%","首发最前一列的近战部队首次普攻击退目标一格","首发前两列各队首次近身普攻撞退正面扇形敌军两格。退路受阻则眩晕 3 回合"],
  plan:"把孙策对准密集前排，让前队在自己后排身上撞停",counter:"给前排留退路，或用方阵顶住冲击",
  groups:[["person-338","person-651","person-347","person-516","liao","person-119","dun"],["person-366","person-543"],["person-371"]]},
 bondRelief:{
  name:'神速',group:'统御',actions:["后备和援军入场战意 +5","后备和援军入场战意 +10","首支已到且可出场的后备立即额外上阵，带满战意。该队战意至少 80 时，普攻被另一友军近战牵制的目标，消耗 40 战意追加一次 200% 威力追击，与奇兵追射不叠加"],
  plan:"重兵放在后备队首，前排先贴住敌人，再让援军追击",counter:"打断前排牵制，或先削减援军战意",
  groups:[["person-427","person-341","person-382","person-410","person-33","person-205","person-293","person-544","person-93","person-525","person-655","person-134","person-254","person-210","person-49","person-228","person-289","person-609","person-137","person-226"],["person-478","he"],[]]},
 bondVeteran:{
  name:'宿将',group:'统御',actions:["全军受到的远程普攻伤害 −10%","全军受到的远程普攻伤害 −20%","每支弓弩队首次被贴住时，射击来敌后退到身后安全格","弓弩可边走边射。每次被贴身时立刻还击并退到安全格，不占正常普攻"],
  plan:"给射手身后留出退路，诱敌追着弓阵跑",counter:"从背后堵住退路，或用远程对射",
  groups:[["person-155","person-250","person-176","person-252","person-518","person-438","person-478","person-117","person-670","person-167","person-466","person-186","person-164"],["person-190"],["person-467"]]},
 bondTerrain:{
  name:'地利',group:'风水',actions:["林地、丘陵上的友军受伤 −10%","林地、丘陵上的友军受伤 −20%","林地、丘陵中的友军无法被 3 格外的敌军直接选中","我军在林地、丘陵中能隐蔽作战，出手不显形。每支敌军首次进这两种地形即中伏，混乱 4 回合"],
  plan:"把弓弩藏在林边持续射击，敌人进林就会中伏",counter:"绕开山林，或用范围战法覆盖林间道路",
  groups:[["person-264","person-598","person-408","person-439","person-512","person-572","person-564","person-95","person-1","person-497","person-149","person-393","person-187","person-253","person-424","person-569","person-249","person-495"],["person-46","person-399"],["person-482"]]},
 bondAmbush:{
  name:'奇兵',group:'风水',actions:["每队首次普攻伤害 +25%","每队首次普攻伤害 +50%。持有奇兵的弓弩队首次普攻打到敌方部队后获得 28 战意，疑兵除外。远程普攻已受封技、眩晕或混乱的敌军，若有另一友军近战牵制该目标，追加一箭，威力 150%","上下两翼的首发部队隐蔽接敌，破隐首击使命中者混乱 3 回合。保留奇兵弓弩首击加战意和追射"],
  plan:"伏兵放在两翼。弓弩跟在枪戟身后，借前排牵制和封技追射",counter:"留兵守侧翼，用范围攻击提前揭开伏兵",
  groups:[["yu","person-504","person-59","person-510","person-161","person-162","person-40","person-463","person-460","person-594","person-245","person-437","person-512","cao","person-226","person-662","person-61","person-153","person-621"],["person-280","person-416","liao","person-119"],[]]},
 bondWind:{
  name:'东风',group:'风水',actions:["全军造成的灼烧伤害 +25%","全军造成的灼烧伤害 +50%","各队首次普攻点燃主目标，持续 4 回合","各队每次普攻都能在主目标脚下和周围一圈铺下火场，持续 4 回合，只烧敌军。重叠时每格只取尚未熄灭的最强火势"],
  plan:"让部队分开进攻，几处战线同时起火，敌人很难原地固守",counter:"用骑兵穿过火区，或分散接战",
  groups:[["person-164","person-251","person-220","person-281","person-404","person-393","tian","person-290","jia","person-558","person-38"],["person-603"],["person-246"]]},
 bondFortress:{
  name:'铁壁',group:'风水',actions:["我方城门受到的伤害 −15%","我方城门受到的伤害 −30%","我方守军紧邻城门时，城门至少保留 1 点耐久","保留守军护门。城门首次将被击破时，内门立即落下，恢复完整耐久并把门旁敌军震退两格"],
  plan:"第一道门可以让给攻城器械，留预备队守第二道门",counter:"先清守军，拆掉内门前别提前消耗完攻门战法",
  groups:[["person-251","person-25","person-596","person-32","person-156","person-397","person-107","person-659","person-58","person-266","person-375","person-35","person-349","person-530","person-398","person-444"],["person-342","person-68","person-226"],["person-69"]]},
};

// A companion adds one team point only while the listed native holder is
// present. This never grants personal ownership, core status or AI weights.
export const FIELD_PARTNERS={
 // 吕布、张辽、高顺；貂蝉、吕布、陈宫
 bondMight:{'person-661':['liao','person-170'],'person-99':['person-636','person-433']},
 bondCharm:{'person-425':['person-661','person-447']},
 bondSiege:{'person-170':['liao','person-447']},
 // 张辽的两支旧部、司马懿的关中守军
 bondAmbush:{liao:['person-170','person-447','person-610','person-70'],'person-226':['person-77','person-482','person-228']},
 bondSpear:{'person-70':['liao','person-610']},
 // 曹魏宿卫、荀氏叔侄、蜀汉北伐军，刘备与关张
 bondTiger:{'person-472':['cao']},
 bondMinister:{'person-255':['yu'],'person-290':['person-137','person-125','person-46']},
 bondEscape:{'person-636':['person-99','person-433']},
 // 江东水军、夷陵诸将、黄巾三兄弟
 bondVanguard:{'person-371':['person-246','person-119']},
 bondWind:{'person-246':['person-467'],'person-603':['person-117','person-295'],'person-404':['person-436','person-441']},
 // 西凉马氏、河北诸将、南中诸部
 bondRider:{'person-516':['person-513']},
 bondRelief:{he:['yan','wen']},
 bondDuel:{yan:['shao']},
 bondTerrain:{'person-569':['person-249','person-208']},
};

// Only an upgraded move can use a full formation bonus. Multiple matching
// bonds unlock the same effect once. The battle guide uses this same table.
export const ARCHER_COVER={range:2,limit:2,fraction:.06};
const coverText='攻坚满档时，两格内每队可行动且未被缴械的弓弩还为施放者提供初始兵力 6% 的护盾，最多两队';
export const TACTIC_BONDS={
 breakout:{bonds:['bondMight'],effect:'有友军相邻或只打中一队，也能发挥 185% 威力'},
 pursuitCut:{bonds:['bondMight','bondRelief'],effect:'敌军没有负面状态也能发挥 275% 威力'},
 rush:{bonds:['bondAmbush','bondRider','bondVanguard'],effect:'命中后自身突进 3 回合'},
 spearThrust:{bonds:['bondSiege','bondSpear'],effect:'命中后为两格内兵力比例最低的两支友军各提供初始兵力 12% 的护盾',extra:{bondSiege:coverText}},
 wildfire:{bonds:['bondWind'],effect:'至少两队可见在场敌军正灼烧时才可用军略重整，音律只再奏首发',rallyOnly:true},
 silencePlan:{bonds:['bondAmbush','bondMinister'],effect:'命中时还会破甲 5 回合'},
 'person-425':{bonds:['bondCharm'],effect:'倒戈改为 8 回合。已有敌军倒戈时续至 8 回合，此时若另击中至少两队存活且未倒戈的敌军，各扣 18 战意'},
};
export const RALLY_TEXT='本人进阶战法用尽后，保持对应满档再施军略可恢复一次，冷却清除，战意补至门槛。每人每战限一次。';
export function tacticBondText(id){
 const rule=TACTIC_BONDS[id];
 return rule?[rule.bonds.map(k=>FIELD_BONDS[k].name).join('或')+'满档时，'+rule.effect,...Object.values(rule.extra||{}),RALLY_TEXT].join('。'):'';
}
for(const [id,{bonds,effect}] of Object.entries(TACTIC_BONDS)){
 for(const key of bonds){
  const {actions}=FIELD_BONDS[key];
  const move=PERSONAL_UPGRADES[id]||MOVES[id];
  const extra=TACTIC_BONDS[id].extra?.[key];
  actions[actions.length-1]+='。'+move.trait+'·'+move.advanced+'，'+effect+(extra?'。'+extra:'');
 }
}

// These eight bonds always require the original two-point officer for the last tier.
export const CORE_BOND_OFFICERS=Object.freeze({
 bondMusic:'蔡琰',bondMercy:'吴国太',bondEngineer:'黄月英',bondMirror:'辛宪英',
 bondCharm:'貂蝉',bondScheme:'庞统',bondPoison:'贾诩',bondHeroine:'吕玲绮',
});
const accessible=new Set(['bondTiger','bondEscape','bondStrategist','bondDebate','bondDuel','bondMinister','bondRelief','bondVeteran','bondAmbush']);
export const fieldBondGrade=id=>CORE_BOND_OFFICERS[id]?'S':accessible.has(id)?'B':'A';
export function fieldBondRank(id,points,hasCore){
 if(points<2)return 0;
 const limit=!hasCore&&CORE_BOND_OFFICERS[id]?3:FIELD_BONDS[id].actions.length+1;
 return Math.min(points,limit);
}
