import {hexDistance} from './hex-grid.mjs';

// Teaching order follows the decisions available to the player's starting army.
export const campaignLessons = [
  {id:'hefei', skill:'前后排布阵', goal:'张辽、李典、乐进守住城门七天。',
    deploy:'把乐进拖到李典旁边的空格，松手后确认站位。',
    fight:'看敌军过桥后先接触谁。点暂停可以查看李典的兵力与战意。',
    review:'比较乐进承受的伤害和李典造成的杀伤。同局重试时只换一个站位。'},
  {id:'xiapi', skill:'首发与后备', goal:'吕布守下邳，迎击曹刘两军。',
    deploy:'先选守城的前排，再从后备席挑一队拖上场，与首发交换。',
    fight:'留意第一队溃败后谁补入战线。援军抵达和实际上阵是两个时刻。',
    review:'在“投入与后备”核对哪些人上了场，再决定重试时谁先出战。'},
  {id:'guandu', skill:'军略时机', goal:'率曹军迎击袁绍，抓住敌阵动摇的时机。',
    deploy:'打开军议，核对军团长与军师能提供的军略，再排好首发。',
    fight:'留意军略条。蓄满后打开军略，结合当时的敌我位置决定是否施放。',
    review:'查看军略施放前后的战况，再决定下一次要早用还是留到接敌。'},
  {id:'chibi', skill:'水战与援军', goal:'周瑜率水师接战，等候刘备追击军。',
    deploy:'查看两军舰船和待援兵力，先用已抵达的水师排好阵势。',
    fight:'留意己方后援。抵达后可进入军议，调整后备顺序再继续。',
    review:'比较先遣与后援的实际投入，判断先遣水师是否撑到换防。'},
  {id:'yiling', skill:'范围战法', goal:'陆逊迎击蜀军，把握敌军聚集的时机。',
    deploy:'查看陆逊的战法和射程，给后排留出蓄势时间。',
    fight:'看到锁定区域时观察目标移动，留意战法结算时谁仍在范围内。',
    review:'在战斗日志中筛选战法，核对落点和实际受影响的部队。'},
  {id:'wuzhang', skill:'两军轮换', goal:'诸葛亮统率蜀军，与魏军在五丈原对阵。',
    deploy:'为前线安排首发和接替者，把布阵、军略和后援放在一起考虑。',
    fight:'两军后阵抵达后，结合战损安排己方后备补入次序。',
    review:'比较双方战损、后备投入和军略时机，选一项调整再战。'}
];

export const campaignLesson=id=>campaignLessons.find(lesson=>lesson.id===id);
export function lessonInstruction(lesson,battle){
  if(!lesson)return '';
  if(battle.reinforcementCouncil)return '后援已抵达。打开军议调整后备顺序，确认后继续战斗。';
  if(battle.deploymentLocked)return lesson.fight;
  if(lesson.id==='hefei'){
    const active=battle.sides[0].units.filter(u=>u.status==='active');
    const guard=active.find(u=>u.id==='person-70'),archer=active.find(u=>u.id==='person-610');
    if(!guard||!archer)return '想练习前后排配合，可把乐进和李典都放进首发。';
    if(hexDistance(guard,archer)===1)return '乐进和李典已相邻。点“开战”，观察敌军过桥后先接触谁。';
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
