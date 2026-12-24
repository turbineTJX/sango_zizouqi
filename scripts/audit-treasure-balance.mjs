// Controlled comparison. The two armies use the ordinary deployment and turn AI.
// Only the selected equipment varies inside a block. Keep both sides and every outcome.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,appendFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {Worker,isMainThread,parentPort} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {generateBattle} from '../battle-generator.mjs';
import {lockDeployment,planBattleCouncilsAI,stepBattle,validateSave} from '../engine.mjs';
import {recommendArmyAppointments} from '../army-appointments.mjs';
import {trainingCost} from '../troop-training.mjs';
import {RULES_VERSION} from '../combat-rules.mjs';
import {OFFICER_DESIGNS} from '../data/design/officers.mjs';
import {FIELD_BONDS} from '../data/design/field-bonds.mjs';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {TREASURE_DESIGNS as T} from '../data/design/treasures.mjs';
import {changeTreasureEffect} from '../treasure-catalog.mjs';
import {rank,contributes,pointsOf} from '../field-rules.mjs';
import {sideBondDetails} from '../bonds.mjs';

const args=Object.fromEntries(process.argv.slice(2).map(x=>x.replace(/^--/,'').split('=')));
const phase=args.phase||'dev';
const seeds={structure:[],stress:[172301,172373,172397],smoke:[170001],dev:[170101,170129,170173],verify:[171211,171233,171257,171293,171341]}[phase];
assert.ok(seeds,'--phase=structure|smoke|dev|verify|stress');
const roster=Object.fromEntries(Object.values(OFFICER_DESIGNS).map(u=>[u.name,u]));
const own=['徐晃','高览','雍闿','孙观','步骘','向宠','董袭','骆统'];
const enemies=[
 ['朱桓','高顺','夏侯尚','成公英','沮授','曹叡','王昶','吾彦'],
 ['陈泰','曹彰','张承','周旨','沮授','孟达','留赞','吕范']
];
// Name, equipment (one per distinct officer), roster substitutions, optional controls.
// The points are the frozen rule 170 values. An alternative is a legal editor profile.
const samples=(phase==='stress'?[
 ['枭雄·军略连发',['redFirmament','imperialSeal'],['荀彧','孙坚'],{slot:0}],
 ['枭雄·有军略无原生',['redFirmament','threeStrategies'],['贾诩','郭嘉'],{slot:0}],
 ['虎卫·仅许褚',['twinIronHalberds'],['许褚']],
 ['毒士·贾诩程昱',['hanFeizi'],['贾诩','程昱']],
 ['巧匠·黄月英刘晔',['mozi'],['黄月英','刘晔']],
 ['泰阿·配张飞',['greatEdge'],['张飞']]
]:[
 ['毒士',['hanFeizi'],['贾诩']],
 ['巧匠',['mozi'],['黄月英']],
 ['明镜',['simaArt'],['辛宪英']],
 ['奇策',['artOfWar'],['庞统']],
 ['音律',['qinScore'],['蔡琰']],
 ['死士',['moye'],['傅佥']],
 ['猛将·关羽',['greatEdge'],['关羽']],
 ['猛将·吕布',['greatEdge'],['吕布']],
 ['弓将·黄忠',['legendaryBow'],['黄忠'],{slot:4}],
 ['弓将·张任',['liGuangBow'],['张任'],{slot:4}],
 ['枭雄·刘备',['redFirmament'],['刘备']],
 ['枭雄·曹操',['imperialSeal'],['曹操']],
 ['枭雄·孙坚持玺',['imperialSeal'],['刘备','孙坚']],
 ['先锋',['wuzi'],['孙策']],
 ['地利',['sunBin'],['邓艾','张嶷'],{slot:2,forest:true}],
 ['铁壁',['weiliao'],['曹仁','朱然'],{slot:2,siege:true}],
 ['虎卫',['twinIronHalberds'],['许褚','典韦'],{slot:1}],
 ['谋主',['tenWins'],['曹操','郭嘉']],
 ['斗将',['threePointBlade'],['张飞']],
 ['论客',['couchPlan'],['鲁肃','阚泽']],
 ['神速',['guling'],['张郃','曹真'],{reserve:true}],
 ['宿将',['ironWhip'],['程普','皇甫嵩']],
 ['奇兵',['liaoBlade'],['张辽','荀攸']],
 ['王佐',['twentyFour'],['诸葛亮','张昭']],
 ['血路',['whiteCrane'],['曹洪','凌统'],{reserve:true,withdraw:true}],
 ['双宝·枭雄',['redFirmament','imperialSeal'],[],{slot:0}],
 ['双宝·奇策毒士',['artOfWar','hanFeizi'],['庞统','贾诩'],{slot:2}],
 ['双宝·音律巧匠',['burntZither','zhugeCrossbow'],['蔡琰','黄月英'],{slot:2}],
 ['普通·方天画戟',['skyHalberd'],['关羽'],{slot:0}],
 ['普通·孟德新书',['mengde'],['庞统'],{slot:0}],
 ['普通·明光铠',['brightArmor'],['吕布'],{slot:0}],
 ['普通·赤兔',['redHare'],['吕布'],{slot:0}]
]).map(([label,items,anchors,opts={}])=>({label,items,anchors,slot:1,...opts}));
const plus3=['redFirmament','greatEdge','artOfWar','legendaryBow','imperialSeal'];
const plus2=['darkSteel','sixTeachings','threeStrategies','weiliao','mozi','ganjiang','moye','liGuangBow','wuzi','simaArt','sunBin','hanFeizi','guanzi','shangJun','warStates','zhugeCrossbow','eightMap','qinScore','burntZither'];
const original=id=>T[id].kind!=='bond'?null:plus3.includes(id)?3:plus2.includes(id)?2:1;
const initialBond=id=>id==='greatEdge'?'bondMight':T[id].bondId;
// Enumerate item / native partner pairs. The other officer has zero native
// points for that bond and contributes just the tested item. These are possible
// openings, not acquisition rates or battles won.
function shortcuts(){
 const officers=Object.values(OFFICER_DESIGNS);
 const blank=officers.filter(u=>!Object.keys(BOND_ASSIGNMENTS[u.id]||{}).length).slice(0,2);
 const gear=Object.keys(T).filter(id=>T[id].kind==='bond');
 return ['initial','current'].map(mode=>{
  const d=Object.fromEntries(gear.map(id=>[id,mode==='initial'?changeTreasureEffect(T[id],'bond',initialBond(id),original(id)):T[id]]));
  const unit=(u,item)=>({id:u.id,side:0,hp:1,status:'active',treasureIds:item?[item]:[],treasureDesigns:d});
  const full=(id,...units)=>rank({deploymentLocked:true,tick:0,sides:[{units}]},0,id)===FIELD_BONDS[id].actions.length+1;
  const solo=[],nativePairs=[],itemPairs=[];
  for(const [i,item] of gear.entries()){
   const key=d[item].bondId,a=unit(blank[0],item);
   for(const u of officers){
    if(!BOND_ASSIGNMENTS[u.id]?.[key])continue;
    if(full(key,unit(u,item)))solo.push([item,key,u.id]);
    if(full(key,a,unit(u)))nativePairs.push([item,key,u.id]);
   }
   for(const other of gear.slice(i+1)){
    if(d[other].bondId===key&&full(key,a,unit(blank[1],other)))itemPairs.push([item,other,key]);
   }
  }
  return {mode,treasures:new Set(nativePairs.map(r=>r[0])).size,solo,nativePairs,itemPairs};
 });
}
function variants(spec){
 const before=spec.items.map(original),now=spec.items.map(id=>T[id].bonus??null);
 const groups=new Map();
 const add=(name,values)=>{
  const bonds=values.map((_,i)=>name==='current'?T[spec.items[i]].bondId:initialBond(spec.items[i]));
  const k=JSON.stringify([values,bonds]);
  if(!groups.has(k))groups.set(k,{values,bonds,modes:[]});
  groups.get(k).modes.push(name);
 };
 add('bare',[]);add('initial',before);add('current',now);
 if(phase==='dev'||phase==='stress')for(const ceiling of [1,2])add('cap'+ceiling,before.map(n=>n===null?null:Math.min(ceiling,n)));
 return [...groups.values()];
}
const total=units=>units.reduce((n,u)=>n+u.hp,0);
const sum=(units,k)=>units.reduce((n,u)=>n+(u.contribution[k]||0),0);
const types=['spear','cavalry','halberd','cavalry','archer','archer','spear','archer'];
function draftFor(spec,index,side){
 const names=[...spec.anchors,...own.slice(spec.anchors.length)],other=enemies[index%2];
 const sizes=spec.reserve?[3400,3000,2600,2000,2200,1600,1800,1400]:index%2?[3000,3000,3000,3000,3000,3000]:[4000,3200,3000,2600,2800,2400];
 const team=list=>sizes.map((troops,i)=>{
  const officer=roster[list[i]],type=i<spec.anchors.length?roster[names[i]].type:types[i];
  assert.ok(officer,list[i]);
  return {id:officer.id,type,troops,level:10,retreatAt:spec.withdraw&&i<2?Math.floor(troops*.4):null,treasureIds:[]};
 });
 const teams=[team(names),team(other)];
 assert.equal(new Set(teams.flat().map(u=>u.id)).size,2*sizes.length);
 const budget=army=>army.reduce((n,u)=>n+trainingCost(u.type,u.troops),0);
 assert.equal(budget(teams[0]),budget(teams[1]));
 const roles=teams.map(units=>recommendArmyAppointments({units:units.map(u=>({...OFFICER_DESIGNS[u.id],...u}))},{previous:{}}));
 const mapId=spec.forest?'forest-belt':index%2?'plain-ridges':'plain-open';
 return {seed:seeds[index],limit:480,terrain:spec.forest?'forest':'land',mapId,battleKind:spec.siege?(side?'siege':'defense'):'field',
  gateHp:7500,shieldPercent:0,ownTroopBudget:18000,events:[],ownTeam:teams[side],enemyTeam:teams[1-side],ownTeamRoles:roles[side],enemyTeamRoles:roles[1-side]};
}
function fight(spec,draft,side,values,bonds,replay){
 const input=structuredClone(draft),units=side?input.enemyTeam:input.ownTeam;
 const catalog={...T};
 for(const [i,value] of values.entries()){
  const id=spec.items[i],d=T[id];
  units[spec.slot+i].treasureIds=[id];
  if(value!==null)catalog[id]=changeTreasureEffect(d,'bond',bonds[i],value);
 }
 const state=generateBattle(input,{treasureDesigns:catalog}),b=state.battle;
 planBattleCouncilsAI(b,[0,1]);
 const lineup=b.sides.map(a=>a.units.map(u=>[u.id,u.type,u.initial,u.x,u.y,u.status,u.tactics]));
 assert.equal(lockDeployment(b),null);
 const a=b.sides[side],enemy=b.sides[1-side],details=sideBondDetails(b,side);
 const keys=[...new Set(spec.items.flatMap(id=>[initialBond(id),T[id].bondId]).filter(Boolean))];
 const effects=keys.map(id=>({id,opening:rank(b,side,id),holders:details[id]?.holders||0,active:0,full:0,eligible:new Set()}));
 const opts={aiSides:[0,1],pauseForReinforcements:false};
 let copy=null,controlled=0,wearerTicks=0;
 while(!b.result){
  const on=a.units.filter(u=>contributes(b,u));
  controlled+=on.filter(u=>['stun','confuse','silence'].some(k=>u.statuses[k]?.until>b.tick)).length;
  wearerTicks+=on.filter(u=>u.treasureIds?.length).length;
  for(const e of effects){
   const n=rank(b,side,e.id);if(!n)continue;
   e.active++;if(n===FIELD_BONDS[e.id].actions.length+1)e.full++;
   for(const u of on)if(pointsOf(u)[e.id])e.eligible.add(u.id);
  }
  stepBattle(b,opts);if(copy)stepBattle(copy.battle,opts);
  if(replay&&b.tick===12)copy=validateSave(structuredClone(state));
  assert.ok(b.tick<=b.maxTicks);
 }
 validateSave(state);if(copy)assert.deepEqual(copy.battle,b);
 for(const e of effects){
  e.eligible=e.eligible.size;e.triggers=a.field.receipts[e.id]?.count||0;e.amount=a.field.receipts[e.id]?.amount||0;
 }
 const metrics=Object.fromEntries(['damage','taken','control','healing','protection','support'].map(k=>[k,sum(a.units,k)]));
 return {lineup,metrics:{...metrics,controlled,wearerTicks,commands:(side?b.enemyCommand:b).commandSerial||0},effects,ticks:b.tick,own:total(a.units),enemy:total(enemy.units),
  gate:b.siege?.gate.hp,win:b.result.winner===side,draw:b.result.winner===null,reason:b.result.reason,replay:!!copy};
}
function run({spec,index,side}){
 const draft=draftFor(spec,index,side);
 let lineup;
 const outcomes=variants(spec).map(({values,bonds,modes})=>{
  const {lineup:start,...result}=fight(spec,draft,side,values,bonds,phase==='verify'&&index===0&&!side&&modes.includes('current'));
  lineup??=start;
  assert.deepEqual(start,lineup,spec.label+' 同组初始布阵不同');
  return {values,bonds,modes,...result};
 });
 return {label:spec.label,items:spec.items,seed:draft.seed,side,map:draft.mapId,lineup,outcomes};
}
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const round=n=>Math.round(n*10)/10;
function summarize(rows){
 const result=[];
 for(const label of new Set(rows.map(r=>r.label))){
  const group=rows.filter(r=>r.label===label);
  const sets=group[0].outcomes.map((v,i)=>{
   const values=group.map(r=>r.outcomes[i]);
   const gain=values.map((v,j)=>((v.own-v.enemy)-(group[j].outcomes[0].own-group[j].outcomes[0].enemy))/180);
   return {modes:v.modes,points:v.values,bonds:v.bonds,
    wins:values.filter(v=>v.win).length,draws:values.filter(v=>v.draw).length,
    marginGain:round(mean(gain)),plus:gain.filter(x=>x>0).length,minus:gain.filter(x=>x<0).length,
    full:values.filter(v=>v.effects.some(e=>e.full)).length,active:round(mean(values.map(v=>v.effects[0]?.active||0))),
    damage:round(mean(values.map(v=>v.metrics.damage))),taken:round(mean(values.map(v=>v.metrics.taken))),
    control:round(mean(values.map(v=>v.metrics.control))),healing:round(mean(values.map(v=>v.metrics.healing)))};
  });
  result.push({label,items:group[0].items,pairs:group.length,sets});
 }
 return result;
}
if(phase==='structure'){
 console.log(JSON.stringify(shortcuts(),null,2));
}else if(!isMainThread){
 parentPort.on('message',job=>parentPort.postMessage(run(job)));
}else{
 const jobs=[];
 for(const spec of samples){
  if(args.only&&!args.only.split(',').includes(spec.label))continue;
  for(const [index] of seeds.entries())for(const side of [0,1])jobs.push({spec,index,side});
 }
 assert.ok(jobs.length);
 const out=resolve(args.out||'.local/treasure-balance/'+phase);
 mkdirSync(out,{recursive:true});
 const file=join(out,'battles.jsonl'),log=join(out,'summary.json');
 const metadata={rules:RULES_VERSION,phase,seeds,cases:jobs.filter(j=>!j.index&&!j.side).map(j=>({...j.spec,variants:variants(j.spec)}))};
 writeFileSync(join(out,'plan.json'),JSON.stringify(metadata,null,2));writeFileSync(file,'');
 const rows=[],started=Date.now(),totalJobs=jobs.length;
 const workers=Math.min(totalJobs,Math.max(1,Number(args.workers||Math.min(6,availableParallelism()-1))));
 await Promise.all(Array.from({length:workers},()=>new Promise((done,fail)=>{
  const worker=new Worker(new URL(import.meta.url),{argv:process.argv.slice(2)});let job;
  const next=()=>{job=jobs.shift();if(job)worker.postMessage(job);else worker.terminate().then(done,fail);};
  worker.on('error',e=>{console.error(job);fail(e);});
  worker.on('message',row=>{
   rows.push(row);appendFileSync(file,JSON.stringify(row)+'\n');
   if(rows.length%10===0||rows.length===totalJobs)console.log(rows.length+'/'+totalJobs,Math.round((Date.now()-started)/1000)+'s');
   next();
  });next();
 })));
 const battles=rows.flatMap(r=>r.outcomes);
 const report={rules:RULES_VERSION,phase,battles:battles.length,replays:battles.filter(v=>v.replay).length,rows:summarize(rows.sort((a,b)=>a.label.localeCompare(b.label,'zh')||a.seed-b.seed||a.side-b.side))};
 writeFileSync(log,JSON.stringify(report,null,2));
 console.log('Finished',report.battles,'battles and',report.replays,'replays');
}
