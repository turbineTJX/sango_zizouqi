// 首仕志向按各期开局分别编列。用人物编号区分同名者，不按籍贯、驻地或当前城主猜测。
// 同一列也用于核对在职与预定人事，但不会为已入仕者改主。年代口径见 docs/历史人才归属.md。
const openings=['coalition-190','warlords-194','guandu-200','red-cliffs-208','hanzhong-219'];
const cao='cao',yuan='yuan',bei='force-2',biao='force-7',teng='force-4',zhang='liuzhang';
const wei=[cao,cao,cao,cao,cao],shu=[bei,bei,bei,bei,bei];
const wu=['force-3','sunce','sunce','sunquan','sunquan'];
const yi=['force-5',zhang,zhang,zhang,bei];
const groups=[
 // 魏书。兼列沿用曹氏势力的魏末人物。姜维取天水初仕，234 年起的剧本另列在蜀。
 [wei,['dun','yuanxia','chu','yu','jia',255,291,342,462,472,551]], // 荀彧、徐晃、曹仁、程昱、典韦、庞会
 [['force-6','lijue',cao,cao,cao],[277]], // 钟繇随汉廷，后为曹操守关中
 [[null,bei,cao,cao,cao],[449]], // 陈群
 [[null,cao,cao,cao,cao],['jin']], // 190 年鲍信无独立势力
 [wei,[127,568,609,638,642,649,195,501,405,448,296,269,69,49,58,52]], // 戏志才、毛玠、李通、刘馥、刘晔、梁习、国渊、杜畿、张既、陈矫、徐邈、蒋济、郝昭、王凌、贾逵、温恢
 [wei,[226,228,229,264,482,137,102,289,83,90,543,578,37]], // 司马氏、钟会、邓艾、姜维、毌丘俭、诸葛诞、夏侯玄、贾充、文鸯、羊祜、王肃
 [[null,null,null,cao,cao],[51,60]], // 王朗、华歆
 [[yuan,yuan,yuan,cao,cao],[159,215]], // 牵招、崔琰
 [[yuan,'zhangyang',cao,cao,cao],[493]], // 董昭
 [[yuan,yuan,cao,cao,cao],[254]], // 朱灵
 [['force-15',yuan,yuan,cao,cao],['he']], // 张郃
 [['force-15',yuan,yuan,null,null],['ju']], // 沮授
 [[yuan,yuan,yuan,null,null],['yan','wen','gao']],
 [['force-15',yuan,yuan,null,null],['tian']],
 [['force-6','force-11',cao,cao,cao],['liao']],
 [['force-6','lijue',cao,cao,cao],[61]], // 贾诩
 [[teng,teng,teng,teng,cao],[559]], // 庞德
 [[teng,teng,teng,teng,bei],[516,513]], // 马超、马岱
 [[biao,biao,biao,biao,cao],[547,34,111]], // 文聘、王粲、韩嵩
 [[null,null,null,biao,null],[631]], // 刘琮，长坂开局已随荆州降曹
 [[biao,biao,biao,biao,bei],[186,524,604,279]], // 黄忠、潘濬、李严、向朗
 // 蜀书。官渡刘备仍在徐州，赵云另从常山在野起步。
 [shu,[99,433,290,558,520,263,480,529,457,653,646,515]],
 [['force-12','force-12',bei,bei,bei],[396]], // 赵云
 [[bei,bei,bei,bei,cao],[294]], // 徐庶
 [wei,[46]], // 汉中决战前，王平仍随魏军
 [yi,[557,167,163,481,598,307,213]], // 法正、黄权、吴懿、董和、李恢、秦宓、吴兰
 [[null,null,null,null,bei],[144,634,576,439]], // 许靖、刘巴、杨仪、张翼
 [['force-3','force-23','sunce','sunquan','sunquan'],[93,489]], // 贺齐、董袭先在会稽，后从孙策
 // 吴书。194 年以孙策部为独立可选势力，和袁术保留交情。
 [wu,[420,411,212,565,158,247,659,459,525,470,514,602,326,595]], // 张昭、张纮、顾雍、步骘、严畯、朱桓、吕岱、陈武、潘璋、丁奉、吴马忠、陆绩、全琮、骆统
 [wu,[603,601,652,281,283]], // 陆逊、陆抗、凌统、诸葛恪、诸葛瑾
 [wu,[246,243,662,668,660,268]], // 周瑜、周泰、吕蒙、鲁肃、吕范、蒋钦
 [[null,null,biao,'sunquan','sunquan'],[119]], // 甘宁
];
const service=Object.fromEntries(openings.map((key,index)=>{
 const roster={};
 for(const [forces,ids] of groups)for(const value of ids){
  const id=typeof value==='number'?'person-'+value:value;
  if(Object.hasOwn(roster,id))throw Error('历史人物重复配置 '+id);
  roster[id]=forces[index];
 }
 return [key,Object.freeze(roster)];
}));

