// node scripts/check-store-headroom.mjs [audit directory] [--report-only]
// Counts physical inventory. Nominal yield and uncollected production are
// still evaluated separately by check-domestic-development.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const dir=process.argv[2]||'work/domestic-development',report=process.argv.includes('--report-only');
const runs=[['guandu-200',643],['warlords-194',417],['red-cliffs-208',1709]];
const annual=[];
const table=[];
const pct=(n,total)=>(100*n/total).toFixed(2)+'%';
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
function row(label,days){
 const turns=days.filter(r=>r.d%10===0),total=sum(turns,r=>r.cities);
 const item={label,total};
 for(const key of ['grain','manpower']){
  const count=sum(turns,r=>r[key].full),near=sum(turns,r=>r[key].near);
  const first=turns.filter(r=>r.d<=90);
  const peak=first.length?Math.max(...first.map(r=>r[key].full/r.cities)):null;
  item[key]=pct(count,total);
  item[key+'95']=pct(near,total);
  item[key+'Peak90']=peak===null?'-':pct(peak,1);
  item[key+'Daily']=pct(sum(days,r=>r[key].full),sum(days,r=>r.cities));
  if(!report&&first.length&&(peak>.05||count>total*.1))process.exitCode=1;
 }
 table.push(item);
}
for(const [name,seed,days=360] of [...runs,['coalition-190',1709,60]]){
 const data=JSON.parse(readFileSync(resolve(dir,name+'-'+seed+'.json'),'utf8'));
 assert.deepEqual([data.name,data.seed,data.through,data.checked,data.stores.length],[name,seed,days,true,days+1]);
 for(const [d,r] of data.stores.entries()){
  assert.ok(r.d===d&&r.cities>0);
  for(const key of ['grain','manpower']){
   assert.ok(r[key].full>=0&&r[key].near>=r[key].full&&r[key].near<=r.cities);
   if(d%10===0)assert.equal(new Set(r[key].ids).size,r[key].full);
   if(!d&&!report)assert.equal(r[key].full,0);
  }
 }
 const sample=data.stores.slice(1);
 row(name,sample);
 if(days===360)annual.push(...sample);
}
row('前90天',annual.filter(r=>r.d<=90));
row('全年',annual);
row('末月',annual.filter(r=>r.d>330));
console.table(table);
