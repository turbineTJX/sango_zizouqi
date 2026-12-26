// Observe real battles. None of these measurements or rosters feed the game AI.
import {pathToFileURL} from 'node:url';
import {unitFormationCell} from '../battle-formations.mjs';
import {personalTactic} from '../unit-tactics.mjs';
import {plans,parseLineupRoster} from './player-lineups.mjs';
import {audit,faceOff,validation} from './audit-player-lineups.mjs';

export function tempoObserver(){
 const timeline={firstHit:null,frontLoss:null,officers:{}},paid=new Map();
 let own,enemy;
 function observe(state,phase){
  const b=state.battle;
  if(phase==='start'){
   own=new Map(b.sides[0].units.map(u=>[u.id,u]));
   enemy=new Set(b.sides[1].units.map(u=>u.id));
   for(const u of own.values())timeline.officers[u.name]={
    troops:u.initial,front:unitFormationCell(b,u)?.role==='前锋',entry:null,loss:null,casts:[]};
  }
  if(phase!=='step'&&phase!=='start')return;
  for(const u of own.values()){
   const info=timeline.officers[u.name];
   if(u.status==='active')info.entry??=b.tick;
   if(u.status==='defeated'){
    info.loss??=b.tick;
    if(info.front)timeline.frontLoss??=b.tick;
   }
   // Count paid actions only. Reflections, echoes and adjacent splash hits
   // may produce several effects but do not spend another use.
   for(const [id,n] of Object.entries(u.tacticCasts)){
    const key=u.id+'@'+id;
    if(n>(paid.get(key)??0)){
     paid.set(key,n);
     info.casts.push([b.tick,personalTactic(u,id).name]);
    }
   }
  }
  if(timeline.firstHit===null&&b.effects.some(e=>e.phase==='impact'&&e.damage>0&&!e.ongoing&&
   (own.has(e.from)&&enemy.has(e.to)||enemy.has(e.from)&&own.has(e.to))))timeline.firstHit=b.tick;
 }
 return {observe,timeline};
}
// From regular officers to Guan Yu, the three brothers, then their allies.
// positions, appointments and budget. Command availability can change.
const ordinary=parseLineupRoster('严纲/骑/8/43 牵招/枪/6/42 霍弋/枪/1/32 吾彦/枪/4/44 胡质/弩/4/33 王昶/弓/3/34 吾粲/弩/2 于诠/枪/2');
export function benchmarkArmy(n){
 const base=plans.find(p=>p.key==='tao');
 if(![0,1,3,6,8].includes(n))throw Error('不支持的名将席位数');
 return {...base,key:'bench-'+n,roster:base.roster.map((u,i)=>i<n?u:{...u,id:ordinary[i].id,name:ordinary[i].name})};
}
export function compareTempo(key,opponent,seed,{equal=false,duel=false}={}){
 const get=k=>{
  const plan=k.startsWith('bench-')?benchmarkArmy(Number(k.slice(6))):plans.find(p=>p.key===k);
  if(!plan)throw Error('未知阵容 '+k);
  return equal?{...plan,roster:plan.roster.map(u=>({...u,troops:3750}))}:plan;
 };
 const a=get(key),b=get(opponent);
 if(a.roster.some(u=>b.roster.some(t=>t.id===u.id)))throw Error('对阵武将重名');
 const left=tempoObserver(),right=tempoObserver();
 const summarize=(r,observer)=>({winner:r.winner,hp:r.hp,tick:r.tick,orders:r.orders,peaks:r.peaks,damage:r.damage,...observer.timeline});
 const match={key,opponent,seed,equal};
 if(duel)return {...match,duel:summarize(faceOff(a,b,seed,left.observe),left)};
 const r=audit(a,seed,false,{auto:left.observe,player:right.observe},b);
 return {...match,auto:summarize(r.auto,left),player:summarize(r.player,right)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [a,b,seed,...flags]=process.argv.slice(2);
 if(!a||!b||!Number.isSafeInteger(Number(seed??validation[0])))throw Error('用法 node scripts/audit-battle-tempo.mjs fire tigers 88103 [--equal] [--duel]');
 for(const [key,rival] of [[a,b],[b,a]])console.log(JSON.stringify(compareTempo(key,rival,Number(seed??validation[0]),{equal:flags.includes('--equal'),duel:flags.includes('--duel')})));
}
