// Reproduce the playbook without adding any decision logic to the game AI.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {captureScenarioDeployment} from '../scenario-deployment.mjs';
import {recordScenarioFrame} from '../campaign-recording.mjs';
import {plans,prepareLineup,counterPlan,arrangeLineup} from './player-lineups.mjs';
import {lockDeployment,stepBattle,issueCommand,validateSave,settleBattle,
 battleStratagems,STRATAGEMS,COMMAND_RESOURCE,commandUnavailableReason} from '../engine.mjs';
import {chooseStratagemPoint,stratagemAreaUnits,stratagemAreaContains,stratagemHasEffect} from '../stratagem-area.mjs';
import {rank,ready,turned} from '../field-rules.mjs';
import {hexDistance,HEX_GRID,sideCell} from '../hex-grid.mjs';
import {FIELD_BONDS} from '../data/design/field-bonds.mjs';
import {rallyCandidate} from '../field-tactics.mjs';

const active=(b,side,name)=>b.sides[side].units.find(t=>t.status==='active'&&t.hp>0&&t.name===name);
const near=(a,t)=>a&&hexDistance(a,t)===1;
function pick(units,spell,points,value,avoid=[]){
 let best=0,point=null;
 for(const p of points){
  const targets=units.filter(t=>stratagemAreaContains(spell,p,t));
  if(targets.some(t=>avoid.includes(t)))continue;
  const n=targets.reduce((sum,t)=>sum+value(t),0);
  if(n>best){best=n;point=p;}
 }
 return point;
}
const spot=t=>({x:t.x,y:t.y,rotation:0});
const cells=Array.from({length:HEX_GRID.rows*HEX_GRID.cols},(_,i)=>spot({x:i%HEX_GRID.cols,y:Math.floor(i/HEX_GRID.cols)}));
function aim(b,key,plan,side){
 const {focus,reference}=plan;
 const s=STRATAGEMS[key];
 const lead=focus&&active(b,side,focus);
 if(lead&&['fortify','swift'].includes(key))return spot(lead);
 if(focus==='关家'){
  // A variant can bench 关兴. Look up the corresponding officer before
  // checking the field, so a replacement never inherits his targeting weight.
  const role=name=>active(b,side,reference?plan.roster[reference.roster.findIndex(u=>u.name===name)]?.name:name);
  const guan=role('关羽'),suo=role('关索'),xing=role('关兴');
  const units=stratagemAreaUnits(b,s,side).filter(t=>stratagemHasEffect(b,s,t));
  return pick(units,s,units.map(spot),t=>key==='disrupt'
   ?1+(near(guan,t)?2:0)+(near(suo,t)?1:0)+(t.tacticAim?2:0)
   :1+(t===guan?4:0)+(t===suo||t===xing?1:0))||chooseStratagemPoint(b,s,side);
 }
 if(key==='disrupt'&&focus==='倾国'){
  const units=stratagemAreaUnits(b,s,side);
  const saved=rank(b,side,'bondCharm')===FIELD_BONDS.bondCharm.actions.length+1&&b.sides[side].field?.charmed
   ?units.filter(t=>ready(b,t)&&!t.field?.turnedUntil).sort((a,c)=>c.hp-a.hp).slice(0,1):[];
  return pick(units.filter(t=>ready(b,t)&&stratagemHasEffect(b,s,t)),s,side?cells.map(p=>spot(sideCell(p,side))):cells,
    t=>t.hp+(t.tacticAim?5000:0),saved);
 }
 if(key==='disrupt'&&lead&&(reference?.focus??focus)==='关羽'){
  const units=stratagemAreaUnits(b,s,side).filter(t=>!turned(b,t)&&stratagemHasEffect(b,s,t));
  return pick(units,s,units.map(spot),t=>1+(near(lead,t)?3:0)+(t.tacticAim?2:0))||chooseStratagemPoint(b,s,side);
 }
 return chooseStratagemPoint(b,s,side);
}
export function playOrder(b,plan,side=0){
 const resource=side?b.enemyCommand:b;
 if(b.result||(!b.sides[side].field?.second&&resource.commandProgress<COMMAND_RESOURCE.capacity))return;
 // A player can hold the first order for the lead caster's recovery window.
 if(plan.waitForWind&&!resource.commandSerial&&rank(b,side,'bondWind')===5){
  const caster=active(b,side,plan.roster[0].name);
  if(caster&&!rallyCandidate(b,caster)&&b.tick<36)return;
 }
 if(plan.focus==='倾国'&&rank(b,side,'bondCharm')===FIELD_BONDS.bondCharm.actions.length+1&&stratagemAreaUnits(b,STRATAGEMS.disrupt,side).some(t=>turned(b,t)))return;
 const available=battleStratagems(b,side);
 for(const key of plan.orders.split(' ')){
  if(!available.includes(key)||commandUnavailableReason(b,key,side))continue;
  const p=aim(b,key,plan,side);
  if(!p&&key==='disrupt')continue;
  if(!issueCommand(b,key,p,side,{ai:false}))break;
 }
}

