// Test fixture only. Neither side's planner imports the roster or the candidates.
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {parseLineupRoster,plans} from './player-lineups.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {faceOff,audit,recordLineup,validation} from './audit-player-lineups.mjs';

export const flank={
 key:'flank',form:'wings',roles:[1,2],orders:'fortify swift',focus:'吕布',
 roster:parseLineupRoster('吕布/骑/10/41 孙坚/枪/3/42 公孙康/弩/2/31 太史慈/骑/4/40 典韦/枪/4/44 赵云/枪/3/43 严白虎/戟/2 纪灵/戟/2')
};

// Keep the seat, including any office and targeted order assigned to it.
// The engine still checks available orders if a replacement holds office.
export function swapOfficer(plan,outgoing,incoming){
 const officer=OFFICER_CATALOG.find(u=>u.name===incoming);
 const i=plan.roster.findIndex(t=>t.name===outgoing);
 if(!officer||i<0||plan.roster.some((u,j)=>j!==i&&u.id===officer.id))throw Error('武将不存在或与本队重名');
 const roster=plan.roster.map((t,j)=>i===j?{...t,name:officer.name,id:officer.id}:{...t});
 return {...plan,key:plan.key+'-'+officer.id,roster,focus:plan.focus===outgoing?incoming:plan.focus};
}

export function swapCases(base=flank,outgoing='吕布',candidates=['吕布','张飞','马超'],opponents=['sima-veteran','caoRide','fire','fire-fa','family','charm','halberds']){
 const batch=candidates.map(name=>swapOfficer(base,outgoing,name)),cases=[];
 for(const key of opponents){
  const rival=plans.find(t=>t.key===key);
  if(!rival||batch.some(p=>p.roster.some(u=>rival.roster.some(t=>u.id===t.id))))throw Error('对手不存在或双方武将重名 '+key);
  for(const p of batch)for(const seed of validation)cases.push([p,rival,seed]);
 }
 return cases;
}
export function compareSwap([plan,rival,seed],folder){
 const run=watch=>({
  ...audit(plan,seed,false,watch?{auto:watch('auto'),player:watch('player')}:{},rival),
  left:faceOff(plan,rival,seed,watch?.('match')),
  right:faceOff(rival,plan,seed)
 });
 if(!folder)return run();
 return recordLineup(join(folder,plan.key+'-vs-'+rival.key+'-'+seed),run);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const save=process.argv.includes('--export');
 for(const args of swapCases())console.log(JSON.stringify(compareSwap(args,save&&args[2]===validation[0]?'work/swaps':null)));
}
