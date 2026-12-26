// Reproduce the playbook without adding any decision logic to the game AI.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {captureScenarioDeployment} from '../scenario-deployment.mjs';
import {recordScenarioFrame} from '../campaign-recording.mjs';
import {plans,prepareLineup,counterPlan} from './player-lineups.mjs';
import {lockDeployment,stepBattle,issueCommand,validateSave,settleBattle,
 battleStratagems,STRATAGEMS,COMMAND_RESOURCE,commandUnavailableReason} from '../engine.mjs';
import {chooseStratagemPoint,stratagemAreaUnits,stratagemAreaContains,stratagemHasEffect} from '../stratagem-area.mjs';
import {rank,ready,turned} from '../field-rules.mjs';
import {hexDistance,HEX_GRID} from '../hex-grid.mjs';
import {FIELD_BONDS} from '../data/design/field-bonds.mjs';

const active=(b,name)=>b.sides[0].units.find(t=>t.status==='active'&&t.hp>0&&t.name===name);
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
function aim(b,key,focus){
 const s=STRATAGEMS[key];
 const lead=focus&&active(b,focus);
 if(lead&&['fortify','swift'].includes(key))return spot(lead);
 if(focus==='关家'){
  const guan=active(b,'关羽'),suo=active(b,'关索'),xing=active(b,'关兴');
  const units=stratagemAreaUnits(b,s,0).filter(t=>stratagemHasEffect(b,s,t));
  return pick(units,s,units.map(spot),t=>key==='disrupt'
   ?1+(near(guan,t)?2:0)+(near(suo,t)?1:0)+(t.tacticAim?2:0)
   :1+(t===guan?4:0)+(t===suo||t===xing?1:0))||chooseStratagemPoint(b,s,0);
 }
 if(key==='disrupt'&&focus==='倾国'){
  const units=stratagemAreaUnits(b,s,0);
  const saved=rank(b,0,'bondCharm')===4&&b.sides[0].field?.charmed
   ?units.filter(t=>ready(b,t)&&!t.field?.turnedUntil).sort((a,c)=>c.hp-a.hp).slice(0,2):[];
  return pick(units.filter(t=>ready(b,t)&&stratagemHasEffect(b,s,t)),s,cells,
    t=>t.hp+(t.tacticAim?5000:0),saved);
 }
 if(key==='disrupt'&&lead&&focus==='关羽'){
  const units=stratagemAreaUnits(b,s,0).filter(t=>!turned(b,t)&&stratagemHasEffect(b,s,t));
  return pick(units,s,units.map(spot),t=>1+(near(lead,t)?3:0)+(t.tacticAim?2:0))||chooseStratagemPoint(b,s,0);
 }
 return chooseStratagemPoint(b,s,0);
}
export function playOrder(b,plan){
 if(b.result||b.commandProgress<COMMAND_RESOURCE.capacity)return;
 if(plan.focus==='倾国'&&rank(b,0,'bondCharm')===4&&stratagemAreaUnits(b,STRATAGEMS.disrupt,0).some(t=>turned(b,t)))return;
 const available=battleStratagems(b);
 for(const key of plan.orders.split(' ')){
  if(!available.includes(key)||commandUnavailableReason(b,key))continue;
  const p=aim(b,key,plan.focus);
  if(!p&&key==='disrupt')continue;
  if(!issueCommand(b,key,p))break;
 }
}

function fight(s,plan,observe=()=>{}){
 const b=s.battle,orders=[],enemies=[],aiSides=plan?[1]:[0,1];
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
  if(plan&&!b.result)playOrder(b,plan);
  if(b.enemyCommand.commandSerial!==enemy)record(enemies,b.enemyCommand);
  if(b.commandSerial!==own){record(orders,b);observe(s,'order');}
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
export function challenges(){
 const list=[],byKey=k=>plans.find(p=>p.key===k);
 for(const [team,rival] of [['arrows','lu'],['arrows-ward','lu'],['family-wing','wei'],['family-restore','wei']]){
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
 const folder=join(root,key+'-'+seed);
 const files=new Map();
 const save=(s,kind)=>{
  const raw=JSON.stringify(s);
  validateSave(JSON.parse(raw));
  files.set(kind,raw);
 };
 const watch=kind=>(s,phase)=>{
  if(phase==='setup'){if(kind==='player')save(s,'open');return;}
  if(phase==='report'){save(s,kind);return;}
  if(phase==='start')s.testScenario.openingDeployment=captureScenarioDeployment(s.battle);
  recordScenarioFrame(s);
 };
 const result=audit(plan,seed,reverse,{auto:watch('auto'),player:watch('player')},rival);
 mkdirSync(folder,{recursive:true});
 for(const [kind,raw] of files)writeFileSync(join(folder,kind+'.json'),raw);
 return result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const mode=process.argv[2];
 if(mode==='--export')console.log(JSON.stringify(exportLineup(process.argv[3]||'tao')));
 else{
  const jobs=mode==='--duels'?duels():mode==='--challenges'?challenges():cases().filter(([p])=>!mode||p.key===mode);
  if(!jobs.length)throw Error('没有对应的阵容');
  for(const args of jobs)console.log(JSON.stringify(audit(...args)));
 }
}
