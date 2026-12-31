// Camps lie outside the old roadside settlements, not in their storehouses.
export const banditSites=s=>[...s.cities.filter(c=>c.id.startsWith('junction:')),...(s.junctions||[]).filter(n=>n.kind!=='port')];
import {BANDIT_RULES as R} from './data/design/bandits.mjs';
import {GENERATED_STATS,generatedOfficerSource,validGeneratedOfficer} from './generated-officers.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {initializeTacticLearning,validTacticLearning} from './tactic-learning.mjs';
import {emptyEquipment} from './troop-equipment.mjs';
import {mapNode} from './map-node-data.mjs';
import {nationalScenario} from './national-scenarios.mjs';
import {CAMPAIGN_TIME} from './campaign-calendar.mjs';
import {advanceBonds,validBondGrowth} from './bond-state.mjs';
import {fateRoll} from './event-roll.mjs';
import {armyFrontlineCapacity} from './army-trait-rules.mjs';
import {troopCapacity} from './troop-capacity.mjs';

const clone=x=>structuredClone(x);
export const banditCamps=s=>s.campaign?.bandits?.camps||[];
export const banditCamp=(s,id)=>banditCamps(s).find(c=>c.id===id);
export function banditRandom(s){const b=s.campaign.bandits;b.seed=(Math.imul(b.seed,1664525)+1013904223)>>>0;return b.seed/4294967296;}
export function nationalOfficerAverage(s){
 const people=new Map([...s.cities.flatMap(c=>c.units),...s.armies.filter(a=>!a.banditCampId&&!a.disbanded).flatMap(a=>a.units),...s.campaign.idle.map(o=>o.unit)].filter(u=>OFFICER_BY_ID[u.id]).map(u=>[u.id,u]));
 // Includes officers currently in the world, including captives; future/dead
 // catalogue entries and procedurally generated bandits never enter the mean.
 for(const p of s.campaign.domestic.people)if(['FREE','CAPTIVE'].includes(p.status)){const u=p.unit||{...OFFICER_BY_ID[p.id],level:1};if(u&&!people.has(p.id))people.set(p.id,u);}
 const all=[...people.values()];return Object.fromEntries([...GENERATED_STATS,'level'].map(k=>[k,all.reduce((n,u)=>n+(u[k]??1),0)/Math.max(1,all.length)]));
}
const rollInt=draw=>(min,max)=>min+Math.floor(draw()*(max-min+1));
const banditLevel=camp=>Math.min(10,Math.max(1,Math.round(camp.average.level)+Math.floor(R.levelGain*camp.gain/R.maxGain)));
function recruit(camp,year,randomInt){
 const index=camp.units.length,number=camp.id.slice('bandit-camp-'.length);
 const g={version:1,id:`bandit-person-${number}-${index+1}`,seed:randomInt(0,0xffffffff),average:clone(camp.average),year};
 const source=generatedOfficerSource(g),type=['spear','halberd','archer'][randomInt(0,2)];
 const u={...source,generatedOfficer:g,type,aptitudes:{spear:1,halberd:1,cavalry:0,archer:1},equipment:emptyEquipment(),
  formation:type==='archer'?'back':'front',troops:randomInt(R.minTroops,R.maxTroops)+camp.gain,
  wounded:0,first:index===0||index<armyFrontlineCapacity({leader:camp.units[0].id}),level:banditLevel(camp),merit:0,homeCity:camp.nodeId};
 u.troops=Math.min(troopCapacity(u),u.troops);
 initializeTacticLearning(u,g.seed);
 camp.units.push(u);
}
const headcount=units=>units.reduce((n,u)=>n+u.troops,0);
function provision(camp,before){
 const after=headcount(camp.units);
 // Difference of rounded totals keeps the reward independent of update frequency.
 camp.gold+=Math.round(after*R.goldPerTroop)-Math.round(before*R.goldPerTroop);
 camp.grain+=Math.round(after*R.grainPerTroop)-Math.round(before*R.grainPerTroop);
}
function createCamp(s,n,average,size,gain,randomInt){
 const {camps}=s.campaign.bandits,day=s.campaign.day;
 const year=(nationalScenario(s.campaign.scenarioId).year||200)+Math.floor((day-1)/360);
 // Split a single founding contingent among the initial officers. A lone
 // officer can put up a fight without tripling the same bonus for three.
 gain=Math.max(gain,Math.floor(R.foundingTroops/size));
 const camp={id:'bandit-camp-'+(camps.length+1),gain,engaged:false,nodeId:n.id,name:n.name+'贼寨',createdDay:day,average:clone(average),units:[],battleId:null,clearedDay:null,winner:null,receipt:null};
 for(let i=0;i<size;i++)recruit(camp,year,randomInt);
 camp.gold=randomInt(R.goldMinimum,R.goldMaximum);
 camp.grain=randomInt(R.grainMinimum,R.grainMaximum);
 camp.talentRoll=banditRandom(s);
 provision(camp,0);
 camps.push(camp);
}
// A camp's appetite for recruitment is independent of its opening roster.
// Local fighting affects the odds, but a peaceful road can still see a rally.
function rally(camp,day,progress,war){
 const founder=camp.units[0].generatedOfficer;
 const drive=fateRoll(founder,'ambition');
 const roll=key=>fateRoll(founder,day+':'+key);
 if(roll('rally')>=R.rallyChance*(.4+drive+war*.45)*(.25+progress))return;
 const before=headcount(camp.units);
 const ceiling=R.foundingTroops+Math.round((R.maxGain-R.foundingTroops)*progress*(.42+.58*drive));
 const gain=Math.max(0,Math.min(ceiling-camp.gain,Math.round(R.rallyMinimum+roll('troops')*(R.rallyMaximum-R.rallyMinimum))));
 camp.gain+=gain;
 for(const unit of camp.units){
  const level=banditLevel(camp);
  if(unit.level!==level){unit.level=level;advanceBonds(unit);}
  unit.troops=Math.min(troopCapacity(unit),unit.troops+gain);
 }
 // Larger groups recruit less often. Only the ordinary army limit is absolute.
 const ready=camp.units.length<R.maxGenerals||camp.gain>=R.foundingTroops/R.maxGenerals+R.minTroops;
 const size=camp.units.length,pressure=progress*(.35+.85*drive+war*.15);
 const chance=pressure*.55*Math.min(1,Math.exp(1.6*(1+pressure*(R.armyLimit-R.maxGenerals)-size)));
 if(ready&&size<R.armyLimit&&roll('recruit')<chance){
  let draw=0;
  recruit(camp,founder.year,rollInt(()=>roll('officer:'+draw++)));
 }
 provision(camp,before);
}
function trySpawn(s,progress,hot){
 const {camps}=s.campaign.bandits,day=s.campaign.day;
 const active=camps.filter(c=>c.clearedDay===null).length;
 const draw=()=>banditRandom(s);
 if(active>=R.maximumCamps||draw()>=R.spawnChance*(1-active/R.maximumCamps)*(.5+progress))return;
 const blocked=new Set(camps.filter(c=>c.clearedDay===null||day-c.clearedDay<R.quietDays).map(c=>c.nodeId));
 for(const a of s.armies)if(!a.disbanded){
  blocked.add(a.location);blocked.add(a.target);blocked.add(a.travel?.to);
 }
 for(const b of s.campaign.battles)if(!b.settled)blocked.add(b.cityId);
 const sites=banditSites(s).filter(n=>!blocked.has(n.id)&&!n.units?.some(u=>u.troops));
 if(!sites.length)return;
 // Weight recent war zones twice, while keeping every free site eligible.
 const pool=sites.concat(sites.filter(n=>hot.has(n.id))),randomInt=rollInt(draw);
 const n=pool[randomInt(0,pool.length-1)];
 const strength=progress*draw()**.8;
 const base=randomInt(R.minGenerals,R.maxGenerals);
 const gain=Math.round(R.maxGain*strength*(.6+.4*draw()));
 const size=base+(gain<R.minTroops?0:Math.round((R.armyLimit-R.maxGenerals)*strength));
 createCamp(s,n,nationalOfficerAverage(s),size,gain,randomInt);
}
export function advanceBanditCamps(s){
 const {bandits,day,startDay=1,scenarioId,battles}=s.campaign;
 if(!scenarioId||!bandits||day<=bandits.lastDay||(day-1)%CAMPAIGN_TIME.daysPerTurn!==0)return;
 bandits.lastDay=day;
 const elapsed=(day-startDay)/CAMPAIGN_TIME.daysPerTurn;
 const progress=1-Math.exp(-elapsed/R.paceTurns);
 const fighting=new Set(battles.filter(r=>!r.banditCampId&&(!r.settled||day-r.endedDay<=R.warDays)).map(r=>r.cityId));
 const hot=new Set(fighting);
 for(const [a,b] of s.roads){
  if(fighting.has(a))hot.add(b);
  if(fighting.has(b))hot.add(a);
 }
 for(const camp of bandits.camps)if(!camp.engaged&&!camp.battleId&&camp.clearedDay===null)
  rally(camp,day,progress,Number(hot.has(camp.nodeId)));
 trySpawn(s,progress,hot);
}
export function banditTalentChance(camp){
 const scale=Math.min(1,camp.gold/(R.goldPerTroop*R.armyLimit*R.maxGain));
 return R.talentChance+(R.maximumTalentChance-R.talentChance)*scale;
}
export function initializeBandits(s){
 s.campaign.bandits={version:R.version,lastDay:s.campaign.day,seed:(s.seed^0x57b61d23)>>>0,camps:[],observations:{}};
 if(!s.campaign.scenarioId)return;
 const average=nationalOfficerAverage(s),randomInt=rollInt(()=>banditRandom(s));
 const nodes=banditSites(s).map(n=>({n,rank:banditRandom(s)})).sort((a,b)=>a.rank-b.rank),provinces=new Set(),spread=[];
 for(const entry of nodes)if(!provinces.has(entry.n.province)){provinces.add(entry.n.province);spread.push(entry);}
 const count=Math.min(R.maximumCamps,Math.max(provinces.size,Math.ceil(nodes.length/R.nodeDensity)));
 const selected=[...spread,...nodes.filter(entry=>!spread.includes(entry))].slice(0,count);
 for(const {n} of selected)createCamp(s,n,average,randomInt(R.minGenerals,R.maxGenerals),0,randomInt);
}
export function observeBanditCamps(s,faction,visible){
 if(!s.campaign.bandits)return;
 const observations=s.campaign.bandits.observations[faction]??={};
 for(const c of banditCamps(s)){
  // Keep the old receipt, but never rediscover an already razed camp.
  if(c.clearedDay!==null&&(!observations[c.id]||observations[c.id].data.clearedDay!==null))continue;
  if(!visible(mapNode(s,c.nodeId)))continue;
  const army=c.battleId&&s.armies.find(a=>a.banditCampId===c.id),units=army?.units||c.units;
  const live=c.battleId&&s.campaign.battles.find(r=>r.id===c.battleId&&!r.settled)?.battle;
  const reserves=live?live.sides.flatMap(side=>side.units).filter(u=>u.status==='reserve'&&u.hp>0&&units.some(v=>v.id===u.id)).length:
   Math.max(0,units.length-armyFrontlineCapacity({leader:units[0]?.id}));
  const data={id:c.id,nodeId:c.nodeId,name:c.name,reserves,gold:c.gold,grain:army?.supply??c.grain,engaged:c.engaged,units:clone(units).map(u=>{const b=live?.sides.flatMap(x=>x.units).find(x=>x.id===u.id);return b?{...u,troops:b.hp}:u;}),clearedDay:c.clearedDay};
  observations[c.id]={day:s.campaign.day,data};
 }
}
export function banditIntelligence(s,id,faction=s.campaign.playerFaction){return s.campaign.bandits?.observations[faction]?.[id]||null;}
export function knownRaid(s,id,nodeId,faction=s.campaign.playerFaction){
 const camp=id&&banditIntelligence(s,id,faction)?.data;
 return camp?.nodeId===nodeId&&camp?.clearedDay===null?camp:null;
}
export function knownBanditCamps(s,faction=s.campaign.playerFaction){return Object.values(s.campaign.bandits?.observations[faction]||{}).map(i=>({...i.data,observedDay:i.day}));}
export function validateBandits(s,fail){
 const b=s.campaign.bandits,int=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
 fail(b?.version===R.version,'贼寨存档版本不兼容，请重新开始');
 fail(int(b.lastDay,s.campaign.day)&&b.lastDay>0&&int(b.seed,0xffffffff)&&Array.isArray(b.camps)&&b.camps.length<=R.maximumCamps+Math.ceil(b.lastDay/CAMPAIGN_TIME.daysPerTurn)&&b.camps.filter(c=>c.clearedDay===null).length<=R.maximumCamps&&b.observations&&typeof b.observations==='object','贼寨存档无效');
 const ids=new Set(),nodes=new Map(),people=new Set();
 for(const c of b.camps){
  fail(/^bandit-camp-\d+$/.test(c.id)&&!ids.has(c.id)&&(!nodes.has(c.nodeId)||c.createdDay>=nodes.get(c.nodeId)+R.quietDays)&&banditSites(s).some(n=>n.id===c.nodeId)&&c.name===mapNode(s,c.nodeId).name+'贼寨'&&int(c.createdDay,b.lastDay)&&c.createdDay>0&&int(c.gold)&&int(c.grain)&&Number.isFinite(c.talentRoll)&&c.talentRoll>=0&&c.talentRoll<1,'贼寨地点或库存无效');ids.add(c.id);nodes.set(c.nodeId,c.clearedDay??Infinity);
  fail(typeof c.engaged==='boolean'&&int(c.gain,R.maxGain)&&(c.engaged||(!c.battleId&&c.clearedDay===null)),'贼寨成长状态无效');
  fail(Array.isArray(c.units)&&c.units.length<=R.armyLimit&&(c.clearedDay===null?c.units.length>0:int(c.clearedDay,s.campaign.day)&&c.clearedDay>=c.createdDay)&&(!c.battleId||s.campaign.battles.some(r=>r.id===c.battleId&&!r.settled&&r.banditCampId===c.id)),'贼寨战斗状态无效');
  for(const u of c.units){fail(validGeneratedOfficer(u)&&!people.has(u.id)&&JSON.stringify(u.generatedOfficer.average)===JSON.stringify(c.average)&&validTacticLearning(u)&&validBondGrowth(u)&&int(u.troops,troopCapacity(u))&&int(u.wounded)&&u.troops+u.wounded<=troopCapacity(u)&&u.homeCity===c.nodeId,'随机贼将资料无效');people.add(u.id);}
  if(!c.engaged){
   const gain=c.gain,total=headcount(c.units);
   const gold=c.gold-Math.round(total*R.goldPerTroop),grain=c.grain-Math.round(total*R.grainPerTroop);
   fail(c.units.every(u=>u.level===banditLevel(c)&&u.troops>=Math.min(troopCapacity(u),R.minTroops+gain)&&u.troops<=R.maxTroops+gain&&u.wounded===0),'贼寨守军与成长进度不符');
   fail(gold>=R.goldMinimum&&gold<=R.goldMaximum&&grain>=R.grainMinimum&&grain<=R.grainMaximum,'贼寨库存与守军不符');
  }
  if(c.receipt){const r=c.receipt;fail(c.clearedDay!==null&&typeof r.battleId==='string'&&int(r.gold)&&int(r.grain)&&int(r.lostGold)&&int(r.lostGrain)&&r.gold+r.lostGold===r.beforeGold&&r.grain+r.lostGrain===r.beforeGrain&&c.gold===0&&c.grain===0,'贼寨战利品凭据无效');}
 }
 for(const a of s.armies){
  if(a.banditTarget)fail(ids.has(a.banditTarget)&&!a.banditCampId,'讨贼军令目标无效');
  if(a.banditCampId){const c=banditCamp(s,a.banditCampId);fail(c&&c.battleId&&a.faction==='neutral'&&a.location===c.nodeId&&!a.travel&&!a.route.length&&a.units.every(u=>validGeneratedOfficer(u)&&c.units.some(x=>x.id===u.id)),'贼寨守军来源无效');}
  else fail(a.units.every(u=>!u.generatedOfficer),'随机贼将不属于正式势力名册');
 }
 for(const [f,records]of Object.entries(b.observations)){fail(s.campaign.vision.factions[f]&&records&&typeof records==='object','贼寨观察势力无效');for(const [id,i]of Object.entries(records)){const c=banditCamp(s,id);fail(c&&int(i.day,s.campaign.day)&&i.day>0&&i.data?.id===id&&i.data.nodeId===c.nodeId&&i.data.name===c.name&&int(i.data.gold)&&int(i.data.grain)&&typeof i.data.engaged==='boolean'&&i.day>=c.createdDay&&Array.isArray(i.data.units)&&i.data.units.length<=R.armyLimit&&int(i.data.reserves,i.data.units.length)&&i.data.units.every(validGeneratedOfficer)&&(i.data.clearedDay===null||int(i.data.clearedDay,i.day)),'贼寨情报无效');}}
}
