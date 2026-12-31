// Read-only comparison of observer saves against independent scenario openings.
// --source points at the same frozen source as the observer, --out at its report.
// Stdout is Markdown by default. Use --json for the complete per-ID comparison.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {observationDays,observationOpening,scenarios,tracked,watchPairs as pairs} from './audit-historical-arc.mjs';
import {historicalArcView} from './historical-arc-view.mjs';
import {historicalEvents} from './historical-events.mjs';

// Keep unrelated namesakes apart. A conquered realm is not a successor.
const person=id=>typeof id==='number'?'person-'+id:id;
const houses=new Map();
for(const [name,...ids] of [
 ['曹氏','cao',348,329,350,330],['袁绍家','shao',21,14,18],['刘备家',636,630],
 ['孙氏',366,371,368,363],['益州刘氏',615,625],['辽东公孙氏',183,180,179,178],['马氏',518,516]
])for(const id of ids)houses.set(person(id),name);
export const historicalHouse=id=>houses.get(id)??id;

// Former retainers awaiting succession have a faction, but no reigning lord.
// Keep them distinct from neutral cities, absent officers and one another.
export function observedLord(s,faction,factionLord,catalogue,names){
 if(faction==='neutral')return faction;
 const id=factionLord(s,faction);
 if(id!==null||s.campaign.court?.rulers?.[faction]!==null)return id;
 const former=s.campaign.court.losses[faction].id;
 const key='vacant:'+faction;
 names.set(key,(catalogue[former]?.name??faction)+'旧部（君主待立）');
 return key;
}

// A static match at the later date need not be a change in this period.
// Compare both endpoints by identity. Intermediate owners remain possible.
export function compareTransfers(previous,current){
 const before=new Map(previous.map(r=>[r.id,r]));
 const totals={both:0,end:0,total:0};
 for(const row of current){
  const old=before.get(row.id);
  if(row.group!=='change'||!old||old.lord==='neutral'||row.lord==='neutral')continue;
  totals.total++;
  if(!row.match)continue;
  totals.end++;
  if(old.match)totals.both++;
 }
 return totals;
}

