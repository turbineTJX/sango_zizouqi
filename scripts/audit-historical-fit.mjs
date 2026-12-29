// Two experiments use the same engine and scoring rule. A reference
// opening is only used to start its own run or evaluate a saved world.
import assert from 'node:assert/strict';
import {access,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {auditHistoricalArc,scenarios} from './audit-historical-arc.mjs';
import {compareHistoricalArc} from './compare-historical-arc.mjs';

const featured=new Set(['曹氏','袁绍家','孙氏','刘备家','袁术','董卓']);
const round=n=>Math.round(n*10)/10;
const percent=n=>n==null?'未测':n+'%';

export function scoreMainCities(sites){
 const main=sites.filter(site=>site.main);
 const groups=[];
 let weighted=0,weights=0;
 for(const name of new Set(main.filter(r=>r.lord!=='neutral').map(r=>r.expectedHouse))){
  const land=main.filter(r=>r.expectedHouse===name);
  const target=land.length;
  if(target<4&&!featured.has(name))continue;
  const held=main.filter(r=>r.observedHouse===name).length;
  const missing=land.filter(r=>!r.match).map(r=>r.name);
  const hit=target-missing.length,share=100*hit/target;
  const scale=100*Math.min(held,target)/Math.max(held,target);
  const score=.6*share+.4*scale,weight=Math.sqrt(target);
  groups.push({name,held,target,hit,land:round(share),scale:round(scale),score:round(score),missing});
  weighted+=weight*score;weights+=weight;
 }
 assert.ok(weights,'剧本没有可比较的核心主家');
 groups.sort((a,b)=>b.target-a.target);
 return {value:weighted/weights,groups};
}

function timeline(start,through){
 assert.ok(scenarios[start]&&scenarios[through]&&through>start,'起止年份必须是不同的编年剧本，且终点在起点之后');
 return Object.keys(scenarios).map(Number).filter(y=>y>=start&&y<=through);
}

// The full column always uses the first campaign, even if a later opening
// is a closer match. Missing intervals never silently change a denominator.
export function historicalFit(comparisons,start,through){
 const years=timeline(start,through),sourceHash=comparisons[0]?.sourceHash;
 assert.ok(sourceHash,'需要至少一份已核对的观战记录');
 const bySeed=new Map();
 for(const arc of comparisons){
  assert.equal(arc.sourceHash,sourceHash,'不同版本的对局不能拼成一组');
  assert.ok(years.includes(arc.start),'观战起点不在评估区间内');
  const opening=arc.years.find(y=>y.year===arc.start)?.scenario;
  assert.ok((arc.startDay??1)===1&&(!opening||opening===scenarios[arc.start]),'补充开局仅供独立观测，不能计入编年评分');
  if(!bySeed.has(arc.seed))bySeed.set(arc.seed,new Map());
  const inputs=bySeed.get(arc.seed);
  assert.ok(!inputs.has(arc.start),'同一种子同一开局重复');
  inputs.set(arc.start,arc);
 }
 const runs=[];
 for(const [seed,inputs] of bySeed){
  const score=(from,to)=>{
   const node=inputs.get(from)?.years.find(y=>y.year===to);
   return node?scoreMainCities(node.sites):null;
  };
  const rows=years.slice(1).map((year,i)=>{
   const from=years[i],step=score(from,year);
   return {from,year,step,full:from===start?step:score(start,year)};
  });
  const step=rows.every(r=>r.step)?round(rows.reduce((n,r)=>n+r.step.value,0)/rows.length):null;
  for(const r of rows)for(const s of new Set([r.step,r.full]))if(s)s.value=round(s.value);
  const full=rows.at(-1).full?.value??null;
  const origins=[...inputs.values()].sort((a,b)=>a.start-b.start).map(arc=>({
   start:arc.start,through:arc.start+Math.floor(arc.elapsed/360),elapsed:arc.elapsed,events:arc.events,seed,checkpoints:arc.years
   .filter(y=>y.year<=through).map(y=>({year:y.year,sha256:y.sha256}))}));
  runs.push({seed,step,full,rows,origins});
 }
 return {start,through,years,sourceHash,runs};
}

function markdown(report){
 const lines=['# 三国编年符合率','',
  '步进每段从前一剧本开局，取各段平均。完整从首个剧本一盘推到终点，中间分数只展示走势。首段共用一次实测，未测项不算零分。','',
  '目标剧本有至少四座主城的主家，加上仍有主城的曹氏、袁绍家、孙氏、刘备家、袁术、董卓。只算主城，同家传承合并。武将、府与中立目标不计分。','',
  '每家六成看拿到多少目标主城，四成看实有和目标主城数的较小值与较大值之比。各家按目标主城数的平方根加权。',''];
 for(const {seed,step,full,rows,origins} of report.runs){
  lines.push('## 种子 '+seed,'','步进符合率 '+percent(step)+'　完整符合率 '+percent(full),'',
   '| 目标 | 步进起点 | 步进符合率 | 完整起点 | 完整符合率 |','|---|---|---|---|---|');
  for(const r of rows)lines.push('| '+[r.year,r.from,percent(r.step?.value),report.start,percent(r.full?.value)].join(' | ')+' |');
  lines.push('');
  for(const origin of origins){
   lines.push('### '+origin.start+' 年开局，观测 '+origin.elapsed+' 天','');
   for(const e of origin.events)lines.push('- '+e.name+'（'+e.status+'）　'+e.detail);
   lines.push('');
  }
 }
 return lines.join('\n');
}

export async function auditHistoricalFit(argv){
 const {values:v}=parseArgs({args:argv,options:{start:{type:'string'},through:{type:'string'},seed:{type:'string'},
  out:{type:'string'},source:{type:'string'},input:{type:'string',multiple:true},resume:{type:'boolean'},extra:{type:'string'}}});
 const start=Number(v.start??190),through=Number(v.through??208),years=timeline(start,through);
 const source=resolve(v.source||'.'),out=resolve(v.out||'.local/historical-fit');
 const inputs=v.input??[];
 const extra=Number(v.extra??0);
 assert.ok(Number.isInteger(extra)&&extra>=0&&extra<360,'追加观测天数须在 0 至 359 之间');
 assert.ok(!v.input||!v.resume&&!v.seed&&!v.extra,'读取现有报告时由输入推断种子，不能同时续行或追加天数');
 await mkdir(out,{recursive:true});
 if(!v.input){
  const seeds=(v.seed||'417').split(',').map(Number);
  assert.ok(new Set(seeds).size===seeds.length&&seeds.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff),'种子无效或重复');
  // Optional follow-up from the final opening only supplies event evidence.
  for(const seed of seeds)for(const [i,year] of (extra?years:years.slice(0,-1)).entries()){
   const directory=join(out,seed+'-'+year),end=i===0||year===through?through:years[i+1];
   const resume=v.resume&&await access(join(directory,'latest.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
   await auditHistoricalArc(['--source='+source,'--out='+directory,'--start='+year,'--seed='+seed,'--through='+end,
    '--extra='+(year===through?extra:0),...(resume?['--resume']:[])]);
   inputs.push(directory);
  }
 }
 const comparisons=[];
 for(const input of inputs)comparisons.push(JSON.parse(await compareHistoricalArc(['--source='+source,'--out='+input,'--json'])));
 const result=historicalFit(comparisons,start,through);
 const {historicalFitView}=await import('./historical-fit-view.mjs');
 const table=markdown(result);
 await writeFile(join(out,'fit.json'),JSON.stringify(result,null,2)+'\n');
 await writeFile(join(out,'fit.md'),table);
 await writeFile(join(out,'fit.html'),historicalFitView(result));
 console.log(table,join(out,'fit.html'));
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await auditHistoricalFit(process.argv.slice(2));
