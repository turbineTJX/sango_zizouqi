import {governorInSeat,supervisingDistrict} from './district-governance.mjs';
import {CAREER_RULES} from './data/design/talent-loyalty.mjs';
import {relationshipInfo} from './relationships.mjs';
import {taskTraits,WORK_TRAITS} from './officer-traits.mjs';
import {administrationStyle} from './appointment-methods.mjs';
import {signedGainText} from './number-rules.mjs';
import {ACTIONS} from './domestic-designs.mjs';
import {DOMESTIC_OUTCOME_RULES as OUTCOMES,GOVERNOR_SUPERVISION_RULES as SUPERVISION} from './data/design/domestic-actions.mjs';

// Percentage points for a full round of hands-on supervision. Work uses
// the same single ability for both people, including custom officers.
export {SUPERVISION};
const round=value=>Math.round(value*10000)/10000;
export const activeGovernor=governorInSeat;
export function supervisionMode(def,work){
 if(['build','research','repair'].includes(def.kind))return 'progress';
 if(['cash','grain','heal','effect','discount','prepare','restore'].includes(def.kind)||def.kind==='recruit'&&work.recruitMode==='reserve')return 'quantity';
 return 'chance';
}
export function supervisionProfile(s,c,workerId,work,governor=activeGovernor(s,c)){
 const local=personalProfile(s,workerId,work,governor);
 const d=supervisingDistrict(s,c);
 if(!d)return local;
 if(d.local)return governor?.id===d.unit.id?sharedProfile(local,CAREER_RULES.homeShare):local;
 const remote=sharedProfile(personalProfile(s,workerId,work,d.unit),CAREER_RULES.peerShare);
 return remote&&remote.points>(local?.points||0)?remote:local;
}
function sharedProfile(profile,share){
 const points=profile&&Math.round(profile.points*share);
 return points?{...profile,points}:null;
}
function personalProfile(s,workerId,work,governor){
 const def=ACTIONS[work?.key];
 if(!governor||!def||governor.id===workerId)return null;
 const specialty=taskTraits(governor,def).some(id=>{
  const targets=WORK_TRAITS[id].work?.targets;
  return !targets||targets.includes(work.targetId);
 });
 const style=!!administrationStyle(governor)?.prefers(def,work);
 const relation=workerId?relationshipInfo(governor.id,workerId,s.relationshipScores,s.relationshipTypes).score:50;
 const r=SUPERVISION,ability=Math.min(100,Math.max(0,governor[def.stat]||0));
 const points=Math.max(0,Math.min(r.maximum,Math.round(ability*r.ability+(style?r.style:0)+(specialty?r.specialty:0)+(relation-50)*r.rapport)));
 return points?{officerId:governor.id,points,mode:supervisionMode(def,work)}:null;
}
// Called once per productive workday, after the journey, siege and site checks.
// A former governor's days stay with the job. A new governor cannot take credit
// for earlier work. No saved state is needed for days without supervision.
export function superviseDay(s,c,a){
 const x=a.action,profile=supervisionProfile(s,c,a.officerId,x);
 if(!profile)return null;
 const records=x.supervision??=[];
 let row=records.find(r=>r.officerId===profile.officerId);
 if(!row){row={officerId:profile.officerId,days:0,points:0,extra:0};records.push(row);}
 row.days++;row.points+=profile.points;
 return {row,rate:profile.points/100};
}
export function supervisionRate(x){
 if(!x?.supervision)return 0;
 return Math.min(SUPERVISION.maximum,x.supervision.reduce((n,r)=>n+r.points,0)/Math.max(1,x.meritDays))/100;
}
export function supervisedChance(x,chance,rate=supervisionRate(x)){
 if(!rate)return chance;
 const mode=supervisionMode(ACTIONS[x.key],x);
 // Progress jobs keep their original success roll throughout the round.
 if(mode==='progress')return chance;
 return Math.max(chance,Math.min(OUTCOMES.maxChance,chance+rate*(mode==='quantity'?.5:1)));
}
export function projectedSupervisionRate(x,profile){
 if(!x?.meritDays)return (profile?.points||0)/100;
 return Math.min(SUPERVISION.maximum/100,supervisionRate(x)+(profile?.points||0)/100*Math.min(1,x.remaining/x.meritDays));
}
// Show the actual gain after the success cap, in percentage points for chance jobs.
export function supervisionBonus(profile,work,rate=(profile?.points||0)/100){
 if(!rate)return null;
 return profile?.mode==='chance'?round(100*(supervisedChance(work,work.chance,rate)-work.chance)):round(rate*100);
}
export function supervisionLabel(profile,work,rate){
 const points=supervisionBonus(profile,work,rate);
 if(points==null)return '—';
 if(profile?.mode==='chance')return points?'把握 '+signedGainText(points)+' 个百分点':'把握已满';
 return (profile?.mode==='progress'?'进度':'成果')+' '+signedGainText(points)+'%';
}
export function recordSupervisedProgress(day,baseline,actual){
 if(day&&actual>baseline)day.row.extra=round(day.row.extra+actual-baseline);
}
export function supervisionReceipt(x,quantity,baseChance,chance){
 if(!x.supervision)return null;
 const kind=ACTIONS[x.key].kind,mode=supervisionMode(ACTIONS[x.key],x);
 const progress=mode==='progress',gain=round(progress?x.supervision.reduce((n,r)=>n+r.extra,0):quantity);
 const points=round(Math.max(0,chance-baseChance)*100);
 if(mode==='progress'&&!gain)return null;
 if(!gain&&!points)return null;
 const metric=({restore:'消除战损',build:'施工进度',repair:'修复耐久',research:'研究进度',cash:'金',grain:'粮',recruit:'预备兵',heal:'救治人数',prepare:ACTIONS[x.key].value==='intent'?'战意':'防护',effect:'经营加成',discount:'建设优惠'})[kind];
 const supervisors=x.supervision.filter(r=>!progress||r.extra>0).map(({officerId,days})=>({officerId,days}));
 return {supervisors,points,gain,metric:gain?metric:null};
}
export function validSupervision(x,officers,currentDay){
 const rows=x.supervision;
 if(rows===undefined)return true;
 const def=ACTIONS[x.key];
 if(!def||!Array.isArray(rows)||!rows.length||rows.length>currentDay)return false;
 const ids=new Set(),progress=supervisionMode(def,x)==='progress';
 let days=0;
 for(const r of rows){
  if(!r||!Object.hasOwn(officers,r.officerId)||ids.has(r.officerId)||!Number.isSafeInteger(r.days)||r.days<=0||
     !Number.isSafeInteger(r.points)||r.points<r.days||r.points>r.days*SUPERVISION.maximum||
     !Number.isFinite(r.extra)||r.extra<0||(!progress&&r.extra!==0))return false;
  ids.add(r.officerId);days+=r.days;
 }
 return days<=currentDay&&days<=currentDay-x.startedDay+1&&(progress||days<=Math.ceil(x.meritDays));
}
