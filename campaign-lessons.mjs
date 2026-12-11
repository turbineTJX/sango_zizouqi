import {hexDistance} from './hex-grid.mjs';

// Teaching order follows the decisions available to the player's starting army.
export const campaignLessons = [
  {id:'hefei', skill:'前后排布阵',
    deploy:'把乐进拖到李典旁边的空格，确认换位。', fight:'敌军过桥时可暂停查看李典的兵力。'},
  {id:'xiapi', skill:'首发与后备',
    deploy:'将后备拖到首发部队的位置，可交换两队。', fight:'首发溃败后，后备按顺序补位。'},
  {id:'guandu', skill:'军略时机',
    deploy:'在军议中查看军团长和军师的军略。', fight:'军略条蓄满后可施放军略。'},
  {id:'chibi', skill:'水战与援军',
    deploy:'先部署已抵达的水师。', fight:'援军抵达后可在军议中调整后备顺序。'},
  {id:'yiling', skill:'范围战法',
    deploy:'把陆逊部署在前排身后。', fight:'范围战法命中落点内的部队。'},
  {id:'wuzhang', skill:'两军轮换',
    deploy:'将优先接替前排的部队排在后备席首位。', fight:'后援抵达时可调整补位顺序。'}
];

export const campaignLesson=id=>campaignLessons.find(lesson=>lesson.id===id);
export function lessonInstruction(lesson,battle){
  if(!lesson)return '';
  if(battle.reinforcementCouncil)return '援军已到，可在军议中调整后备顺序。';
  if(battle.deploymentLocked)return lesson.fight;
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