function fight(s,plan,observe=()=>{},rival=null){
 const b=s.battle,orders=[],enemies=[],aiSides=rival?[]:plan?[1]:[0,1];
 observe(s,'setup');
 assert.equal(lockDeployment(b),null);
 const units=b.sides[0].units,foes=b.sides[1].units;
 const starters=units.filter(u=>u.status==='active').map(u=>u.name);
 const full=Object.entries(FIELD_BONDS).filter(([k,d])=>rank(b,0,k)===d.actions.length+1).map(([,d])=>d.name);
 const peaks={},record=(list,resource)=>{
  const {key,target}=resource.lastCommand;
  list.push([b.tick,key,target?.x,target?.y,target?.rotation]);
 };
 observe(s,'start');
 let turnedSteps=0;
 while(!b.result){
  const own=b.commandSerial,enemy=b.enemyCommand.commandSerial;
  stepBattle(b,{aiSides,pauseForReinforcements:false});
  observe(s,'step');
  // Direct losses in one resolution, including the echo if present. Never
  // include fire over time, friendly damage or shields in an instant hit.
  const hits=new Map();
  for(const e of b.effects){
   if(!e.skill||e.phase!=='impact'||e.ongoing||e.damageKind==='dot'||!(e.damage>0))continue;
   const u=units.find(u=>u.id===e.from),t=foes.find(t=>t.id===e.to);
   if(!u||!t||t.isDecoy)continue;
   const key=u.name+'·'+e.label;
   if(!hits.has(key))hits.set(key,{tick:b.tick,amount:0,targets:[]});
   const v=hits.get(key);
   v.amount+=e.damage;
   if(!v.targets.includes(t.name))v.targets.push(t.name);
  }
  for(const [key,v] of hits)if(!peaks[key]||peaks[key].amount<v.amount)peaks[key]=v;
  turnedSteps+=foes.filter(t=>t.status==='active'&&t.hp>0&&turned(b,t)).length;
  if(rival){
   // Alternate the first order on coinciding turns. The pair is also replayed on swapped sides.
   for(const side of b.tick%2?[0,1]:[1,0])playOrder(b,side?rival:plan,side);
  }else if(plan&&!b.result)playOrder(b,plan);
  if(b.enemyCommand.commandSerial!==enemy)record(enemies,b.enemyCommand);
  if(b.commandSerial!==own)record(orders,b);
  // Both scripted armies issue their orders after the step frame.
  if(b.commandSerial!==own||rival&&b.enemyCommand.commandSerial!==enemy)observe(s,'order');
 }
 validateSave(structuredClone(s));
 const damage=Object.fromEntries(units.map(u=>[u.name,u.contribution.damage]));
 settleBattle(s);
 observe(s,'report');
 return {starters,full,winner:b.result.winner,tick:b.tick,hp:s.report.stats.map(t=>t.remaining),orders,enemies,damage,peaks,turnedSteps};
}
export function audit(plan,seed,reverse=false,watch={},rival=null){
 const {auto,player}=prepareLineup(plan,seed,reverse,rival);
 assert.deepEqual(player.battle.sides[1],auto.battle.sides[1]);
 assert.deepEqual(player.battle.enemyCommand,auto.battle.enemyCommand);
 return {key:plan.key,seed,reverse,...(rival?{rival:rival.key}:{}),auto:fight(auto,null,watch.auto),player:fight(player,reverse?counterPlan:plan,watch.player)};
}
export const development=[198198,617113,937181,567301,38011];
export const validation=[88103,75523,982451];
export function cases(){
 const list=[];
 for(const plan of plans){
  for(const seed of development)list.push([plan,seed,false]);
  if(plan.key===plan.id){
   for(const seed of validation)list.push([plan,seed,false]);
   for(const seed of [development[0],...validation.slice(0,2)])list.push([plan,seed,true]);
  }
 }
 return list;
}
export function duels(){
 const mains=plans.filter(p=>p.id===p.key),list=[];
 for(const plan of mains)for(const rival of mains){
  // A custom battle may not reuse the same person, even on the bench.
  if(plan.roster.some(u=>rival.roster.some(t=>t.id===u.id)))continue;
  for(const seed of validation)list.push([plan,seed,false,{},rival]);
 }
 return list;
}
// Both armies follow their own playbooks. Unlike audit(), this has no AI baseline.
export function faceOff(plan,rival,seed,observe){
 const {player}=prepareLineup(plan,seed,false,rival);
 arrangeLineup(player.battle,rival,1);
 validateSave(structuredClone(player));
 return {key:plan.key,rival:rival.key,seed,...fight(player,plan,observe,rival)};
}
// Compare each variant and its original against the very same opposing plan.
// Skip a pairing if either version would need to borrow an enemy officer.
export function switches(){
 const choices={
  tao:['lu','caoBow'],family:['lu','wei','sima-mirror','charm'],dragon:['lu','wei'],
  phoenix:['lu','caoBow'],lu:['relief','arrows'],arrows:['lu','caoRide'],wei:['lu','tao','tigers'],
  fire:['kong-debate','family','sima-veteran'],charm:['family','sima-mirror','caoRide','tigers'],
  tigers:['lu','sima-poison'],halberds:['lu','wei','regents','sima-mirror','sima-veteran'],
  relief:['lu','arrows','caoBow','sima-veteran'],regents:['lu','arrows','tao','tigers'],
  caoRide:['lu','family','sima-veteran','charm'],caoBow:['lu','arrows','tigers'],
  caoDual:['lu','tigers','sima-veteran'],'kong-bolt':['wei','lu','arrows','charm'],
  'kong-debate':['lu','fire','sima-veteran','arrows'],'kong-poison':['lu','arrows','sima-veteran','regents'],
  'sima-ambush':['lu','family','charm','caoRide','wei','sima-veteran'],
  'sima-poison':['lu','arrows','fire','tao'],'sima-mirror':['family','charm','lu','caoRide','arrows'],
  'sima-veteran':['lu','caoRide','family','arrows','tigers']
 };
 const result=[],byKey=new Map(plans.map(p=>[p.key,p]));
 for(const plan of plans){
  if(plan.key===plan.id)continue;
  const roster=[...byKey.get(plan.id).roster,...plan.roster];
  for(const key of choices[plan.id]||[]){
   const rival=byKey.get(key);
   if(rival.roster.some(t=>roster.some(u=>u.id===t.id)))continue;
   for(const seed of validation)result.push([plan,seed,false,{},rival],[rival,seed,false,{},plan]);
  }
 }
 return result;
}
export function challenges(){
 const list=[],byKey=k=>plans.find(p=>p.key===k);
 for(const [team,rival] of [
  ['phoenix-deep','sima-poison'],['sima-poison','phoenix-deep'],['phoenix-deep','lu'],['lu','phoenix-deep'],
  ['sima-ambush-wing','family'],['family','sima-ambush-wing'],['sima-ambush-wing','caoRide'],['caoRide','sima-ambush-wing'],
  ['tao-music','caoRide'],['caoRide','tao-music'],
  ['arrows','lu'],['arrows-ward','lu'],['family-wing','wei'],['family-restore','wei'],
  ['relief','lu'],['lu','relief'],['relief-carry','lu'],['relief-carry','arrows'],
  ['family','caoRide'],['caoRide','family'],['caoRide','sima-veteran'],['sima-veteran','caoRide'],
  ['sima-veteran','family'],['family','sima-veteran'],['kong-debate','fire'],['fire','kong-debate'],
  ['fire','tigers'],['tigers','fire'],['tao','lu'],['lu','tao'],
  ['regents-tiger','lu'],['lu','regents-tiger'],['charm-fire','tigers'],['tigers','charm-fire'],
  ['wei-intercept','tigers'],['tigers','wei-intercept'],['caoDual-intercept','tigers'],['tigers','caoDual-intercept']
 ]){
  for(const seed of [...development,...validation])list.push([byKey(team),seed,false,{},byKey(rival)]);
 }
 return list;
}
// Export the same paired deployment used in the audit. All game state is
// produced by the standard battle controller, including replay frames.
export function exportLineup(key,root='work/lineups',seed=development[0]){
 const [name,rivalKey]=key.split('-vs-'),reverse=name.endsWith('-opp');
 const plan=plans.find(p=>p.key===(reverse?name.slice(0,-4):name));
 const rival=rivalKey&&plans.find(p=>p.key===rivalKey);
 if(!plan||rivalKey&&!rival||key!==plan.key+(reverse?'-opp':'')+(rival?'-vs-'+rival.key:'')||reverse&&rival)throw Error('阵容名称无效');
 return recordLineup(join(root,key+'-'+seed),watch=>
  audit(plan,seed,reverse,{auto:watch('auto'),player:watch('player')},rival));
}
export function exportMatchup(key,rivalKey,root='work/matchups',seed=validation[0]){
 const plan=plans.find(t=>t.key===key),rival=plans.find(t=>t.key===rivalKey);
 if(!plan||!rival||plan.roster.some(u=>rival.roster.some(v=>u.id===v.id)))throw Error('阵容无效或双方武将重名');
 return recordLineup(join(root,key+'-vs-'+rivalKey+'-'+seed),watch=>
  faceOff(plan,rival,seed,watch('match')));
}
export function recordLineup(folder,run){
 const files=new Map();
 const save=(s,kind)=>{
  const raw=JSON.stringify(s);
  validateSave(JSON.parse(raw));
  files.set(kind,raw);
 };
 const watch=kind=>(s,phase)=>{
  if(phase==='setup'){
   if(kind!=='auto')save(s,kind==='match'&&files.has('open')?'match-open':'open');
   return;
  }
  if(phase==='report'){save(s,kind);return;}
  if(phase==='start')s.testScenario.openingDeployment=captureScenarioDeployment(s.battle);
  recordScenarioFrame(s);
 };
 const result=run(watch);
 mkdirSync(folder,{recursive:true});
 for(const [kind,raw] of files)writeFileSync(join(folder,kind+'.json'),raw);
 return result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const mode=process.argv[2];
 if(mode==='--export')console.log(JSON.stringify(exportLineup(process.argv[3]||'tao')));
 else if(mode==='--export-match')console.log(JSON.stringify(exportMatchup(process.argv[3],process.argv[4])));
 else{
  const bilateral=mode==='--matchups'||mode==='--switches';
  const tasks={'--duels':duels,'--matchups':duels,'--switches':switches,'--challenges':challenges};
  const jobs=Object.hasOwn(tasks,mode)?tasks[mode]():cases().filter(([p])=>!mode||p.key===mode);
  if(!jobs.length)throw Error('没有对应的阵容');
  for(const args of jobs){
   const [plan,seed,,,rival]=args;
   console.log(JSON.stringify(bilateral?faceOff(plan,rival,seed):audit(...args)));
  }
 }
}
