import {committedCityGold} from './city-commitments.mjs';
import {isAIControlled} from './player-faction.mjs';
import {addCityGold} from './city-resources.mjs';
import {CAREER_RULES} from './data/design/talent-loyalty.mjs';
import {settleStipends,gradeSalary,changeOfficerGrade,cityPayroll} from './officer-salaries.mjs';
import {strategicDemand} from './strategic-policy.mjs';

// Called both before a paid visit and again at signing. Never call
// cityBudget(includeWork) here: its own preview enumerates talent candidates.
export function canFundHire(s,c,grade,visitCost=0){
 const salary=gradeSalary(grade);
 if(!c||!Number.isSafeInteger(salary)||!Number.isSafeInteger(visitCost)||visitCost<0)return false;
 const b=committedCityGold(s,c);
 if(b.payroll.arrears)return false;
 const proposals=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.proposal)
  .reduce((sum,a)=>sum+a.proposal.expenses.gold,0);
 const plan=strategicDemand(s,c.id);
 const war=plan?.kind==='capture'?plan.requirements.find(r=>r.cityId===c.id)?.gold||0:0;
 // Hold the remainder of this month's payroll and a full month for the
 // newcomer. Military requirements already include the city's gold floor.
 const unreserved=Math.max(0,b.payroll.gold-b.payroll.due-b.payroll.reserved);
 return c.gold>=Math.max(war,b.total+unreserved+proposals)+visitCost+salary;
}

// A planning decision, before any new spending. The last receipt may be
// stale after a transfer, so use the live ledger of the receiving city.
export function retainPaidStaff(s){
 if(!Object.values(s.campaign.stipends).some(r=>r.arrears||r.career.request?.kind==='rank'&&r.career.request.target>r.grade))return;
 for(const c of s.cities){
  if(!isAIControlled(s,c.owner))continue;
  const b=committedCityGold(s,c);
  if(!b.payroll.arrears){
   const queue=cityPayroll(s,c).officers.map(o=>({o,q:s.campaign.stipends[o.id]?.career.request}))
    .filter(({o,q})=>q?.kind==='rank'&&q.target>o.grade)
    .sort((a,b)=>a.o.loyalty-b.o.loyalty||a.q.opened-b.q.opened||a.o.id.localeCompare(b.o.id));
   for(const {o,q} of queue){
    const buffer=(gradeSalary(q.target)-o.gold)*CAREER_RULES.salaryBuffer;
    if(canFundHire(s,c,q.target,buffer)&&!changeOfficerGrade(s,o.id,q.target,{faction:c.owner,scheduled:true}))break;
   }
   continue;
  }
  if(c.gold<b.total)continue;
  const {paidSalary}=settleStipends(s,c,b.payroll.arrears,{backpayOnly:true});
  addCityGold(s,c,-paidSalary);
 }
}
