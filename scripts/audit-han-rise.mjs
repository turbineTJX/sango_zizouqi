// A spectator's record of one unmodified campaign. No policy score or pass
// threshold is inferred from a historical resemblance or a particular winner.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {advanceCampaignDay,newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {servingPeople} from '../serving-people.mjs';
import {factionLord} from '../faction-lord.mjs';
import {isMainCity} from '../city-classification.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';

const args=Object.fromEntries(process.argv.slice(2).map(arg=>{
 const m=/^--(seed|days|out)=(.+)$/.exec(arg);
 assert.ok(m,'用法 node scripts/audit-han-rise.mjs [--seed=417] [--days=90] [--out=.local/han-417]');
 return [m[1],m[2]];
}));
const seed=Number(args.seed??417),days=Number(args.days??90);
assert.ok(Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff,'种子须为 0 至 4294967295 的整数');
assert.ok(Number.isSafeInteger(days)&&days>0,'天数须为正整数');
const out=args.out&&resolve(args.out);
if(out)await mkdir(out,{recursive:true});
const scenario='yellow-184',s=newCampaign(seed,scenario,undefined,{allAI:true});
const han='force-30',yellow='force-29',neutral='neutral';
assert.ok(s.campaign.allAI&&s.campaign.domestic.incidents.enabled);
const cityName=new Map(s.cities.map(c=>[c.id,c.name]));
const name=id=>OFFICER_BY_ID[id].name;
const lord=f=>f===neutral?null:factionLord(s,f);
const label=f=>f===neutral?'中立':name(lord(f));
const important=new Set(['luoyang','town-18','chenliu','xuchang','runan','wan','ye','town-4','town-5','town-12','town-11','town-23','town-32']);

// A companion counts only if serving the named ruler's actual house. Merely
// sharing a third lord (in particular He Jin) does not qualify.
const circles={
 cao:['dun','yuanxia','person-342','person-337','person-255','person-472','jia','chu'],
 'person-636':['person-99','person-433','person-123','person-396','person-290'],
 'person-366':['person-117','person-467','person-164','person-371','person-246','person-668','person-368'],
 'person-371':['person-246','person-420','person-368'],
 shao:['yan','wen','ju','tian'],
 'person-494':['person-96','person-599','person-605','person-661']
};
const tracked=[...new Set([...Object.keys(circles),...Object.values(circles).flat(),
 'person-17','person-181','person-485','person-518','person-615','person-637',lord(han),lord(yellow)])];
const firstService={},houses=new Map(),changes=[],snapshots=[],checks=[];
const owners=new Map(s.cities.map(c=>[c.id,c.owner]));
let seen=0;
function observe(elapsed){
 const active=servingPeople(s),main=new Map(),totals=new Map();
 for(const c of s.cities){
  totals.set(c.owner,(totals.get(c.owner)||0)+1);
  if(isMainCity(c))main.set(c.owner,(main.get(c.owner)||0)+1);
  const from=owners.get(c.id);
  if(from!==c.owner){
   changes.push({day:elapsed,city:c.id,name:c.name,from,to:c.owner});
   owners.set(c.id,c.owner);
  }
 }
 for(const f of [han,yellow])if(!houses.has(f))houses.set(f,{id:f,leader:lord(f),name:label(f),kind:'opening',day:0});
 for(const h of s.campaign.revolts.foundings.slice(seen)){
  assert.equal(lord(h.id),h.leader);
  const followers=(circles[h.leader]||[]).filter(id=>active.get(id)?.faction===h.id);
  houses.set(h.id,{...h,name:name(h.leader),seat:cityName.get(h.city),followers});
 }
 seen=s.campaign.revolts.foundings.length;
 for(const h of houses.values())if(!main.has(h.id)&&h.lostLastMainDay===undefined)h.lostLastMainDay=elapsed;
 for(const id of tracked){
  const f=active.get(id)?.faction;
  if(f&&!firstService[id])firstService[id]={day:elapsed,faction:f,lord:lord(f)};
 }
 if(elapsed%90&&elapsed!==days&&!s.finished)return;
 const factions=[...totals].map(([id,cities])=>({id,name:label(id),main:main.get(id)||0,cities}));
 const cities=Object.fromEntries([...important].map(id=>[id,owners.get(id)]));
 const people=tracked.map(id=>{
  const o=active.get(id),p=o?null:s.campaign.domestic.people.find(x=>x.id===id);
  return {id,name:name(id),status:o?'SERVING':p?.status,faction:o?.faction??null,
   lord:o?lord(o.faction):null,location:o?.location??p?.cityId??null};
 });
 const circlesNow=Object.entries(circles).flatMap(([leader,ids])=>{
  const house=factions.find(f=>f.main&&lord(f.id)===leader);
  return house?[{leader,faction:house.id,followers:ids.filter(id=>active.get(id)?.faction===house.id)}]:[];
 });
 snapshots.push({elapsed,nextDay:s.campaign.day,factions,cities,people,circles:circlesNow});
 console.log('已推进',elapsed,'天（主城/城府合计）',factions.map(f=>f.name+' '+f.main+'/'+f.cities).join('，'),
  main.has(yellow)?'':'黄巾已失去全部主城');
 if(circlesNow.length)console.log('亲随',circlesNow.map(x=>name(x.leader)+'军 '+(x.followers.map(name).join('、')||'暂无')).join('，'));
}

