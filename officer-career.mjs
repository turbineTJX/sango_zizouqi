import {loyaltyLoss} from './officer-bands.mjs';
import {settleService} from './officer-reactions.mjs';
import {CAREER_RULES as R} from './data/design/talent-loyalty.mjs';
import {districtOf,districtOptions,districtState,governorInSeat,officeDays,officeKinds,officeName} from './district-governance.mjs';
import {isMainCity} from './city-classification.mjs';
import {totalMerit} from './progression.mjs';

const rankName=g=>['','一阶','二阶','三阶','四阶','五阶'][g];
const distinction=u=>Math.max(u.leadership,u.force,u.politics,u.intellect,u.charm);
export function newCareer(unit,day){
 const merit=totalMerit(unit);
 return {base:merit,peak:merit,lastGain:day,restUntil:0,recognized:0,paidGrade:0,led:0,seat:null,tenure:0,governed:false,commissioned:false,request:null};
}
export function careerText(pay,work){
 const q=pay?.career?.request;
 if(!q)return '';
 const loss=q.loss?' · 忠诚已降':'';
 const debt=pay.arrears?' · 须补薪':'';
 if(officeKinds.includes(q.kind))return officeName[q.kind]+' · '+q.progress+'/'+officeDays[q.kind]+'天'+loss+debt;
 if(q.kind==='post')return '求任 · 连续任事 '+Math.min(R.dutyDays,work.workedDays)+'/'+R.dutyDays+'天'+debt;
 if(q.kind==='growth')return '求历练 · 新功绩 '+Math.min(R.proofMerit,q.progress)+'/'+R.proofMerit+loss+debt;
 return '求晋阶 · '+rankName(q.target)+(pay.grade>=q.target?'待实领':'')+loss+debt;
}
export function validCareer({career:c,since,pledge,lastMonth},day,cities){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 if(!c||![c.base,c.peak,c.lastGain,c.restUntil,c.recognized,c.paidGrade,c.led,c.tenure].every(nat)||c.peak<c.base||
    c.lastGain<since||c.lastGain>day||c.restUntil>day+R.repeatDays||c.recognized>2||c.paidGrade>5||!lastMonth&&c.paidGrade)return false;
 if(c.led>R.commandDays||c.tenure>R.districtTenure||typeof c.governed!=='boolean'||typeof c.commissioned!=='boolean'||
    (c.seat===null?c.tenure!==0:!c.tenure||!cities.some(x=>x.id===c.seat&&isMainCity(x)))||
    c.tenure>=R.governorDays&&!c.governed||c.commissioned&&!c.governed)return false;
 const q=c.request;
 if(q===null)return true;
 if(officeKinds.includes(q?.kind)){
  if(q.opened<Math.max(1,since)+R.officeService-1||q.start-c.base<R.officeMerit||q.progress>officeDays[q.kind])return false;
  if(q.kind==='district'&&(!c.governed||c.commissioned||!cities.some(x=>x.id===q.home&&isMainCity(x))))return false;
  if(q.kind==='command'&&q.progress!==c.led||q.kind==='governor'&&q.progress!==Math.min(R.governorDays,c.tenure))return false;
 }
 return !!q&&['post','growth','rank',...officeKinds].includes(q.kind)&&[q.opened,q.start,q.target,q.progress,q.loss,q.lastLoss].every(nat)&&
  q.opened%10===0&&q.opened>=Math.max(1,since)+R.serviceDays-1&&q.opened<=day&&q.opened>=c.restUntil&&
  q.start>=c.base&&q.start<=c.peak&&q.lastLoss<=day&&q.lastLoss>=q.opened&&q.loss<=R.maximumLoss&&
  (q.lastLoss===q.opened?!q.loss:q.kind!=='post'&&q.lastLoss>=q.opened+R.tolerance&&q.lastLoss%10===0)&&
  (q.kind==='rank'?q.target>=Math.min(5,pledge+1)&&q.target<=Math.min(5,pledge+2)&&q.start-c.base>=(q.target>pledge+1?R.secondMerit:R.firstMerit):q.target===0)&&
  (q.kind==='growth'?q.progress<=Math.min(R.proofMerit,c.peak-q.start):officeKinds.includes(q.kind)||q.progress===0);
}

