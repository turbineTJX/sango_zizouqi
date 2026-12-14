// Stable keys are saved in custom character records. Retain old keys when adding templates.
// Ranges: leadership, force, intellect, politics, charm. Aptitudes: spear, halberd, cavalry, archer.
const role=(name,type,ranges,grades,bond,trait,stories)=>({
 name,type,ranges,grades,bonds:{[bond]:2},traits:[trait],stories
});
export const RANDOM_OFFICER_TEMPLATES={
 guard:role('枪阵守将','spear',[[68,82],[60,77],[45,67],[33,58],[42,68]],[2,1,0,1],'bondAntiHorse','wallInspection',[
  '曾随郡兵戍守要道，善于约束部曲，遇到急报也能稳住阵脚。','由县中巡卒起家，熟悉沿途关津，常领乡勇轮番守城。']),
 shield:role('戟卫校尉','halberd',[[64,78],[67,83],[36,60],[27,50],[45,67]],[1,2,1,0],'bondEscort','defenseDrill',[
  '起初在郡府宿卫，因护送百姓撤离有功，受命操练新兵。','久在营中当值，关照年少的同袍，临阵时总愿意留在最后。']),
 rider:role('轻骑先锋','cavalry',[[58,76],[70,85],[41,64],[23,45],[39,62]],[1,0,2,1],'bondSwift','patrolReadiness',[
  '少时随商旅远行，熟知道路水草，后来入军担任前哨。','出身牧户，长于骑术，曾在大雾中将失散的同袍带回营地。']),
 archer:role('弓队军侯','archer',[[59,76],[64,81],[51,73],[30,52],[38,65]],[1,0,1,2],'bondVolley','defenseDrill',[
  '早年在山中巡猎，眼力出众，入军后负责教习射术。','曾随郡兵驻扎河岸，善于观察远处的动静，报信鲜有差错。']),
 captain:role('募兵都尉','halberd',[[71,84],[53,72],[52,71],[51,70],[63,78]],[1,2,1,0],'bondMuster','recruitFill',[
  '奉郡府之命招集乡勇，重视兵籍与抚恤，将士愿意随行。','曾收拢流散的部众，按乡里重编队伍，军中很快恢复秩序。']),
 adviser:role('随军参谋','archer',[[50,69],[25,48],[72,86],[53,73],[49,71]],[0,1,0,2],'bondScholar','steadyResearch',[
  '曾在郡中整理舆图与往来文书，后随军参议进退，善从细节发现疑点。','从师研习经史，擅长比对各路军报，常为主将查补疏漏。']),
 granary:role('军需主簿','spear',[[53,70],[34,55],[60,76],[65,81],[45,67]],[1,0,0,1],'bondSteady','storageRescue',[
  '熟悉转运与仓储，曾重查沿路粮簿，补回多处漏记的物资。','在军中经管粮秣多年，分拨时亲自核对账册，极少耽误军期。']),
 farmer:role('屯田吏','halberd',[[41,63],[35,57],[54,73],[71,85],[51,74]],[0,1,0,0],'bondSteady','farmYield',[
  '出身农家，熟悉土宜与节令，曾组织乡民疏渠垦荒，安置流户。','任田官属吏时按地势分配耕地，替缺少耕牛的人家安排互助。']),
 trader:role('市曹掾','archer',[[30,52],[25,48],[59,77],[69,84],[57,78]],[0,0,0,1],'bondSong','marketYield',[
  '家中世代经商，对市价变化极为敏锐，入府后经管市集事务。','早年在渡口清点货物，善与外地商贾交涉，常为乡人调解争端。']),
 maker:role('营造工官','halberd',[[43,62],[40,61],[70,85],[59,76],[31,59]],[0,1,0,1],'bondSiegebreak','craftsmanResearch',[
  '从工坊学徒做起，善于调配人力与木料，常与匠人一道推敲图样。','曾参与修复水闸与桥梁，习惯把各项工序的成败记入册中。']),
 doctor:role('随军医者','archer',[[35,55],[21,44],[68,83],[58,77],[61,81]],[0,0,0,1],'bondEscort','acuteHealing',[
  '早年跟随乡医四处行诊，遇到流民总愿伸手相助，后来随军照看伤员。','曾在军营协助安置伤病将士，做事有条理，深受士卒信赖。']),
 envoy:role('招贤从事','spear',[[37,58],[28,50],[60,78],[60,77],[73,86]],[1,0,0,1],'bondMuster','talentHire',[
  '好与各地士人交游，曾访得隐居乡间的贤才，向郡府举荐。','常往来于郡县之间，善听人言，屡次劝说避乱士人重返故里。'])
};

// FaceConfig's public generic ranges. Never store an asset URL in a character.
export const GENERIC_FACE_RANGES=[{first:2000,count:100},{first:2100,count:74}];
export const RANDOM_NAMES={
 surnames:[...'张李王陈赵孙周吴朱徐刘郑郭何曹杨韩马胡高吕陆许潘袁杜蒋夏柳方严丁孟邓田冯卫冉秦苏沈唐邹薛卢姚顾萧石韦任乔梁贺魏程董宋谢范彭罗梅侯陶甘崔蔡鲁阮齐孔邵傅段尹骆','公孙','诸葛','夏侯','司马','太史'],
 common:[...'安宁远清平明昭和容信瑾景瑜允灵宜乐嘉晖文知云承光砚怀言舒南秋微真桐洵洽'],
 given:[[...'骏恭达岳昌彪钧朗弘宏毅铮威朔渊肃元简谦靖衡尚恪志兴策宣睿昂嵩谨峻济朴延'],[...'兰英姝婉莹芷蕙瑶芳莲敏娴华玥芙仪素贞慧璇秀嫣婵妍婧绮妤萱琳玉绫珊乔璧琬蓉']],
 courtesy:[...'子仲伯季元士文德景彦公孟敬玄正']
};
