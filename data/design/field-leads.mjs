// Two shared opportunities. No progression, random rolls or selection by stats.
// In SP11 an unverified replacement in the same slot must not inherit a lead.
export const LEAD_RULES=Object.freeze({first:3,interval:15,limit:2});
export const LEAD_TYPES={
 charge:{range:3,limit:3,intent:32,description:'本人和附近骑兵战意 +32，普攻冷却归零'},
 volley:{range:3,limit:3,intent:28,description:'本人和附近弓弩、舰船战意 +28，普攻冷却归零'},
 drum:{range:3,limit:4,intent:30,description:'为战意最低的友军各补 30 战意'},
 rally:{range:3,limit:3,intent:25,bonus:25,threshold:.6,shield:.12,steps:8,description:'为兵力比例最低的友军补 25 战意，兵力不高于六成时再补 25 并加 12% 护盾 8 回合'},
 guard:{range:2,limit:3,shield:.2,steps:8,description:'为受控或兵力比例最低的友军解除眩晕、混乱，并加 20% 护盾 8 回合'},
 rescue:{range:4,limit:3,heal:.18,description:'优先救治伤兵最多的友军，每队最多救回初始兵力的 18%，并扑灭其身上火势'},
 breach:{enemy:true,range:2,limit:3,steps:7,strip:.2,description:'优先破除厚盾，削去最多相当于初始兵力 20% 的护盾，并破甲 7 回合'},
 disrupt:{enemy:true,range:5,limit:2,steps:2,description:'优先打断蓄势中的敌军，眩晕 2 回合。受坚定或免控保护的目标除外'},
 fire:{enemy:true,range:5,limit:3,steps:5,burn:.015,description:'优先点燃兵多的敌军，每回合基础火势为其初始兵力的 1.5%，持续 5 回合，可叠至三层'},
 drain:{enemy:true,range:5,limit:2,intent:35,description:'优先削减战意最高的敌军，每队至多 35 点，夺得的战意转给本人'}
};

