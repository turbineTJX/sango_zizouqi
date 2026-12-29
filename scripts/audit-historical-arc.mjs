// One continuous observer campaign. Later scenarios are selectable starting
// positions only. They are never used to populate or correct a running game.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {coalitionObserver} from './coalition-observer.mjs';

export const scenarios=Object.freeze({
 184:'yellow-184',190:'coalition-190',194:'warlords-194',197:'wan-197',200:'guandu-200',208:'red-cliffs-208',
 211:'tong-211',215:'jing-215',219:'hanzhong-219',222:'yiling-222',225:'nanzhong-225',228:'qishan-228',
 234:'wuzhang-234',249:'gaoping-249',263:'jiange-263'
});
export const watchPairs=Object.freeze(['曹袁','曹孙','曹刘']);
// Additional playable openings are independent observations. Never insert
// them into the fixed comparison sequence or replace January 208.
const supplemental=Object.freeze({207:'liucheng-207',208:'changban-208'});
export function observationOpening(start,opening){
 const scenario=opening??scenarios[start]??supplemental[start];
 assert.ok(Number.isInteger(start)&&scenario&&(scenario===scenarios[start]||scenario===supplemental[start]),'观战起点与剧本不符');
 return {scenario,startDay:scenario==='changban-208'?271:1};
}
// A later year denotes its January checkpoint. In the opening year,
// count from the actual opening so --through=208 can inspect either start.
export function observationDays(start,startDay,through,extra=0){
 return (through-start)*360+extra-(through===start?0:startDay-1);
}
export const tracked=Object.freeze(['cao','shao','jia','chu','dun','yuanxia','yu','liao','he','tian','ju','yan','wen',
 ...[17,61,99,117,121,123,146,164,186,246,255,290,291,294,342,366,368,371,390,396,416,420,433,447,462,467,472,494,558,599,625,636,637,661,662,668].map(n=>'person-'+n)]);

export function dailyObserver(s,report,factionLord,name){
 const owners=new Map(s.cities.map(c=>[c.id,c.owner]));
 const neutral='neutral';
 const leader=f=>f===neutral?null:factionLord(s,f);
 const labelFor=(f,id)=>f===neutral?'中立':id===null?'君主待立':name(id);
 const label=f=>labelFor(f,leader(f));
 const watched={cao:'曹',shao:'袁','person-636':'刘','person-366':'孙','person-371':'孙','person-368':'孙'};
 // Read the ruler at daybreak, before any casualties are resolved. A resumed
 // checkpoint already describes that morning. A vacancy is an explicit null.
 const morning=new Map([...new Set(owners.values())].map(f=>[f,leader(f)]));
 const prior=f=>morning.has(f)?morning.get(f):leader(f);
 const fights=new Map(report.battles.map(b=>[b.id,b]));
 const inspectCoalitions=coalitionObserver(s,report,prior,name);

 function inspectDay(){
  const day=(report.startDay??1)-1+report.elapsed;
  inspectCoalitions();
  for(const c of s.cities){
   const old=owners.get(c.id);
   if(old===c.owner)continue;
   report.changes.push({day,city:c.name,from:old,to:c.owner,previous:labelFor(old,prior(old)),owner:label(c.owner)});
   owners.set(c.id,c.owner);
  }
  // Record encounters before archival. Use both real combat sides, never
  // declarations of war, planned targets, or an undefended occupation.
  for(const b of s.campaign.battles){
   if(b.banditCampId||b.settled&&b.endedDay!==day)continue;
   let row=fights.get(b.id);
   if(!row){
    if(b.startedDay!==day)continue;
    const sides=b.battle.sides.map(x=>x.faction),lordIds=sides.map(prior);
    const families=lordIds.map(id=>watched[id]);
    const pair=watchPairs.find(k=>families.includes(k[0])&&families.includes(k[1]));
    if(!pair)continue;
    const lords=lordIds.map(name);
    row={id:b.id,pair,name:b.name,kind:b.kind,day:b.startedDay,sides,lordIds,lords,attacker:lords[b.attackSide]};
    fights.set(b.id,row);report.battles.push(row);
   }
   if(b.settled)Object.assign(row,{end:b.endedDay,winner:b.report.winner===null?null:row.lords[b.report.winner],reason:b.report.reason});
  }
  // Ruler changes never create fictitious city transfers. The new ruler is
  // witnessed at the next morning, not necessarily at an exact in-day instant.
  for(const faction of new Set(owners.values())){
   const lord=leader(faction),old=morning.get(faction);
   if(morning.has(faction)&&lord!==old){
    (report.rulerChanges??=[]).push({day:day+1,faction,previousId:old,previous:labelFor(faction,old),lord,name:labelFor(faction,lord)});
   }
   morning.set(faction,lord);
  }
 }
 return {owners,leader,label,inspectDay};
}