// Share a period's list only where the same households are present. Changes of
// service below apply to this opening, never to a character already in play.
function period(key,base,successors,exceptions){
 const roster={};
 for(const [person,f] of Object.entries(service[base]||{}))roster[person]=successors[f]??f;
 for(const [force,ids] of exceptions)for(const id of ids)roster[typeof id==='number'?'person-'+id:id]=force;
 service[key]=Object.freeze(roster);
}
period('yellow-184',null,{},[
 ['force-30',['cao','dun','yuanxia','he','ju','tian',92,190,250,670,494,661,636,99,433,366,191,277,17,'shao',121,181,447,472]],
 ['force-29',[404,436,441,510,437,59,640,140,101,399]]
]);
period('wan-197','guandu-200',{},[[bei,[449]],['force-11',['liao']],['force-26',[61]]]);
period('liucheng-207','red-cliffs-208',{},[]);
// 刘表去世后，徐庶随曹军，黄忠、潘濬在长沙，李严入蜀，向朗随刘备。
period('changban-208','red-cliffs-208',{[biao]:cao},[[cao,[294]],['force-32',[186,524]],[zhang,[604]],[bei,[279]]]);
period('tong-211','hanzhong-219',{},[
 ['machao',[559,516,513]],[zhang,[604,480,557,167,163,481,598,307,213,144,634]]
]);
period('jing-215','hanzhong-219',{},[['force-10',[559]]]);
period('yiling-222','hanzhong-219',{cao:'caopi'},[['sunquan',[524]],[bei,[46]]]);
period('nanzhong-225','yiling-222',{[bei]:'liushan'},[['caopi',[167]],['force-27',[569,249,187,253]]]);
period('qishan-228','nanzhong-225',{caopi:'caorui','force-27':'liushan'},[]);
period('wuzhang-234','qishan-228',{},[['liushan',[137]]]);
period('gaoping-249','wuzhang-234',{caorui:'caofang'},[]);
period('jiange-263','gaoping-249',{caofang:'caohuan',sunquan:'sunxiu'},[]);
export const HISTORICAL_SERVICE=Object.freeze(service);

// Former ruler -> displaced officer -> possible patron. These are IDs of
// people, never the faction slots or holdings of a subsequent scenario.
export const REFUGE_PATRONS=Object.freeze({
 'person-121':Object.freeze({he:'shao',ju:'shao',tian:'shao'}), // 韩馥旧部
 'person-494':Object.freeze({liao:'person-661'}), // 董卓旧部
 'person-661':Object.freeze({liao:'cao'}), // 吕布旧部
 'person-181':Object.freeze({'person-396':'person-636'}), // 赵云
 shao:Object.freeze({he:'cao',gao:'cao'}) // 张郃、高览
});

// 黄巾开局的诸侯还在汉军中。借用讨董人事的主家指向，实际匹配的是
// 本局起兵的君主本人，不使用另一个剧本的势力编号、疆域或在职名单。
const patrons={
 cao:['cao',348,329,350,330],yuan:['shao',21,14,18],
 'force-2':[636,630],'force-3':[366,371,368,363],'force-4':[518,516],
 'force-5':[615,625],'force-6':[494],'force-7':[637],'force-9':[17],
 'force-12':[181,636],'force-15':[121,'shao']
};
const personId=n=>typeof n==='number'?'person-'+n:n;
const applicants={...service['coalition-190']};
for(const [f,ids] of [
 [cao,[70,87,329,330,332,337,338,339,340,341,346,348,350,447,610]], // 曹氏、夏侯氏、乐进、陈宫、李典
 [yuan,[14,18,21,72,146,165,256,553]], // 袁绍诸子及河北部属
 ['force-9',[11,20,67,98,139,460,573,594]], // 袁术部属
 [bei,[108,109,122,367,435,534,630,641]], // 关张子弟、孙乾、糜芳、刘氏
 ['force-3',[363,364,368,371,376,381,383,386]], // 孙氏
 ['force-5',[424]],['force-6',[280]] // 张任、徐荣
])for(const id of ids)applicants[personId(id)]=f;
export const HAN_FIRST_PATRONS=Object.freeze(Object.fromEntries(
 Object.entries(applicants).filter(([,f])=>f).map(([id,f])=>
  [id,Object.freeze(patrons[f].map(personId).filter(lord=>lord!==id))])
));
