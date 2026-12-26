// Summarize only complete audit-domestic-development runs. All thresholds
// and inputs are listed in docs/当前版本验收与体验目标.md before playtesting.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {TECHS} from '../city-technology.mjs';

const directory=process.argv[2]||'work/domestic-development';
function read(name,seed,days){
 const r=JSON.parse(readFileSync(resolve(directory,name+'-'+seed+'.json'),'utf8'));
 assert.deepEqual([r.name,r.seed,r.through,r.checked],[name,seed,days,true]);
 return r;
}
const checks=[];
function check(goal,pass,actual){
 checks.push({goal,pass,actual});
 if(!pass)process.exitCode=1;
}
const sum=(list,fn)=>list.reduce((n,x)=>n+fn(x),0);
const count=(list,fn)=>list.filter(fn).length;
const percent=(part,whole)=>100*part/whole;
for(const mode of ['opening','balanced']){
 const {cities}=read(mode,417,1),both=count(cities,c=>c.working===2);
 check(mode,cities.length===125&&both>=100,both+'/'+cities.length);
}
const campaigns=[read('guandu-200',643,360),read('warlords-194',417,360),read('red-cliffs-208',1709,360)];
const guard=read('coalition-190',1709,60);
const output=Object.fromEntries([...campaigns,guard].map(r=>[r.name,r.summary]));
const turns=campaigns.flatMap(r=>r.turns);
const early=campaigns.flatMap(r=>r.projects.filter(p=>p.building&&p.day<=180));
const farms=count(early,p=>p.building==='farm'||p.building==='granary');
const shops=count(early,p=>p.building==='workshop');
check('前半年农田和粮仓占比',farms*2<early.length,farms+'/'+early.length);
check('前半年工坊',shops>=12,shops);
const techs=campaigns.flatMap(r=>r.projects.filter(p=>p.tier===2));
const unlocks=count(techs,p=>TECHS[p.tech].unlocks.length>0);
check('进阶科技',techs.length>=6&&count(campaigns,r=>r.summary.advanced.length>0)>=2&&unlocks>0,techs.length+'（解锁 '+unlocks+'）');
const ratio=(key,credit,list)=>percent(sum(list,r=>r[key]-r[credit]),sum(list,r=>r[key]));
const loss=rows=>[ratio('grain','received',rows),ratio('reserve','recruited',rows)];
const [grain,reserve]=loss(turns);
// The original gate measures all uncredited harvest. Since field damage
// reduces receipts, also report the narrower capacity-only figure.
const risks=campaigns.flatMap(r=>r.incidents.losses);
const capacityLoss=from=>{
 const group=turns.filter(t=>t.d>=from);
 const damage=sum(risks.filter(x=>x.kind==='disaster'&&x.d>=from),x=>x.loss);
 return percent(sum(group,t=>t.grain-t.received)-damage,sum(group,t=>t.grain));
};
const eventSummary={
 checks:sum(campaigns,r=>r.incidents.checks),passed:sum(campaigns,r=>r.incidents.passed),
 stories:sum(campaigns,r=>r.incidents.stories.length),resolved:risks.length,protected:count(risks,x=>x.prevented>0),
 grainSaved:sum(risks,x=>x.prevented),fieldLoss:sum(risks.filter(x=>x.kind==='disaster'),x=>x.loss),
 storageLoss:sum(risks.filter(x=>x.kind==='mold'),x=>x.loss),capacityLoss:capacityLoss(1),last30CapacityLoss:capacityLoss(331)
};
check('粮食少收',grain<45,grain.toFixed(2)+'%');
check('预备兵少收',reserve<28.6,reserve.toFixed(2)+'%');
const troops=sum(campaigns,r=>r.turns.at(-1).troops),wars=sum(campaigns,r=>r.summary.battles);
check('末日现役',troops>=(1152463+1052807+1253261)*.9,troops);
check('诸侯交战',wars>=26*.7,wars);
for(const r of [...campaigns,guard]){
 const history=new Map(),repeated=[];
 for(const b of r.battles.filter(x=>x.city&&x.kind==='siege')){
  const previous=history.get(b.city);
  if(previous)repeated.push({city:b.name,gap:b.d-previous.d,previous,current:b});
  history.set(b.city,b);
 }
 output[r.name]={...r.summary,repeated,alerts:r.pressure};
}
const wu=read('wu',417,60),xu=[203,417,643,941].map(seed=>read('xuchang-six',seed,60));
const advantage=(r,k)=>r.turns.some(t=>t.manual&&t.d<=30&&t[k]>r.turns.find(b=>!b.manual&&b.d===t.d)[k]);
check('吴前期现役领先',advantage(wu,'troops'),wu.seed);
const lead=count(xu,r=>advantage(r,'market'));
check('许昌前期市场领先',lead>=3,lead+'/4');
console.table(checks);
console.log(JSON.stringify({campaigns:output,eventSummary,last30:loss(turns.filter(t=>t.d>330)),wu:wu.summary,xuchang:xu.map(r=>({seed:r.seed,comparison:r.summary}))},null,2));
if([...campaigns,guard].some(r=>r.pressure.length))console.warn('存在饥饿或欠俸，请逐项核对战事与后方供给。');
