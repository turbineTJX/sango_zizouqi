// As in audit-player-lineups, only the test driver reads the player's plan.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {nationalScenario,BUILTIN_SCENARIOS} from '../national-scenarios.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {emptyRelations,withOfficerLibrary,officerTemplate} from '../officer-catalog.mjs';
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
if(process.argv[2]==='--openings'){
 // 每个势力在陆战、水战中分别只取第一套本部主阵。不同势力同地形交手，双方交换左右场。
 for(const water of [false,true]){
  const groups=Object.groupBy(plans.filter(p=>p.key===p.id&&!p.recruits.length&&!!p.naval===water),p=>p.faction);
  const pool=Object.keys(groups).sort().map(key=>groups[key][0]);
  const played=new Set();
  const rounds=process.argv[3]==='--holdout'
   ?[[2,741203],[Math.floor((pool.length-1)/2),914623]]
   :[[1,833171],[Math.floor(pool.length/3),552937]];
  for(const [offset,seed] of rounds){
   for(const [i,first] of pool.entries()){
    const other=pool[(i+offset)%pool.length];
    const pair=[first.key,other.key].sort().join('/');
    assert.ok(!played.has(pair),pair);
    played.add(pair);
    withTeams([first,other],()=>{
     for(const [left,right] of [[first,other],[other,first]]){
      const {winner,hp,tick}=faceOff(left,right,seed);
      console.log(JSON.stringify({water,seed,left:left.key,right:right.key,winner,hp,tick}));
     }
    });
   }
  }
 }
}else if(process.argv[2]==='--appointments'){
 // Same eight generals, formations and opponent. Change just the appointed officers and their two orders.
 for(const [key,roles] of [['tang-guard',[2,5]],['han-wall',[5,2]],['han-ride',[0,4]],['qin-line',[1,5]],['song-spear',[3,5]]]){
  const plan=plans.find(p=>p.key===key);
  withTeams([plan],()=>{
   const orders=roles.flatMap(i=>officerTemplate(plan.roster[i].id).stratagems);
   assert.equal(new Set(orders).size,2);
   for(const p of [plan,{...plan,roles,orders:orders.join(' ')}]){
    const runs=validation.map(seed=>audit(p,seed).player);
    console.log(key,p.roles.map(i=>p.roster[i].name).join('、'),p.orders,runs.map(r=>r.hp[0]-r.hp[1]).join(' '));
   }
  });
 }
}else if(process.argv[2]==='--switches'){
 // Compare the same two versions on both sides, using the original three validation seeds.
 const byKey=new Map(plans.map(p=>[p.key,p]));
 for(const [main,variant,rival] of [
  ['tang-guard','tang-guard.raid','qin-line'],['han-wall','han-wall.book','chu-axe'],
  ['han-ride','han-ride.split','song-spear'],['song-bow','song-rush','tang-night']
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
  // Only the members of this historical team are needed to replay the fight. The fixed
  // Yuan Shao control is from the base roster, just like the Three Kingdoms audit.
  const {auto,player}=withTeams([plan],()=>audit(plan,seed,false,{player:(s,phase)=>{
   if(phase!=='setup')return;
   const raw=JSON.stringify(s);
   validateSave(JSON.parse(raw));
   writeFileSync(join(target,file),raw);
  }}));
  report.push({file,force:plan.force,auto:auto.winner,player:player.winner,full:player.full});
  console.log(plan.key,player.full.join('、'),player.winner,player.hp[0],auto.winner,auto.hp[0]);
 }
 writeFileSync(join(target,'index.txt'),[
  '血色衣冠 · 本篇分势力试战',
  '解压后从游戏设置导入单个 JSON。先把原有进度另存。每局停在军议后、开战前。',
  '编号 00 是主阵，后续是同一套的变式。试战不含宝物，水战双方携船。双方各三万人，对手为袁绍军。固定种子 '+seed+'。',
  ...report.map(r=>r.file+'　／　'+r.force+'　／　首发满档 '+(r.full.join('、')||'无'))
 ].join('\r\n'));
 console.log('plans',report.length,'wins',...['auto','player'].map(k=>report.filter(r=>r[k]===0).length));
}