// These days follow the actual post. Merely naming a commander in a plan
// or keeping soldiers in their own city does not establish field experience.
function fieldCommand(s,{army:a,unit:u,faction}){
 return a&&!a.disbanded&&a.leader===u.id&&u.troops>0&&
  a.units.reduce((n,x)=>n+x.troops,0)>=R.commandTroops&&
  (a.travel||s.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(a.id))||
   !s.cities.some(x=>x.id===a.location&&x.owner===faction));
}
export function trackOfficeDay(s,o,seats){
 const {unit:u,faction}=o,pay=s.campaign.stipends[u.id];
 if(!pay||pay.faction!==faction)return;
 const c=pay.career,q=c.request,home=seats.get(u.id);
 if(home&&governorInSeat(s,home)?.id===u.id){
  c.tenure=c.seat===home.id?Math.min(R.districtTenure,c.tenure+1):1;c.seat=home.id;
  if(c.tenure>=R.governorDays)c.governed=true;
 }else{c.seat=null;c.tenure=0;}
 if(c.led<R.commandDays&&fieldCommand(s,o))c.led++;
 if(q?.kind==='command')q.progress=c.led;
 if(q?.kind==='governor')q.progress=Math.min(R.governorDays,c.tenure);
}
function ambition(s,o,c,earned,age,openOffices){
 if(age<R.officeService||earned<R.officeMerit)return null;
 const {unit:u,faction}=o;
 const home=s.cities.find(x=>x.id===o.location&&x.owner===faction);
 if(!home||!isMainCity(home)||u.scouting||u.mission||o.army)return null;
 const open=kind=>!openOffices?.has(faction+':'+kind);
 if(c.seat===home.id&&home.governor===u.id){
  if(!c.commissioned&&c.tenure>=R.districtTenure&&open('district')&&
     Math.max(u.politics,u.leadership)>=R.officeAbility&&districtOptions(s,home,u.id).length)return 'district';
  return null;
 }
 if(home.governor===u.id)return null;
 const govern=!c.governed&&u.politics>=R.officeAbility&&open('governor')&&
  s.cities.some(x=>x.id!==home.id&&x.owner===faction&&isMainCity(x));
 const command=c.led<R.commandDays&&u.leadership>=R.officeAbility&&open('command')&&
  home.manpower+home.units.reduce((n,x)=>n+x.troops,0)>=R.commandTroops;
 if(command&&(!govern||u.leadership>=u.politics))return 'command';
 return govern?'governor':null;
}
export function closeOffice(s,id,loss,reason,report){
 const {stipends,domestic,day}=s.campaign,pay=stipends[id],c=pay.career,q=c.request;
 const loyalty=domestic.loyalty[id]??85;
 const taken=Math.min(loyalty,loss,R.maximumLoss-q.loss);
 domestic.loyalty[id]=loyalty-taken;c.request=null;c.restUntil=day+R.repeatDays;
 s.campaign.districts=s.campaign.districts.filter(d=>d.id!==id);
 report(s,'career-closed',id,reason+(taken?'，'+loyaltyLoss(loyalty,taken)+'。':'。'),pay.faction,{requestKind:q.kind});
}
// Count after productive work so both the first and the last day are real.
export function finishDistrictDay(s,report){
 for(const d of [...s.campaign.districts]){
  const q=s.campaign.stipends[d.id].career.request,state=districtState(s,d);
  if(state==='lost'||state==='removed'){
   closeOffice(s,d.id,state==='lost'?0:R.recallLoss,state==='lost'?'辖城易手或道路中断，都督任期结束':'中途撤换太守，收回都督职权',report);
  }else if(state==='active'&&++q.progress===R.districtDays){
   s.campaign.districts=s.campaign.districts.filter(row=>row!==d);
   report(s,'district-ended',d.id,'都督任期届满，两城恢复各自督办。',d.faction);
  }
 }
}

