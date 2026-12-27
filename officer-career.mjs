import {CAREER_RULES as R} from './data/design/talent-loyalty.mjs';
import {totalMerit} from './progression.mjs';

const rankName=g=>['','一阶','二阶','三阶','四阶','五阶'][g];
const distinction=u=>Math.max(u.leadership,u.force,u.politics,u.intellect,u.charm);
export function newCareer(unit,day){
 const merit=totalMerit(unit);
 return {base:merit,peak:merit,lastGain:day,restUntil:0,recognized:0,paidGrade:0,request:null};
}
export function careerText(pay,work){
 const q=pay?.career?.request;
 if(!q)return '';
 const loss=q.loss?' · 已减忠诚'+q.loss:'';
 const debt=pay.arrears?' · 须补薪':'';
 if(q.kind==='post')return '求任 · 连续任事 '+Math.min(R.dutyDays,work.workedDays)+'/'+R.dutyDays+'天'+debt;
 if(q.kind==='growth')return '求历练 · 新功绩 '+Math.min(R.proofMerit,q.progress)+'/'+R.proofMerit+loss+debt;
 return '求晋阶 · '+rankName(q.target)+(pay.grade>=q.target?'待实领':'')+loss+debt;
}
export function validCareer({career:c,since,pledge,lastMonth},day){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 if(!c||![c.base,c.peak,c.lastGain,c.restUntil,c.recognized,c.paidGrade].every(nat)||c.peak<c.base||
    c.lastGain<since||c.lastGain>day||c.restUntil>day+R.repeatDays||c.recognized>2||c.paidGrade>5||!lastMonth&&c.paidGrade)return false;
 const q=c.request;
 if(q===null)return true;
 return !!q&&['post','growth','rank'].includes(q.kind)&&[q.opened,q.start,q.target,q.progress,q.loss,q.lastLoss].every(nat)&&
  q.opened%10===0&&q.opened>=Math.max(1,since)+R.serviceDays-1&&q.opened<=day&&q.opened>=c.restUntil&&
  q.start>=c.base&&q.start<=c.peak&&q.lastLoss<=day&&q.lastLoss>=q.opened&&q.loss<=R.maximumLoss&&
  (q.loss?q.kind!=='post'&&q.lastLoss>=q.opened+R.tolerance:q.lastLoss===q.opened)&&
  (q.kind==='rank'?q.target>=Math.min(5,pledge+1)&&q.target<=Math.min(5,pledge+2)&&q.start-c.base>=(q.target>pledge+1?R.secondMerit:R.firstMerit):q.target===0)&&
  (q.kind==='growth'?q.progress<=Math.min(R.proofMerit,c.peak-q.start):q.progress===0);
}

// Track service in this faction, not a lifetime total carried over from a former lord.
// Only a new personal high counts as progress, so losing and regaining merit cannot farm it.
export function reviewCareer(s,o,work,steadfast,report,queue){
 const {unit:u,faction}=o,{day,stipends,domestic}=s.campaign,pay=stipends[u.id];
 if(!pay||pay.faction!==faction)return;
 const c=pay.career,merit=totalMerit(u);
 if(merit>c.peak){c.lastGain=day;c.peak=merit;}
 const age=day-Math.max(s.campaign.startDay||1,pay.since)+1;
 if(age<R.serviceDays||day<work.graceUntilDay||o.retreating||o.destination)return;
 const earned=merit-c.base;
 if(!c.request){
  if(day<c.restUntil||distinction(u)<R.distinction&&earned<R.earnedDistinction)return;
  const step=earned>=R.secondMerit?2:earned>=R.firstMerit?1:0;
  const target=Math.min(5,pay.pledge+step);
  let kind;
  if(step>c.recognized&&pay.grade<target)kind='rank';
  else{
   if(step>c.recognized&&c.paidGrade>=target)c.recognized=step;
   if(work.workedDays===0&&work.idleDays>=R.idleDays)kind='post';
   else if(work.workedDays>=R.stagnantDays&&day-c.lastGain>=R.stagnantDays&&u.level<10)kind='growth';
   else return;
  }
  // Only one new petition reaches each ruler per planning interval. An unselected
  // officer is reconsidered from actual conditions ten days later, without a penalty.
  const priority=(kind==='post'?work.idleDays+60:kind==='growth'?day-c.lastGain:Math.min(120,earned/20))+
   (100-(domestic.loyalty[u.id]??85));
  const current=queue.get(faction);
  if(!current||priority>current.priority||priority===current.priority&&u.id<current.u.id)
   queue.set(faction,{u,kind,priority,work,pay,target:kind==='rank'?target:0});
  return;
 }
 const q=c.request;
 if(q.kind==='growth')q.progress=Math.min(R.proofMerit,Math.max(0,merit-q.start));
 const paid=pay.lastMonth>=Math.ceil(q.opened/30)&&c.paidGrade>=q.target&&pay.grade>=q.target;
 const done=q.kind==='post'?work.workedDays>=R.dutyDays:q.kind==='growth'?q.progress>=R.proofMerit:paid;
 const loyalty=domestic.loyalty[u.id]??85;
 if(done&&!pay.arrears){
  if(q.kind==='rank')c.recognized=q.target===5?2:Math.max(c.recognized,q.target-pay.pledge);
  const reward=Math.min(100-loyalty,R.loyaltyReward);
  domestic.loyalty[u.id]=loyalty+reward;
  c.request=null;c.restUntil=day+R.repeatDays;
  const reason=q.kind==='post'?'获任满'+R.dutyDays+'天':q.kind==='growth'?'立下新功':'已实领'+rankName(q.target)+'俸禄';
  report(s,'career-met',u.id,u.name+reason+'，诉求已满足。忠诚增加'+reward+'点。',faction);
  return;
 }
 // Idleness and unpaid wages already have their own penalties.
 if(q.kind==='post'||pay.arrears||work.workedDays===0||day-q.opened<R.tolerance||
    day-q.lastLoss<30||q.loss>=R.maximumLoss)return;
 const loss=Math.min(loyalty,R.maximumLoss-q.loss,steadfast?R.monthlyLoss/2:R.monthlyLoss);
 if(!loss)return;
 q.lastLoss=day;q.loss+=loss;domestic.loyalty[u.id]=loyalty-loss;
 report(s,'career-loss',u.id,u.name+'的'+(q.kind==='growth'?'历练':'晋阶')+'诉求未获回应，忠诚降低'+loss+'点。',faction);
}

export function presentPetitions(s,queue,report){
 const day=s.campaign.day;
 for(const [faction,{u,kind,work,pay,target}] of queue){
  const c=pay.career;
  c.request={kind,opened:day,start:c.peak,target,progress:0,loss:0,lastLoss:day};
  const text=kind==='post'?'已闲置'+work.idleDays+'天，希望得到一份能连续任事'+R.dutyDays+'天的差事。':
   kind==='growth'?'任事已久，近'+R.stagnantDays+'天功绩未见增长，希望有机会再立'+R.proofMerit+'点新功。':
   '效力本方以来已新增'+(totalMerit(u)-c.base)+'点功绩，请求升至'+rankName(target)+'。须按新官阶足额发薪才算兑现。';
  report(s,'career-request',u.id,u.name+text,faction,{requestKind:kind});
 }
}
