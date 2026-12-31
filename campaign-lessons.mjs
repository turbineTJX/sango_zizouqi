import {hexDistance} from './hex-grid.mjs';

// Teaching order follows the decisions available to the player's starting army.
export const campaignLessons = [
  {id:'hefei', skill:'前后排布阵',
    deploy:'将乐进拖到李典旁边。张辽、乐进、李典同场可使“奇兵”达到满档。', fight:'部队自动接敌。选择武将头像可暂停战斗，查阅兵力。'},
  {id:'xiapi', skill:'首发与后备',
    deploy:'以貂蝉替换宋宪，与吕布、陈宫同场激活满档“倾国”。貂蝉率弓弩兵，可用“离间”发动“连环计”。', fight:'上一轮倒戈结束后再施放军略。倾国满档可策反新目标，“连环计”次数耗尽后可恢复一次。'},
  {id:'guandu', skill:'军略时机',
    deploy:'在军议中查看军团长和军师的军略。', fight:'军略条蓄满后可施放军略。'},
  {id:'chibi', skill:'水战与援军',
    deploy:'部署已抵达的水师。周瑜、黄盖、程普同场可使“东风”达到满档。', fight:'援军抵达后可在军议中调整后备顺序。'},
  {id:'yiling', skill:'范围战法',
    deploy:'将陆逊部署在前锋身后，与朱然、韩当、徐盛同场激活满档“东风”。', fight:'范围战法命中落点内的部队。'},
  {id:'wuzhang', skill:'两军轮换',
    deploy:'诸葛亮、姜维、魏延、王平同场可使“王佐”达到满档。后备优先补充前锋。', fight:'后援抵达时可调整补位顺序。'}
];

export const campaignLesson=id=>campaignLessons.find(lesson=>lesson.id===id);
export function lessonInstruction(lesson,battle){
  if(!lesson)return '';
  if(battle.reinforcementCouncil)return '援军已到，可在军议中调整后备顺序。';
  if(battle.deploymentLocked)return lesson.fight;
  if(lesson.id==='xiapi'){
    const starters=new Set(battle.sides[0].units.filter(u=>u.status==='active').map(u=>u.id));
    if(starters.has('person-425')){
      if(!starters.has('person-661')||!starters.has('person-447'))return '将吕布、陈宫和貂蝉编入首发，激活满档“倾国”。';
      if(!starters.has('liao')||!starters.has('person-170'))return '“倾国”已达满档。增派张辽、高顺，可使猛将、攻坚和奇兵同时达到满档。';
      return '四项羁绊均已满档。双骑沿上、下两翼外侧两行突袭，高顺率枪戟兵护阵。';
    }
  }
  if(lesson.id==='hefei'){
    const active=battle.sides[0].units.filter(u=>u.status==='active');
    const guard=active.find(u=>u.id==='person-70'),archer=active.find(u=>u.id==='person-610');
    if(!guard||!archer)return '将乐进和李典调入首发。';
    if(hexDistance(guard,archer)===1)return '乐进和李典已相邻。';
  }
  return lesson.deploy;
}
export function nextCampaignLesson(id){
  const index=campaignLessons.findIndex(lesson=>lesson.id===id);
  return index<0?undefined:campaignLessons[index+1];
}
const completionKey=id=>'sango-campaign-lesson-won-v1-'+id;
export function completedLessons(storage){
  try{return campaignLessons.filter(lesson=>storage?.getItem(completionKey(lesson.id))==='1').map(lesson=>lesson.id);}
  catch{return [];}
}
export function rememberLessonVictory(storage,id,report){
  if(campaignLesson(id)&&report?.winner===0){
    try{storage?.setItem(completionKey(id),'1');}catch{}
  }
}
