// 首仕志向按五个起局分别编列。用人物编号区分同名者，不按籍贯、驻地或当前城主猜测。
// 同一列也用于核对在职与预定人事，但不会为已入仕者改主。年代口径见 docs/历史人才归属.md。
const openings=['coalition-190','warlords-194','guandu-200','red-cliffs-208','hanzhong-219'];
const cao='cao',yuan='yuan',bei='force-2',biao='force-7',teng='force-4',zhang='liuzhang';
const wei=[cao,cao,cao,cao,cao],shu=[bei,bei,null,bei,bei];
const wu=['force-3',null,'sunce','sunquan','sunquan'];
const yi=['force-5',zhang,null,zhang,bei];
const groups=[
 // 魏书。兼列沿用曹氏势力的魏末人物。姜维取天水初仕，后续投蜀留给局势。
 [wei,['dun','yuanxia','chu','yu','jia',255,277,291,342,449,462,472]], // 荀彧、钟繇、徐晃、曹仁、陈群、程昱、典韦
 [[null,cao,cao,cao,cao],['jin']], // 190 年鲍信无独立势力
 [wei,[127,568,609,638,642,649,195,501,405,448,296,269,69,49,58,52]], // 戏志才、毛玠、李通、刘馥、刘晔、梁习、国渊、杜畿、张既、陈矫、徐邈、蒋济、郝昭、王凌、贾逵、温恢
 [wei,[226,228,229,264,482,137,102,289,83,90,543,578,37]], // 司马氏、钟会、邓艾、姜维、毌丘俭、诸葛诞、夏侯玄、贾充、文鸯、羊祜、王肃
 [[null,null,null,cao,cao],[51,60]], // 王朗、华歆
 [[yuan,yuan,yuan,cao,cao],[159,215]], // 牵招、崔琰
 [[yuan,yuan,cao,cao,cao],[493,254]], // 董昭、朱灵
 [['force-15',yuan,yuan,cao,cao],['he']], // 张郃
 [['force-15',yuan,yuan,null,null],['ju']], // 沮授
 [[yuan,yuan,yuan,null,null],['yan','wen','tian','gao']],
 [['force-6','force-11',cao,cao,cao],['liao']],
 [['force-6','lijue',cao,cao,cao],[61]], // 贾诩
 [[teng,teng,null,teng,cao],[559]], // 庞德
 [[teng,teng,null,teng,bei],[516,513]], // 马超、马岱
 [[biao,biao,biao,biao,cao],[547,34,111]], // 文聘、王粲、韩嵩
 [[biao,biao,biao,biao,bei],[186,524,604,279]], // 黄忠、潘濬、李严、向朗
 // 蜀书。官渡四方版没有刘备，益州与荆州也不互相替代。
 [shu,[99,433,396,290,558,520,263,480,529,457,653,646,515]], // 关张赵、诸葛亮、庞统、马良、蒋琬、董允、费祎、陈到、廖立、廖化、蜀马忠
 [[bei,bei,null,bei,cao],[294]], // 徐庶
 [yi,[557,167,163,481,598,307,213]], // 法正、黄权、吴懿、董和、李恢、秦宓、吴兰
 [[null,null,null,null,bei],[144,634,576,439]], // 许靖、刘巴、杨仪、张翼
 // 吴书。194 年孙氏未独立，袁术部下与后来才到江东者分开。
 [wu,[420,411,212,565,93,158,247,659,489,459,525,470,514,602,326,595]], // 张昭、张纮、顾雍、步骘、贺齐、严畯、朱桓、吕岱、董袭、陈武、潘璋、丁奉、吴马忠、陆绩、全琮、骆统
 [wu,[603,601,652,281,283]], // 陆逊、陆抗、凌统、诸葛恪、诸葛瑾
 [['force-3','force-9','sunce','sunquan','sunquan'],[246,243,662,668,660]], // 周瑜、周泰、吕蒙、鲁肃、吕范
];
export const HISTORICAL_SERVICE=Object.freeze(Object.fromEntries(openings.map((key,index)=>{
 const roster={};
 for(const [forces,ids] of groups)for(const value of ids){
  const id=typeof value==='number'?'person-'+value:value;
  if(Object.hasOwn(roster,id))throw Error('历史人物重复配置 '+id);
  roster[id]=forces[index];
 }
 return [key,Object.freeze(roster)];
})));