// Track service in this faction, not a lifetime total carried over from a former lord.
// Only a new personal high counts as progress, so losing and regaining merit cannot farm it.
export function reviewCareer(s,o,work,report,queue,openOffices){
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
  let kind=ambition(s,o,c,earned,age,openOffices);
  if(!kind&&step>c.recognized&&pay.grade<target)kind='rank';
  if(!kind){
   if(step>c.recognized&&c.paidGrade>=target)c.recognized=step;
   if(work.workedDays===0&&work.idleDays>=R.idleDays)kind='post';
   else if(work.workedDays>=R.stagnantDays&&day-c.lastGain>=R.stagnantDays&&u.level<10)kind='growth';
   else return;
  }
  // Only one new petition reaches each ruler per planning interval. An unselected
  // officer is reconsidered from actual conditions ten days later, without a penalty.
  const priority=(officeKinds.includes(kind)?R.officePriority+(kind==='district'?30:0):kind==='post'?work.idleDays+60:kind==='growth'?day-c.lastGain:Math.min(120,earned/20))+
   (100-(domestic.loyalty[u.id]??85));
  const current=queue.get(faction);
  if(!current||priority>current.priority||priority===current.priority&&u.id<current.u.id)
   queue.set(faction,{u,kind,priority,work,pay,target:kind==='rank'?target:0});
  return;
 }
 const q=c.request;
 if(q.kind==='district'&&q.progress<R.districtDays&&!districtOf(s,u.id)&&c.seat!==q.home){
  closeOffice(s,u.id,0,u.name+'已卸任，不再请求督领两城',report);return;
 }
 if(q.kind==='growth')q.progress=Math.min(R.proofMerit,Math.max(0,merit-q.start));
 const paid=pay.lastMonth>=Math.ceil(q.opened/30)&&c.paidGrade>=q.target&&pay.grade>=q.target;
 const done=officeKinds.includes(q.kind)?q.progress>=officeDays[q.kind]:q.kind==='post'?work.workedDays>=R.dutyDays:q.kind==='growth'?q.progress>=R.proofMerit:paid;
 if(done&&!pay.arrears){
  if(q.kind==='district')c.commissioned=true;
  if(q.kind==='rank')c.recognized=q.target===5?2:Math.max(c.recognized,q.target-pay.pledge);
  const reward=settleService(s,u.id,faction,'fulfilled');
  c.request=null;c.restUntil=day+R.repeatDays;
  const reason=({command:'已独立领军',governor:'已任满太守差事',district:'已督领两城满任'})[q.kind]||(q.kind==='post'?'获任满'+R.dutyDays+'天':q.kind==='growth'?'立下新功':'已实领'+rankName(q.target)+'俸禄');
  report(s,'career-met',u.id,u.name+reason+'，诉求已满足。'+(reward?'忠诚上升。':'忠诚已满。'),faction,{requestKind:q.kind});
  return;
 }
 if(officeKinds.includes(q.kind)){
  if(done)return;
  if(q.kind==='district'&&districtOf(s,u.id)||q.kind==='governor'&&q.progress>0||q.kind==='command'&&fieldCommand(s,o))return;
  if(day-q.opened>=R.repeatDays){closeOffice(s,u.id,0,u.name+'久候未获任用，撤回请命',report);return;}
 }
 // Idleness and unpaid wages already have their own penalties.
 if(q.kind==='post'||pay.arrears||work.workedDays===0||day-q.opened<R.tolerance||
    day-q.lastLoss<30||q.loss>=R.maximumLoss)return;
 // A missed monthly check also spends the interval.
 q.lastLoss=day;
 const loss=-settleService(s,u.id,faction,'waiting',R.maximumLoss-q.loss);
 if(!loss)return;
 q.loss+=loss;
 report(s,'career-loss',u.id,u.name+'的'+(officeName[q.kind]||(q.kind==='growth'?'历练':'晋阶'))+'诉求未获回应，忠诚下降。',faction);
}

export function presentPetitions(s,queue,report){
 const day=s.campaign.day;
 for(const [faction,{u,kind,work,pay,target}] of queue){
  const c=pay.career;
  c.request={kind,opened:day,start:c.peak,target,progress:0,loss:0,lastLoss:day};
  if(kind==='district')c.request.home=c.seat;
  if(kind==='command')c.request.progress=c.led;
  const text=({command:'请独领一军。任军团长，率至少'+R.commandTroops+'人在外行军、驻防或交战累计'+R.commandDays+'天。',
   governor:'希望出任主城太守，连续在同一主城任事'+R.governorDays+'天。',
   district:'请兼督邻城'+R.districtDays+'天。本城督办保留七成，邻城可借八成。'})[kind]||(kind==='post'?'已闲置'+work.idleDays+'天，希望得到一份能连续任事'+R.dutyDays+'天的差事。':
   kind==='growth'?'任事已久，近'+R.stagnantDays+'天功绩未见增长，希望有机会再立'+R.proofMerit+'点新功。':
   '效力本方以来已新增'+(totalMerit(u)-c.base)+'点功绩，请求升至'+rankName(target)+'。须按新官阶足额发薪才算兑现。');
  report(s,'career-request',u.id,u.name+text,faction,{requestKind:kind});
 }
}
