import {militaryTreasury} from './metropolitan-areas.mjs';
import {settleService,changeLoyalty} from './officer-reactions.mjs';
import {servingPeople} from './serving-people.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {cachedRead} from './read-query-scope.mjs';
import {validateDistricts} from './district-governance.mjs';
import {newCareer,validCareer} from './officer-career.mjs';
import {isAITurnStart} from './ai-turn.mjs';
import {isAIControlled,playerFaction} from './player-faction.mjs';
import {addCityGold} from './city-resources.mjs';
import {campaignTurn} from './campaign-calendar.mjs';
import {isLord} from './faction-lord.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';

const validGrade=g=>Number.isSafeInteger(g)&&g>=1&&g<=5;
export const gradeSalary=grade=>ECONOMY_RULES.maintenance.monthlySalaryByGrade[grade-1];
export function initialGrade(unit,isRuler=false){
 if(isRuler)return 3;
 const best=Math.max(...['leadership','force','intellect','politics','charm'].map(k=>unit?.[k]??0));
 return best>=95?4:best>=85?3:best>=70?2:1;
}
// Salary is attached to the appointment, not recalculated on level-up.
// City receipts remain historical when a person moves. Only an active officer
// of the same faction can claim their personal balance at a new pay office.
function record(faction,grade,unit,day=0){
 return {faction,grade,career:newCareer(unit,day),pledge:grade,since:day,broken:false,arrears:0,months:0,loss:0,lastMonth:0};
}
export function initializeStipends(s){
 s.campaign.districts=[];
 const rows=s.campaign.stipends={};
 for(const [id,o] of servingPeople(s))if(o.faction!=='neutral')rows[id]=record(o.faction,initialGrade(o.unit,isLord(s,id,o.faction)),o.unit);
}
export function setHireGrade(s,id,faction,grade){
 if(!validGrade(grade))throw Error('授予官阶无效');
 s.campaign.districts=s.campaign.districts.filter(d=>d.id!==id);
 s.campaign.stipends[id]=record(faction,grade,servingPeople(s).get(id)?.unit||OFFICER_BY_ID[id],s.campaign.day);
}
function entry(s,id,o){
 const row=s.campaign.stipends?.[id];
 return row?.faction===o.faction?row:record(o.faction,initialGrade(o.unit,isLord(s,id,o.faction)),o.unit);
}
export function officerGrade(s,id){
 const o=servingPeople(s).get(id);
 return o?entry(s,id,o).grade:initialGrade(OFFICER_BY_ID[id]);
}
export const officerSalary=(s,id)=>gradeSalary(officerGrade(s,id));
const loyalty=(s,id)=>s.campaign.domestic.loyalty[id]??85;
function adjust(s,id,faction,points){
 if(!points||isLord(s,id,faction))return 0;
 return changeLoyalty(s,id,points);
}
function breach(s,r,grade){
 return r.since>0&&!r.broken&&s.campaign.day-r.since<90&&grade<r.pledge;
}
export function gradeChangePenalty(s,id,grade){
 const o=servingPeople(s).get(id);
 if(!o||!validGrade(grade))return 0;
 const r=entry(s,id,o);
 return grade<r.grade?12*(r.grade-grade)+(breach(s,r,grade)?15:0):0;
}
const planning=s=>!s.finished&&!s.campaign.allAI&&s.campaign.phase==='planning';
export function gradeChangeError(s,id,grade,{faction=playerFaction(s),scheduled=false}={}){
 const o=servingPeople(s).get(id);
 const eligible=scheduled?isAITurnStart(s)&&isAIControlled(s,faction):planning(s)&&faction===playerFaction(s);
 if(!eligible||!o||o.faction!==faction)return '只能在筹划时调整本方在仕武将';
 if(isLord(s,id,o.faction))return '君主的俸禄固定';
 if(!validGrade(grade))return '官阶应为一至五阶';
 if(grade===entry(s,id,o).grade)return '官阶未变';
 return null;
}
export function changeOfficerGrade(s,id,grade,options){
 const error=gradeChangeError(s,id,grade,options);if(error)return error;
 const r=entry(s,id,servingPeople(s).get(id));
 adjust(s,id,r.faction,-gradeChangePenalty(s,id,grade));
 if(breach(s,r,grade))r.broken=true;
 r.grade=grade;s.campaign.stipends[id]=r;
 return null;
}
export function cityPayroll(s,c){
 return cachedRead(s,'city-payroll',JSON.stringify([c.id,c.owner,s.campaign.day]),()=>readCityPayroll(s,c));
}
function readCityPayroll(s,c){
 const owned=s.cities.filter(t=>t.owner===c.owner),ids=new Set(owned.map(t=>t.id)),treasuries=new Map(owned.map(t=>[t.id,militaryTreasury(s,t)?.id])),officers=[];
 const turn=campaignTurn(s.campaign.day),month=Math.ceil(turn/3),stage=(turn-1)%3+1;
 let gold=0,arrears=0,unbilled=0;
 for(const o of servingPeople(s).values()){
  if(o.faction!==c.owner||o.faction==='neutral')continue;
  const u=o.unit;
  const resident=!o.army&&!u.mission&&!o.destination&&!o.retreating&&ids.has(o.location);
  const home=resident?o.location:u.mission?.homeCity??o.transferOrigin??u.homeCity??o.army?.homeCity;
  if((treasuries.get(home)??owned.find(t=>t.citySize!=='small')?.id)!==c.id)continue;
  const r=entry(s,u.id,o),amount=gradeSalary(r.grade);
  const pending=r.lastMonth<month?amount:0;
  gold+=amount;arrears+=r.arrears;unbilled+=pending;
  officers.push({id:u.id,name:u.name,level:u.level,grade:r.grade,gold:amount,arrears:r.arrears,loyalty:loyalty(s,u.id),pending});
 }
 return {officers,gold,arrears,due:stage===3?unbilled:0,reserved:stage<3?Math.ceil(unbilled*stage/3):0};
}
// Integer proportional allocation, then largest remainders in stable ID order.
function distribute(officers,key,funds){
 const amounts=officers.map(o=>o[key]),total=amounts.reduce((n,v)=>n+v,0);
 if(funds>=total)return amounts;
 const paid=amounts.map(n=>Math.floor(n*funds/total));
 const order=officers.map((o,i)=>({i,id:o.id,rem:amounts[i]*funds%total})).sort((a,b)=>b.rem-a.rem||(a.id<b.id?-1:1));
 const extra=funds-paid.reduce((n,v)=>n+v,0);
 for(let i=0;i<extra;i++)paid[order[i].i]++;
 return paid;
}
export function settleStipends(s,c,funds,{backpayOnly=false}={}){
 const {officers,arrears,due}=cityPayroll(s,c),turn=campaignTurn(s.campaign.day);
 const charge=!backpayOnly&&s.campaign.day%30===0&&due>0;
 const old=distribute(officers,'arrears',funds),paidOld=Math.min(arrears,funds);
 const pay=charge?distribute(officers,'pending',funds-paidOld):null;
 const total=arrears+(charge?due:0),paid=Math.min(funds,total);
 const people=servingPeople(s);
 for(let i=0;i<officers.length;i++){
  const {id,pending}=officers[i];
  if(!old[i]&&!(charge&&pending))continue;
  const r=entry(s,id,people.get(id));s.campaign.stipends[id]=r;
  r.arrears-=old[i];
  if(old[i]&&!r.arrears){
   adjust(s,id,c.owner,Math.floor(r.loss/2));r.loss=0;r.months=0;
  }
  if(!charge||!pending)continue;
  r.lastMonth=Math.ceil(turn/3);
  const gap=pending-pay[i];r.arrears+=gap;
  r.career.paidGrade=r.arrears?0:r.grade;
  r.months=gap?r.months+1:0;
  const penalty=Math.round(gap*Math.min(8,2+2*r.months)/pending);
  r.loss-=adjust(s,id,c.owner,-penalty);
  if(!r.arrears&&s.campaign.talent?.records[id]?.workedDays>=30&&!isLord(s,id,c.owner))settleService(s,id,c.owner,'duty');
 }
 const p=c.payroll;
 if(p.lastTurn!==turn){p.lastTurn=turn;p.lastPaid=0;}
 p.lastPaid+=paid;p.arrears=total-paid;p.lastDue=p.lastPaid+p.arrears;
 return {salaryDue:total,paidSalary:paid,salaryArrears:p.arrears};
}
export function repayPayroll(s,cityId){
 const c=s.cities.find(x=>x.id===cityId);
 if(!planning(s)||!c||c.owner!==playerFaction(s))return '只能在筹划时补发己城欠俸';
 const debt=cityPayroll(s,c).arrears;
 if(!debt)return '本城没有欠俸';
 if(c.gold<debt)return '本城余金不足以补齐欠俸';
 settleStipends(s,c,debt,{backpayOnly:true});addCityGold(s,c,-debt);
 return null;
}
export function validateStipends(s,fail){
 const ledger=s.campaign.stipends;
 fail(ledger&&typeof ledger==='object'&&!Array.isArray(ledger),'武将薪册缺失');
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 for(const [id,r] of Object.entries(ledger)){
  fail(OFFICER_BY_ID[id]&&r&&typeof r.faction==='string'&&r.faction.length>0&&validGrade(r.grade)&&validGrade(r.pledge)&&typeof r.broken==='boolean'&&nat(r.since)&&r.since<=s.campaign.day,'官阶或授官时间无效');
  fail(validCareer(r,s.campaign.day,s.cities),'武将任职诉求无效');
  fail(nat(r.arrears)&&nat(r.loss)&&nat(r.months)&&nat(r.lastMonth)&&r.lastMonth<=Math.ceil(s.campaign.day/30)&&(!r.arrears?!r.months&&!r.loss:r.months>0),'武将欠俸记录无效');
 }
 validateDistricts(s,fail);
}
export function validateCityPayroll(c,fail){
 const p=c.payroll;
 fail(p&&['arrears','lastTurn','lastDue','lastPaid'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0),'城市俸禄账目无效');
 fail(p.lastPaid<=p.lastDue&&p.lastDue-p.lastPaid===p.arrears,'城市俸禄实付无效');
}
