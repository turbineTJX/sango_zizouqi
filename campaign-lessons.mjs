import {hexDistance} from './hex-grid.mjs';

// Teaching order follows the decisions available to the player's starting army.
export const campaignLessons = [
  {id:'hefei', skill:'前后排布阵',
    deploy:'将乐进拖到李典旁边。张辽、乐进、李典同场可使“奇兵”达到满档。', fight:'部队自动接敌。选择武将头像可暂停战斗，查阅兵力。'},
  {id:'xiapi', skill:'首发与后备',
    deploy:'以貂蝉替换宋宪，倾国2点让敌军普攻伤害降低6%。貂蝉率弓弩兵可用封谋触发离间。', fight:'保护貂蝉，等封谋命中后策反一队。下邳的首发无法凑满倾国。'},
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
      if(!['person-661','liao','person-170'].every(id=>starters.has(id)))return '貂蝉已入阵。再派吕布、张辽和高顺可凑满猛将。';
      return '猛将已满档。让吕布与张辽突阵，高顺护住身后的弓弩。貂蝉用封谋主动策反。';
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