export async function compareHistoricalArc(argv){
 const {values:args}=parseArgs({args:argv,options:{source:{type:'string'},out:{type:'string'},json:{type:'boolean'},html:{type:'boolean'}}});
 assert.ok(args.out,'请用 --out 指定已有观战报告目录');
 assert.ok(!(args.json&&args.html),'只可选择一种输出格式');
 const source=resolve(args.source||'.'),out=resolve(args.out);
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {fingerprint,readJSON,sha}=await load('scripts/ai-validation/storage');
 const report=await readJSON(join(out,'report.json'));

 const {scenario:opening,startDay}=observationOpening(report.start,report.scenario);
 assert.ok(report.version===1&&opening===report.scenario&&(report.startDay??1)===startDay,'报告格式或起点无效');
 const offset=startDay-1;
 assert.equal((await fingerprint(source)).hash,report.sourceHash,'请指定生成此报告的冻结源码');
 const {newCampaign,validateCampaign}=await load('strategic-campaign');
 const {servingPeople}=await load('serving-people');
 const {isMainCity}=await load('city-classification');
 const {factionLord}=await load('faction-lord');
 const {OFFICER_BY_ID,withOfficerLibrary}=await load('officer-catalog');

 const house=historicalHouse;
 const keyOfficers=new Set(tracked);
 const status={FREE:'在野',CAPTIVE:'被俘',NOT_DEBUTED:'待登场',DEAD:'已故',EXCLUDED:'未登场'};
 const names=new Map([['neutral','中立']]);
 function roster(s){
  return withOfficerLibrary(s.officerLibrary,()=>{
   const lord=f=>observedLord(s,f,factionLord,OFFICER_BY_ID,names);
   const sites=new Map(s.cities.map(c=>[c.id,lord(c.owner)]));
   const officers=new Map([...servingPeople(s)].map(([id,o])=>[id,lord(o.faction)]));
   for(const id of [...sites.values(),...officers.values(),...officers.keys()]){
    if(names.has(id))continue;
    assert.ok(id&&OFFICER_BY_ID[id],'未能识别主君或武将');
    names.set(id,OFFICER_BY_ID[id].name);
   }
   const absent=new Map(s.campaign.domestic.people.map(p=>[p.id,status[p.status]??p.status]));
   return {sites,officers,absent};
  });
 }
 const label=id=>names.get(id)??id;
 const familyName=id=>houses.get(id)??label(id);
 const tally=(rows,strict=false)=>({hit:rows.filter(r=>strict?r.lord===r.actual:r.match).length,total:rows.length});
 const ratio=m=>m.total?m.hit+'/'+m.total:'—';
 function compare(expected,observed,previous,places,absent){
  return [...expected].map(([id,lord])=>{
   const actual=observed.get(id)??null;
   const old=previous?.get(id);
   const group=!previous?'opening':!old?'new':house(lord)===house(old)?'retain':'change';
   return {id,name:places?.get(id)??label(id),lord,expected:label(lord),actual,
    expectedHouse:familyName(lord),observedHouse:actual?familyName(actual):null,
    observed:actual?label(actual):absent?.get(id)??'未在仕',group,match:house(lord)===house(actual)};
  });
 }
 function summarize(rows){
  const group=k=>tally(rows.filter(r=>r.group===k));
  return {strict:tally(rows,true),family:tally(rows),retained:group('retain'),changed:group('change'),added:group('new')};
 }
 const years=[],evidence=new Map();
 const remember=(key,s)=>evidence.set(key,{cities:s.cities.map(({id,name,owner})=>({id,name,owner})),
  campaign:{day:s.campaign.day,diplomacy:{contracts:s.campaign.diplomacy.contracts}}});

 const battles=report.battles.filter(b=>pairs.includes(b.pair));
 assert.equal(new Set(battles.map(b=>b.id)).size,battles.length,'重复记录交战');
 const date=day=>{
  const n=day-1;
  return (report.start+Math.floor(n/360))+'年'+(Math.floor(n%360/30)+1)+'月'+(n%30+1)+'日';
 };
 let previous=null,priorDay=offset,map;
 // A supplemental start has its own opening reference. Keep the later
 // January checkpoints of the regular timeline without changing that list.
 for(const [y,scenario] of Object.entries({...scenarios,[report.start]:opening})){
  const year=Number(y),elapsed=observationDays(report.start,startDay,year);
  if(elapsed<0||elapsed>report.elapsed)continue;
  const save=report.saves.find(r=>r.elapsed===elapsed);
  const snap=report.snapshots.find(r=>r.elapsed===elapsed);
  assert.ok(snap,'年份快照缺失');
  assert.equal(save?.file,year+'.json','年份存档路径不符');
  const bytes=await readFile(join(out,save.file));
  assert.equal(sha(bytes),save.sha256,'年份存档校验失败');
  const s=validateCampaign(JSON.parse(bytes));
  assert.ok(s.seed===report.seed&&s.campaign.allAI&&s.campaign.day===elapsed+startDay&&s.campaign.scenarioId===report.scenario,'年份存档与观战进度不符');
  const current=roster(s);
  remember(year,s);
  map??=s.cities;
  const towns=new Map(s.cities.map(c=>[c.id,c.name]));
  const ref=roster(newCampaign(report.seed,scenario,undefined,{allAI:true}));
  assert.deepEqual(new Set(current.sites.keys()),new Set(ref.sites.keys()),'城府名单不一致');
  const sites=compare(ref.sites,current.sites,previous?.sites,towns);
  const main=new Set(s.cities.filter(isMainCity).map(c=>c.id));
  for(const site of sites)site.main=main.has(site.id);
  const officers=compare(ref.officers,current.officers,previous?.officers,null,current.absent);
  const factions=[];
  const owners=new Set([...ref.sites.values(),...current.sites.values(),...current.officers.values()].map(house));
  for(const owner of owners){
   const held=rows=>[...rows.values()].filter(id=>house(id)===owner).length;
   const target=rows=>rows.filter(r=>house(r.lord)===owner);
   const land=target(sites),people=target(officers);
   factions.push({name:familyName(owner),cities:held(current.sites),sites:tally(land),serving:held(current.officers),
    officers:tally(people),missing:land.filter(r=>!r.match).map(r=>r.name+'（'+r.observed+'）'),
    misplaced:people.filter(r=>!r.match&&keyOfficers.has(r.id)).map(r=>r.name+'（'+r.observed+'）')});
  }
  const lastDay=elapsed+offset;
  const fights=battles.filter(b=>b.day>priorDay&&b.day<=lastDay);
  const clashes=Object.fromEntries(pairs.map(k=>[k,fights.filter(b=>b.pair===k).length]));
  for(const k of pairs)assert.equal(snap.clashes[k],battles.filter(b=>b.pair===k&&b.day<=lastDay).length,'交战记录不匹配');
  const prior=years.at(-1);
  const transfers=prior?{from:prior.year,land:compareTransfers(prior.sites,sites),people:compareTransfers(prior.officers,officers)}:null;
  years.push({year,scenario,elapsed,sha256:save.sha256,transfers,cities:summarize(sites),personnel:summarize(officers),
   clashes,factions,sites,officers});
  previous=ref;priorDay=lastDay;
 }
 assert.ok(years.length,'尚无可用的整年存档');
 // An observation ending between scenarios can also witness a pact.
 const tail=report.saves.at(-1);
 if(tail&&!tail.file&&tail.elapsed===report.elapsed){
  const latest=await readJSON(join(out,'latest.json'));
  assert.equal(sha(JSON.stringify(latest.save)),tail.sha256,'期末存档校验失败');
  const s=validateCampaign(latest.save);
  assert.ok(s.seed===report.seed&&s.campaign.allAI&&s.campaign.scenarioId===report.scenario&&s.campaign.day===tail.elapsed+startDay);
  remember(date(tail.elapsed+startDay),s);
 }
 const events=historicalEvents(report,evidence);
 function markdown(){
  const lines=['# 编年观战对照','',
   '种子 '+report.seed+'，从 '+date(startDay)+' 推进 '+report.elapsed+' 天。只比较已保存的编年节点。','',
   '同主按君主本人核对。同家合并曹氏、袁绍父子、刘备父子、孙氏、益州刘氏、辽东公孙氏和马氏。中立城也计入版图。','',
   '保留与易主按照相邻两期剧本的同家归属分组，分子是本次观战在该节点与目标一致的数量。新仕指上一期剧本未在仕、本期在仕的人物。转仕指两期均在仕且主家有变。','',
   '| 年份 | 城府同主 | 城府同家 | 应保留 | 应易主 | 在仕同主 | 在仕同家 | 新仕 | 转仕 | 曹袁交战 | 曹孙交战 | 曹刘交战 |',
   '|---|---|---|---|---|---|---|---|---|---|---|---|'];
  const row=cells=>lines.push('| '+cells.join(' | ')+' |');
  for(const {year,cities:c,personnel:p,clashes} of years){
   row([year,...[c.strict,c.family,c.retained,c.changed,p.strict,p.family,p.added,p.changed].map(ratio),...pairs.map(k=>clashes[k])]);
  }
  lines.push('','交战按上一节点至本节点实际新开的战斗场次计算。曹袁、曹孙、曹刘分别统计曹操与袁绍、孙坚或孙策或孙权、刘备的交战。开局行只核对输入。');
  if(report.rulerChanges?.length){
   lines.push('','## 主君更替','','日期为首次观测到更替的清晨。交战及战果按开战日初的主君标记。','');
   for(const r of report.rulerChanges)lines.push('- '+date(r.day)+'　'+r.previous+' → '+r.name);
  }

  lines.push('','## 重要事件','');
  for(const e of events)lines.push('- '+e.name+'（'+e.status+'）　'+e.detail);
  if(years.length>1){
   lines.push('','## 两期归属变化','','只看相邻两期剧本都归属某主家且换过主家的城府和武将，排除中立城和新仕。两端均合要求本局前后两次快照分别符合各自剧本，期间可能有其他主家经手。','',
    '| 时段 | 易主城府 | 期末符合 | 两端均合 | 转仕武将 | 期末符合 | 两端均合 |','|---|---|---|---|---|---|---|');
   for(const {year,transfers:{from,land,people}} of years.slice(1)){
    row([from+'–'+year,land.total,land.end,land.both,people.total,people.end,people.both]);
   }
  }
  for(const {year,factions} of years){
   lines.push('','## '+year+' 年','','| 主家 | 实有城府 | 目标城府命中 | 实际在仕 | 目标在仕命中 | 未得城府（实主） | 重点人物偏离（实主或状态） |',
    '|---|---|---|---|---|---|---|');
   for(const f of factions)row([f.name,f.cities,ratio(f.sites),f.serving,ratio(f.officers),f.missing.join('、')||'—',f.misplaced.join('、')||'—']);
  }
  lines.push('','## 交战记录','','统计至第 '+report.elapsed+' 天，包含最近节点后已经接敌的战斗。','',
   '| 对阵 | 开战日 | 战场 | 攻方 | 胜方 |','|---|---|---|---|---|');
  for(const b of battles)row([b.pair,date(b.day),b.name??'未记录',b.attacker??'未记录',
   !b.end?'交战中':b.winner===null?'无胜方':b.winner??'未记录']);
  if(!battles.length)row(['尚无记录','—','—','—','—']);
  return lines.join('\n');
 }
 const {sourceHash,start,seed,elapsed}=report;
 const result={sourceHash,start,startDay,seed,elapsed,years,battles,events,rulerChanges:report.rulerChanges??[]};
 if(args.html)return historicalArcView(result,report,map);
 return args.json?JSON.stringify(result,null,2):markdown();
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(await compareHistoricalArc(process.argv.slice(2)));
