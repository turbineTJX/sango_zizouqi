import {hexDistance} from './hex-grid.mjs';

// Teaching order follows the decisions available to the player's starting army.
export const campaignLessons = [
  {id:'hefei', skill:'前后排布阵',
    deploy:'张辽、乐进、李典同场可凑满奇兵。把乐进拖到李典旁边。', fight:'部队会自动交战。点武将头像可暂停查看兵力。'},
  {id:'xiapi', skill:'首发与后备',
    deploy:'用貂蝉换下宋宪，保留吕布、陈宫凑满倾国。让她领弓弩，用离间发动连环计。', fight:'上一轮倒戈结束后再施放军略。倾国满档可策反新目标，已用尽的连环计还能恢复一次。'},
  {id:'guandu', skill:'军略时机',
    deploy:'在军议中查看军团长和军师的军略。', fight:'军略条蓄满后可施放军略。'},
  {id:'chibi', skill:'水战与援军',
    deploy:'让周瑜、黄盖、程普同场凑满东风，部署已到水师。', fight:'援军抵达后可在军议中调整后备顺序。'},
  {id:'yiling', skill:'范围战法',
    deploy:'陆逊放在前排身后，搭配朱然、韩当、徐盛凑满东风。', fight:'范围战法命中落点内的部队。'},
  {id:'wuzhang', skill:'两军轮换',
    deploy:'诸葛亮、姜维、魏延、王平同场可凑满王佐。再安排前排替补。', fight:'后援抵达时可调整补位顺序。'}
];

export const campaignLesson=id=>campaignLessons.find(lesson=>lesson.id===id);
export function lessonInstruction(lesson,battle){
  if(!lesson)return '';
  if(battle.reinforcementCouncil)return '援军已到，可在军议中调整后备顺序。';
  if(battle.deploymentLocked)return lesson.fight;
  if(lesson.id==='xiapi'){
    const starters=new Set(battle.sides[0].units.filter(u=>u.status==='active').map(u=>u.id));
    if(starters.has('person-425')){
      if(!starters.has('person-661')||!starters.has('person-447'))return '让吕布、陈宫和貂蝉一起首发，凑满倾国。';
      if(!starters.has('liao')||!starters.has('person-170'))return '倾国已满。张辽和高顺也上场，还能凑满猛将、攻坚和奇兵。';
      return '四项羁绊已满。双骑从最上或最下两行突袭，高顺带枪戟贴敌护阵。';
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
