// Compare the actual unified appointment button with two legal changes in Xuchang.
// Keep the six people, governor, priorities, other cities, budget and approvals fixed.
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {fillFactionAppointments} from '../faction-affairs.mjs';
import {assignDomestic,setDomesticAutoApprove,setDomesticPriority,domesticPriority} from '../domestic.mjs';

const seeds=[203,417,643,941,127,401,689,967,271,337,613,907,157,463,719,881];
const small=process.argv.includes('--small');
const modes=small?['统一委任','严舆协助']:['统一委任','陈群协助','郭嘉协助'];
const city=small?'town-24':'xuchang',project=small?'barracks':'commerce';
const direction=small?'military':'commerce';
const jobs=s=>s.campaign.domestic.assignments.filter(a=>a.cityId===city);
const ids=s=>jobs(s).map(a=>a.officerId).sort();
const town=s=>s.cities.find(c=>c.id===city);
const round=x=>Math.round(x*100)/100;
function measure(snapshot,mode){
 const s=validateCampaign(JSON.parse(snapshot)),c=town(s),roster=ids(s);
 const people=cityPersonnel(s,city).map(o=>o.unit);
 const move=(who,dir)=>assert.equal(assignDomestic(s,city,dir,people.find(u=>u.name===who).id),null);
 assert.equal(roster.length,small?2:6);
 if(mode===modes[1])move(small?'严舆':'陈群',direction);
 if(mode===modes[2]){move('郭嘉','commerce');move('陈群','technology');}
 assert.deepEqual(ids(s),roster);
 const initial=c.gold,level=c[project];
 assert.equal(beginExecution(s),null);
 const a=jobs(s).find(a=>a.action?.key==='build_'+project);
 // A legal alternative (e.g. urgent recruitment) is part of the result.
 // Keep these trials in both denominators; never force the chosen project.
 const first=a?.action.remaining??0,cost=a?.action.cost??0;
 const opening=jobs(s).map(v=>v.action?.key||'idle');
 let hunger=0,arrears=0,total=0,completedDay=null;
 for(let i=0;i<10;i++){
  assert.ok(advanceCampaignDay(s).dayEnded);
  if(c[project]>level)completedDay??=i+1;
  for(const t of s.cities.filter(t=>t.owner===s.campaign.playerFaction)){
   total++;hunger+=Number(t.hunger>0);arrears+=Number(t.payroll.arrears>0);
  }
 }
 const cooperation=s.campaign.domestic.cooperation[city+':'+direction];
 const finished=completedDay!==null;
 // A construction setback adds work. Show it as unfinished, never as negative progress.
 const progress=finished?first:a?.action?Math.max(0,first-a.action.remaining):0;
 const study=c.domestic.techs.length*100+(c.domestic.research?.progress||0);
 validateCampaign(JSON.parse(serializeCampaign(s)));
 return {opening,started:!!a,progress:round(progress),finished,completedDay,study:round(study),cost,netGold:c.gold-initial,grain:c.grain,manpower:c.manpower,
  joint:!!cooperation?.success,extra:cooperation?.actual||0,hunger,arrears,total};
}
const rows=[];
for(const seed of seeds){
 const s=small?newCampaign(seed,'warlords-194','force-24'):newCampaign(seed,'guandu-200','cao');
 // The two-person case compares identical military priorities. With no
 // priority override, the ordinary opening covers commerce and agriculture.
 if(small)assert.equal(setDomesticPriority(s,['military',...domesticPriority(s).filter(d=>d!=='military')]),null);
 setDomesticAutoApprove(s,true);
 assert.ok(fillFactionAppointments(s).count>0);
 const snapshot=serializeCampaign(s);
 const group=modes.map(mode=>({mode,seed,...measure(snapshot,mode)}));
 assert.ok(new Set(group.filter(v=>v.started).map(v=>v.cost)).size<=1);
 rows.push(...group);
 console.log(JSON.stringify(group));
}
for(const mode of modes){
 const group=rows.filter(r=>r.mode===mode);
 const sum=key=>group.reduce((n,r)=>n+Number(r[key]),0);
 console.log(JSON.stringify({mode,samples:group.length,started:sum('started'),triggered:sum('joint'),finished:sum('finished'),
  byDayFive:group.filter(r=>r.finished&&r.completedDay<=5).length,
  average:Object.fromEntries(['progress','study','netGold','grain','manpower'].map(k=>[k,round(sum(k)/group.length)])),
  cityDays:sum('total'),hungry:sum('hunger'),arrears:sum('arrears')}));
}