// Stable catalog ids for the original officers. SP11 counterparts use these
// same orders. Other historical officers match a verified slot and name.
export const LEAD_OFFICERS={
 charge:[
  ['428高长恭','邙山突阵',{limit:2,intent:44,description:'本人和最近一支骑兵战意 +44，普攻就绪'}],['639狄青','夜越昆仑'],['553李存勖','三垂冈奇袭'],['628杨业','雁门出击'],
  ['liao','威震逍遥津'],['person-516','西凉铁骑'],['person-371','小霸王'],['person-482','阴平奇行'],
  ['663杨再兴','小商桥突围',{limit:1,range:0,intent:48,shield:.12,steps:5,description:'独骑抢攻，自己战意 +48，普攻就绪，加 12% 护盾 5 回合'}],['164霍去病','封狼居胥',{limit:4,range:4,solo:true,shield:.1,steps:6,description:'本人和附近骑兵战意 +32，普攻就绪。相邻格没有友军的队伍另获 10% 护盾 6 回合'}],['130英布','九江骁骑'],['492苏定方','百骑踏雪'],
  ['560李存孝','飞虎破阵',{range:2,limit:2,intent:45,description:'本人和最近一支骑兵战意 +45，普攻就绪'}],['147灌婴','追击残军'],['31赵雍','胡服骑射'],['270慕容垂','燕骑突进']
 ],
 volley:[
  ['he','巧变穿阵'],['692郑成功','水师齐射',{range:4,limit:4}],
  ['person-186','定军神射'],['yuanxia','千里奔袭'],['person-390','弦无虚发'],['person-376','弓腰姬'],
  ['170李广','飞将射虎',{limit:2,range:2,intent:42,description:'本人和最近一支弓弩或舰船战意 +42，普攻就绪'}],['92养由基','百步穿杨'],['491薛仁贵','三箭定天山'],['248朱棣','燕山劲弩'],
  ['40李牧','雁门伏射',{limit:4,range:4}],['656吴玠','叠阵迭射'],['24鲁班','机弩齐发']
 ],
 drum:[
  ['531王守仁','平乱定军',{range:5,limit:2,intent:50,description:'远援战意最低的两队，战意各 +50'}],
  ['cao','短歌壮志'],['shao','四世三公'],['person-368','江东同心'],['person-216','胡笳振军'],
  ['475李世民','秦王破阵'],['365朱元璋','洪武振军'],['73嬴政','六合一统'],['481刘秀','昆阳鼓进'],
  ['119乐毅','五国合纵'],['485李靖','奇正相生'],['476李隆基','击鼓催军'],['1管夷吾','九合诸侯'],
  ['121苏代','合纵'],['131彭越','游军策应'],['635刘邦','大风起']
 ],
 rally:[
  ['526张巡','睢阳死守'],['662于谦','京师保卫',{range:4,limit:4}],
  ['person-396','长坂救主'],['person-433','当阳断后'],['dun','独目奋战'],['person-190','平乱奋兵'],
  ['132韩信','背水一战',{range:4,limit:4,intent:20,bonus:40,threshold:.7,shield:.16,description:'优先接应弱队，战意 +20。兵力不高于七成时再加 40，获 16% 护盾 8 回合'}],['162卫青','龙城奋击'],['50吴起','与士同苦'],['146樊哙','先登入阵'],
  ['82章邯','骊山奋起'],['505秦良玉','白杆援阵'],['507李光弼','河阳坚守'],['417高敖曹','陷阵奋击']
 ],
 guard:[
  ['681戚继光','鸳鸯阵',{range:1,limit:5,shield:.16,description:'本人和相邻友军优先解控，加 16% 护盾 8 回合'}],['671孟珙','经营荆襄'],
  ['person-472','宛城死守'],['chu','虎痴护主'],['person-170','陷阵营'],['person-69','陈仓固守'],
  ['653岳飞','撼山难',{limit:4}],['487秦琼','门神护阵'],['488尉迟恭','夺槊护主',{range:1,shield:.3,limit:2,description:'守护近邻，解除眩晕、混乱，加 30% 护盾 8 回合'}],['36廉颇','坚壁御敌'],
  ['77蒙恬','长城铁壁',{range:3,limit:4,shield:.15,description:'分兵护住四队，解除眩晕、混乱，加 15% 护盾 8 回合'}],['72王翦','坚营待战',{limit:2,steps:10,shield:.28,description:'集中保护两队，解除眩晕、混乱，加 28% 护盾 10 回合'}],['151周亚夫','细柳营'],['20墨翟','墨守'],
  ['658刘錡','顺昌守御',{shield:.12,intent:16,description:'受控或兵少的友军解控，战意 +16，加 12% 护盾 8 回合'}],['173赵充国','屯田持重']
 ],
 rescue:[
  ['106范蠡','休养生息',{limit:2,heal:.24,description:'集中救治伤兵最多的两队，每队最多救回初始兵力的 24%，并扑火'}],
  ['person-636','携民渡江'],['person-255','王佐匡扶'],['person-668','济军'],
  ['306王猛','安军定众'],['506郭子仪','中兴援军'],['480房玄龄','房谋定军'],['143萧何','转漕济师'],
  ['17孔丘','仁者爱人'],['116谢安','镇定三军'],['484魏徵','直谏救急']
 ],
 breach:[
  ['258冉闵','双刃突围',{range:1,limit:2,strip:.3,description:'猛攻相邻两队，削盾至多 30% 初始兵力，并破甲 7 回合'}],['349萧摩诃','单骑夺阵'],['person-119','百骑劫营'],
  ['person-661','辕门陷阵'],['person-99','威震华夏'],['person-291','长驱直入'],['person-366','江东猛虎'],
  ['660项籍','破釜沉舟',{gainPerHit:16,description:'削盾至多 20% 初始兵力，破甲 7 回合。每击中一队，项籍战意 +16'}],['71白起','长平围歼',{range:3,limit:4,strip:.12,encircle:18,description:'削盾至多 12% 初始兵力，破甲 7 回合。敌军若紧邻我方两队显形部队，再降 18 战意'}],['79王贲','引水破梁'],['659岳云','双锤破垒'],
  ['114伍员','破楚入郢'],['486李绩','破阵摧坚'],['35赵奢','狭路勇胜']
 ],
 disrupt:[
  ['518李愬','雪夜入蔡'],['person-662','白衣渡江',{range:4,limit:3,steps:1,description:'抢断至多三队蓄势，眩晕 1 回合。受坚定或免控保护的目标除外'}],
  ['person-290','空城疑兵'],['person-137','连营设伏'],['person-558','连环锁阵'],['person-425','美人计'],
  ['12孙膑','马陵设伏'],['113孙武','兵贵诡道'],['289张良','运筹帷幄',{range:6,limit:1,steps:4,description:'优先打断一支蓄势敌军，眩晕 4 回合。受坚定或免控保护的目标除外'}],['163刘基','料敌先机'],
  ['120苏秦','六国制衡'],['137陈平','反间奇谋'],['513李泌','奇谋定乱']
 ],
 fire:[
  ['655韩世忠','黄天荡阻击',{limit:2,steps:7,description:'集中点燃两队，每回合基础火势为其初始兵力的 1.5%，持续 7 回合，可叠至三层'}],
  ['person-246','火烧赤壁'],['person-603','火烧连营'],['person-164','苦肉纵火'],
  ['11田单','火牛破阵'],['191岑彭','顺江纵火',{range:6,limit:4,burn:.012,description:'优先点燃兵多的敌军，每回合基础火势为初始兵力的 1.2%，持续 5 回合，可叠至三层'}],['494刘仁轨','白江之火'],['215朱文正','洪都拒敌']
 ],
 drain:[
  ['266姚广孝','帷幄奇谋'],['84司马错','迂回取蜀',{range:4,limit:3,intent:24,description:'夺取敌军战意，每队至多 24 点，转给自己'}],
  ['person-226','鹰视狼顾'],['person-61','离间诸军'],['jia','十胜十败',{range:6,limit:3,intent:22,description:'削减敌军各至多 22 点战意，转给自己'}],['yu','十二奇策'],
  ['160吕雉','临朝称制',{limit:1,intent:65,description:'夺取战意最高一队至多 65 点战意，转给自己'}],['129范增','鸿门设局'],['133萧绰','澶渊施压'],['70范雎','远交近攻']
 ]
};