function checkSave(elapsed){
 const bytes=serializeCampaign(s),restored=validateCampaign(JSON.parse(bytes));
 assert.ok(serializeCampaign(restored)===bytes,'存档往返不一致，第 '+elapsed+' 天');
 // Never advance the observed world beyond the requested end. At a natural
 // ending there is no next day, so only the round trip can be verified.
 if(!s.finished){
  const direct=structuredClone(s);
  advanceCampaignDay(direct);advanceCampaignDay(restored);
  assert.equal(direct.campaign.day,s.campaign.day+1);
  assert.ok(serializeCampaign(direct)===serializeCampaign(restored),'续行不一致，第 '+elapsed+' 天');
 }
 checks.push({elapsed,roundTrip:true,replayedDays:s.finished?0:1});
}

console.log('黄巾蜂起 · 全国全 AI 观测，种子',seed,'计划天数',days);
let elapsed=0;
observe(elapsed);
while(elapsed<days&&!s.finished){
 const before=s.campaign.day;
 advanceCampaignDay(s);
 assert.equal(s.campaign.day,before+1,'全 AI 未能推进一天');
 observe(++elapsed);
 if(elapsed%90===0||elapsed===days||s.finished)checkSave(elapsed);
}
const report={scenario,seed,requestedDays:days,elapsed,finished:s.finished||null,
 houses:[...houses.values()],firstService,changes,snapshots,checks};
console.log('新立',seen,'家，城府易手',changes.length,'次，校验',checks.length,'次，结局',report.finished||'未结束');
for(const h of houses.values())if(h.day)console.log(h.day+' 日',h.name,'据',h.seat,h.lostLastMainDay?h.lostLastMainDay+' 日失去最后主城':'仍有主城');
for(const c of changes)if(important.has(c.city))console.log(c.day+' 日',c.name,label(c.from)+'→'+label(c.to));
const states={NOT_DEBUTED:'未登场',FREE:'在野',CAPTIVE:'被俘',DEAD:'已故',EXCLUDED:'未收录'};
console.log('主将去向',snapshots.at(-1).people.filter(p=>Object.hasOwn(circles,p.id)).map(p=>
 p.name+'→'+(p.faction?label(p.faction):states[p.status]||p.status)+(p.location&&p.status!=='NOT_DEBUTED'?'（'+(cityName.get(p.location)||'途中')+'）':'')).join('，'));
const hires=Object.entries(firstService).filter(([,r])=>r.day>0);
console.log('开局后首次观察到出仕',hires.map(([id,r])=>name(id)+'→'+name(r.lord)+'（'+r.day+'日）').join('，')||'暂无跟踪人物');
if(out){
 const path=join(out,'report.json');
 await writeFile(path,JSON.stringify(report,null,2)+'\n');
 console.log(path);
}