export async function auditHistoricalArc(argv,log=console.log){
 const {values:args}=parseArgs({args:argv,options:{
  source:{type:'string'},out:{type:'string'},seed:{type:'string'},start:{type:'string'},opening:{type:'string'},
  through:{type:'string'},extra:{type:'string'},days:{type:'string'},resume:{type:'boolean'}
 }});
 const source=resolve(args.source||'.');
 const load=file=>import(pathToFileURL(join(source,file+'.mjs')));
 const {fingerprint,atomic,writeJSON,readJSON,sha,exists}=await load('scripts/ai-validation/storage');
 const out=resolve(args.out||'.local/arc-'+(args.opening||args.start||190)+'-'+(args.seed||417));
 const latest=join(out,'latest.json'),reportPath=join(out,'report.json');
 if(!args.resume)assert.ok(!await exists(latest)&&!await exists(reportPath),'已有报告，请另选 --out 或加 --resume');
 const checkpoint=args.resume?await readJSON(latest):null;
 const seed=Number(args.seed??checkpoint?.report.seed??417),start=Number(args.start??checkpoint?.report.start??190);
 const {scenario,startDay}=observationOpening(start,args.opening??checkpoint?.report.scenario);
 const through=Number(args.through??Math.max(start,208)),extra=Number(args.extra??0),offset=startDay-1;
 const days=Number(args.days??observationDays(start,startDay,through,extra));
 assert.ok(scenario&&Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff,'起点或种子无效');
 assert.ok(args.days===undefined||(args.through===undefined&&args.extra===undefined),'--days 为自开局起的总天数，不能同时指定 --through 或 --extra');
 assert.ok(Number.isInteger(through)&&through>=start&&Number.isInteger(extra)&&extra>=0&&extra<360&&Number.isSafeInteger(days)&&days>=0,'年份、追加天数或总天数无效');
 const sourceHash=(await fingerprint(source)).hash;
 const {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign}=await load('strategic-campaign');
 const {isMainCity}=await load('city-classification');
 const {servingPeople}=await load('serving-people');
 const {factionLord}=await load('faction-lord');
 const {OFFICER_BY_ID,activateOfficerLibrary}=await load('officer-catalog');
 const {isAIControlled}=await load('player-faction');
 const report=checkpoint?.report??{version:1,sourceHash,seed,start,startDay,scenario,elapsed:0,snapshots:[],changes:[],battles:[],saves:[]};
 assert.equal(report.startDay??1,startDay,'起始日期与检查点不符');
 assert.ok(report.version===1&&report.sourceHash===sourceHash&&report.seed===seed&&report.start===start&&report.scenario===scenario,'源代码、剧本或种子与检查点不符');
 assert.ok(days>=report.elapsed,'目标时间早于已有进度');
 if(checkpoint){
  const last=report.saves.at(-1);
  assert.ok(last?.elapsed===report.elapsed&&last.sha256===checkpoint.sha256&&sha(JSON.stringify(checkpoint.save))===checkpoint.sha256,'检查点损坏');
 }
 const s=checkpoint?validateCampaign(checkpoint.save):newCampaign(seed,scenario,undefined,{allAI:true});
 // validateCampaign scopes its catalogue to validation. The subsequent
 // observer reads must also resolve the saved regional officer identities.
 if(checkpoint)activateOfficerLibrary(s.officerLibrary);
 assert.equal(s.campaign.day,report.elapsed+startDay);
 assert.equal(s.campaign.scenarioId,scenario);
 assert.equal(s.seed,seed);
 report.requestedDays=days;
 const important=new Set('长安 洛阳 陈留 许昌 濮阳 宛 汝南 邺 南皮 平原 蓟 小沛 下邳 寿春 庐江 建业 吴 会稽 柴桑 江夏 新野 襄阳 江陵 长沙 汉中 成都 谯 中山 武昌 武陵 桂阳 零陵'.split(' '));
 const date=n=>[start+Math.floor(n/360),1+Math.floor(n%360/30),1+n%30].join('-');
 const began=Date.now();
 const neutral='neutral',name=id=>OFFICER_BY_ID[id]?.name??id;
 const {owners,leader,label,inspectDay}=dailyObserver(s,report,factionLord,name);

 function summarize(){
  const active=servingPeople(s),other=new Map(s.campaign.domestic.people.map(p=>[p.id,p]));
  const factions=[];
  for(const id of new Set(owners.values())){
   const sites=s.cities.filter(c=>c.owner===id),officers=[...active.values()].filter(o=>o.faction===id);
   if(id!==neutral)assert.ok(isAIControlled(s,id));
   factions.push({id,lord:leader(id),name:label(id),main:sites.filter(isMainCity).length,sites:sites.length,
    officers:officers.length,troops:officers.reduce((n,o)=>n+o.unit.troops,0)});
  }
  factions.sort((a,b)=>b.main-a.main||b.sites-a.sites);
  const cities=Object.fromEntries(s.cities.filter(c=>important.has(c.name)).map(c=>[c.name,label(c.owner)]));
  const people=Object.fromEntries(tracked.map(id=>{
   const o=active.get(id),p=other.get(id);
   return [name(id),o?label(o.faction):p?.status??'UNKNOWN'];
  }));
  const clashes=Object.fromEntries(watchPairs.map(k=>[k,report.battles.filter(b=>b.pair===k).length]));
  return {elapsed:report.elapsed,date:date(offset+report.elapsed),factions,cities,people,clashes,changes:report.changes.length};
 }

 async function record(){
  const n=report.elapsed,year=n?start+(offset+n)/360:start,milestone=!n||Object.hasOwn(scenarios,year);
  const finish=s.finished||n===days;
  const summary=summarize();
  if(report.snapshots.at(-1)?.elapsed!==n)report.snapshots.push(summary);
  report.finished=s.finished||null;
  log(summary.date,'推进',n,'天，耗时',Math.round((Date.now()-began)/1000),'秒，易主',summary.changes,
   '次，交战',JSON.stringify(summary.clashes),'主城/城府',summary.factions.filter(f=>f.id!==neutral).map(f=>f.name+f.main+'/'+f.sites).join(' '));
  if(!n||(offset+n)%360===0||finish){
   const bytes=serializeCampaign(s),sha256=sha(bytes);
   const restored=validateCampaign(JSON.parse(bytes));
   assert.ok(serializeCampaign(restored)===bytes,'存档往返不一致');
   const replay=!!((milestone||finish)&&!s.finished);
   if(replay){
    const direct=structuredClone(s);
    advanceCampaignDay(direct);advanceCampaignDay(restored);
    assert.equal(direct.campaign.day,n+startDay+1);
    assert.ok(serializeCampaign(direct)===serializeCampaign(restored),'存读后下一日不一致');
   }
   if(milestone||finish)assert.equal((await fingerprint(source)).hash,sourceHash,'观测期间源码变化');
   const save={elapsed:n,sha256,replayedDays:replay?1:0};
   if(milestone){
    save.file=year+'.json';
    await atomic(join(out,save.file),bytes);
    await writeJSON(join(out,year+'-summary.json'),{sourceHash,seed,scenario,...summary});
   }
   if(report.saves.at(-1)?.elapsed!==n)report.saves.push(save);
   // Keep history, metadata and save in the same atomic replacement so a
   // stopped run cannot pair last year's world with this year's observations.
   await atomic(latest,'{"report":'+JSON.stringify(report)+',"sha256":"'+sha256+'","save":'+bytes+'}');
  }
  await writeJSON(reportPath,report);
 }

 try{
  assert.ok(s.campaign.allAI&&s.campaign.domestic.incidents.enabled);
  if(!checkpoint||report.elapsed===days||s.finished)await record();
  while(report.elapsed<days&&!s.finished){
   advanceCampaignDay(s);
   assert.equal(s.campaign.day,report.elapsed+startDay+1,'全 AI 未能推进一天');
   report.elapsed++;inspectDay();
   if((offset+report.elapsed)%180===0||report.elapsed===days||s.finished)await record();
  }
  log('完成',report.elapsed,'天',report.finished||'未结束',reportPath);
  return report;
 }catch(error){
  await writeJSON(join(out,'failure.json'),{sourceHash,seed,scenario,elapsed:report.elapsed,day:s.campaign.day,error:error.stack});
  await atomic(join(out,'failure-save.json'),serializeCampaign(s));
  throw error;
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await auditHistoricalArc(process.argv.slice(2));
