// As in audit-player-lineups, only the test driver reads the player's plan.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {nationalScenario,BUILTIN_SCENARIOS} from '../national-scenarios.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {emptyRelations,withOfficerLibrary} from '../officer-catalog.mjs';
import {validateSave} from '../engine.mjs';
import {s11Lineups} from '../data/design/s11-lineups.mjs';
import {audit,validation,faceOff} from './audit-player-lineups.mjs';

const source=nationalScenario(BUILTIN_SCENARIOS.find(s=>s.name==='血色衣冠').id).customDocument.officerLibrary;
const plans=s11Lineups(source.officers);
function withTeams(teams,run){
 const ids=teams.flatMap(p=>p.roster.map(u=>u.id));
 // Never borrow an opposing officer, including a reserve.
 const officers=source.officers.filter(o=>ids.includes(o.id)).map(o=>({...o,relations:emptyRelations()}));
 assert.equal(officers.length,ids.length,teams.map(p=>p.key).join(' vs '));
 return withOfficerLibrary({...emptyOfficerLibrary(),officers},run);
}
if(process.argv[2]==='--switches'){
 // Compare the same two versions on both sides, using the original three validation seeds.
 const byKey=new Map(plans.map(p=>[p.key,p]));
 for(const [main,variant,rival] of [
  ['family','family-broken','lu'],['family-wing','family-restore','lu'],
  ['caoRide','caoRide-ma','lu'],['caoRide','caoRide-ma','family'],['caoRide','caoRide-ma','kong-bolt'],
  ['wei','wei-budget','lu'],['sima-veteran','sima-veteran-line','lu'],
  ['sima-veteran','sima-veteran-line','charm'],['arrows','arrows-ward','charm']
 ]){
  const foe=byKey.get(rival);
  for(const key of [main,variant]){
   const p=byKey.get(key);
   const results=withTeams([p,foe],()=>[0,1].map(side=>validation.filter(seed=>{
    const r=side?faceOff(foe,p,seed):faceOff(p,foe,seed);
    return r.winner===side;
   }).length));
   console.log(key,'vs',rival,'left/right',...results);
  }
 }
}else exportTrials();

function exportTrials(){
 const target=process.argv[2]||'.local/s11-lineups',seed=Number(process.argv[3]||validation[0]);
 const report=[],pad=n=>String(n).padStart(2,'0');
 mkdirSync(target,{recursive:true});
 let group=0,variant=0;
 for(const plan of plans){
  if(plan.key===plan.id){group++;variant=0;}
  const file=pad(group)+'-'+pad(variant++)+' '+plan.name+' · '+plan.title+'.json';
  // Only these eight historical people are needed to replay the fight. The fixed
  // Yuan Shao control is from the base roster, just like the Three Kingdoms audit.
  const {auto,player}=withTeams([plan],()=>audit(plan,seed,false,{player:(s,phase)=>{
   if(phase!=='setup')return;
   const raw=JSON.stringify(s);
   validateSave(JSON.parse(raw));
   writeFileSync(join(target,file),raw);
  }}));
  report.push({file,reference:plan.reference.name,auto:auto.winner,player:player.winner,full:player.full});
  console.log(plan.key,player.full.join('、'),player.winner,player.hp[0],auto.winner,auto.hp[0]);
 }
 writeFileSync(join(target,'index.txt'),[
  '血色衣冠 · 三国阵容试战',
  '解压后从游戏设置导入单个 JSON。先把原有进度另存。每局停在军议后、开战前。',
  '编号 00 是主阵，后续是同一套的变式。双方各三万人，对手为袁绍军。固定种子 '+seed+'。',
  ...report.map(r=>r.file+'　／　'+r.reference+'　／　首发满档 '+(r.full.join('、')||'无'))
 ].join('\r\n'));
 console.log('plans',report.length,'wins',...['auto','player'].map(k=>report.filter(r=>r[k]===0).length));
}
