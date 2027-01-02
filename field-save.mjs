import {workTraitIds} from './work-traits.mjs';
import {DAY} from './skill-time.mjs';
import {FIELD_BONDS,CORE_BOND_OFFICERS,TACTIC_BONDS,fieldBondRank} from './data/design/field-bonds.mjs';
import {MOVES} from './data/design/battle-branches.mjs';
import {officerUpgradeId} from './officer-catalog.mjs';
import {canBoostBond} from './treasure-battle.mjs';
import {treasureDesign} from './data/design/treasures.mjs';
import {equippedTreasureIds,validTreasureLoadout} from './treasure-equipment.mjs';
import {alive,turned,pointsOf,nativePointsOf,partnerIds,mirrorControlDuration} from './field-rules.mjs';
import {insideHexGrid} from './hex-grid.mjs';

const dividedBy=(enemy,tick)=>enemy.units.some(v=>!v.isDecoy&&v.tacticCasts?.silencePlan&&v.bondEntry?.tick<=tick&&workTraitIds(v).includes('division'));
const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
// At most one lower, later fire value can remain for each future tick.
// Older saves have no embers and keep their original expiry.
function validFire(p,tick,entered){
 if(!p||!insideHexGrid(p.x,p.y))return false;
 if(p.embers!==undefined&&(!Array.isArray(p.embers)||!p.embers.length||p.embers.length>4))return false;
 let prev;
 for(const v of [p,...(p.embers??[])]){
  if(!v||!entered.some(u=>u.id===v.source)||!integer(v.amount,1000000)||!integer(v.until,tick+5))return false;
  if(prev&&(v.embers!==undefined||v.until<=prev.until||v.amount>=prev.amount))return false;
  prev=v;
 }
 return true;
}
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
function pointsAt(b,u,tick){
 const lost=u.field?.lostBondItems;
 if(!lost)return pointsOf(u);
 const prior=Object.keys(lost).filter(id=>lost[id]>=tick);
 return pointsOf({...u,treasureIds:[...equippedTreasureIds(u),...prior],treasureDesigns:b.treasureDesigns});
}
// Match the command's nominal duration against the holders at impact. Never
// infer the old rank from survivors or accept a free-form reduced duration.
export function savedStunDuration(b,u,status,duration){
 const ids=status.mirrorMembers;
 if(ids===undefined)return duration;
 const units=b.sides[u.side].units;
 if(!unique(ids)||!ids.length||ids.length>units.length)return NaN;
 let points=0,core=false;
 for(const id of ids){
  const t=units.find(v=>v.id===id&&!v.isDecoy);
  if(!(t?.bondEntry?.tick<=status.castTick))return NaN;
  const n=pointsAt(b,t,status.castTick).bondMirror;
  if(!n)return NaN;
  points+=n;
  if(nativePointsOf(t).bondMirror===2)core=true;
 }
 const rank=fieldBondRank('bondMirror',points,core);
 if(!rank||rank===4&&!status.reflected)return NaN;
 return mirrorControlDuration(duration,rank);
}
// A full bond may drop after impact. Validate the source against the recorded
// activation, not against whoever still happens to be on the field at save.
export function validRushAdvance(side,u,tick){
 return officerUpgradeId(u.id)==='rush'&&u.bondEntry?.tick<=tick&&
  TACTIC_BONDS.rush.bonds.some(id=>side.field?.full?.[id]?.tick<=tick);
}
const keys=(obj,allowed)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>allowed.includes(k));
const sideKeys='order full receipts relief fire shield charmed charged second intercepts innerGate'.split(' ');
const flags='wing basic melee ambush forest heroine half revived disarmSafe hostile volley'.split(' ');
const timers={turnedAt:0,turnedUntil:DAY,dividedAt:0,standUntil:8,pursuitUntil:DAY,poisonUntil:9,branchAt:6,boltAt:3,fireTick:0,disarmUntil:5,counterAt:0,mightAt:0};
const unitKeys=[...flags,...Object.keys(timers),'order','front','used','contacts','pending','duel','debated','escape','poisonLoss','lostBondItems'];
export function validFieldBonds(b,side,strategic=false){
 const a=side.field;
 if(!b.deploymentLocked)return !a&&side.units.every(u=>!u.field);
 const entered=side.units.filter(u=>u.bondEntry&&!u.isDecoy);
 if(!keys(a,sideKeys)||a.order!==entered.length||!unique(entered.map(u=>u.field?.order)))return false;
 const all=b.sides.flatMap(s=>s.units),find=id=>all.find(t=>t.id===id);
 // A conquest can confiscate several items from different officers in one tick.
 // Only reconstruct historical equipment for validation, never for live ranks.
 const lostIds=new Set();
 for(const u of all){
  const lost=u.field?.lostBondItems;
  if(lost===undefined)continue;
  if(!strategic||!u.bondEntry||u.isDecoy||!lost||typeof lost!=='object'||Array.isArray(lost)||!Object.keys(lost).length)return false;
  const ids=Object.keys(lost);
  if(!validTreasureLoadout({treasureIds:[...equippedTreasureIds(u),...ids]}))return false;
  for(const item of ids){
   if(!canBoostBond(treasureDesign(item,b))||lostIds.has(item)||all.some(v=>equippedTreasureIds(v).includes(item))||
    !integer(lost[item],b.tick)||lost[item]<u.bondEntry.tick)return false;
   lostIds.add(item);
  }
 }
 const at=(u,tick=0)=>pointsAt(b,u,tick);
 const idList=Object.keys(FIELD_BONDS);
 if(!keys(a.full,idList)||!keys(a.receipts,idList))return false;
 for(const [id,f] of Object.entries(a.full)){
  if(!keys(f,['tick','members'])||!integer(f.tick,b.tick)||!unique(f.members)||!f.members.length)return false;
  const holders=f.members.map(key=>entered.find(u=>u.id===key));
  if(holders.some(u=>!u||u.bondEntry.tick>f.tick))return false;
  const partners=partnerIds(holders,id);
  const contributions=holders.map(u=>(at(u,f.tick)[id]||0)+Number(partners.has(u.id)));
  if(contributions.some(n=>!n)||contributions.reduce((a,n)=>a+n,0)<=FIELD_BONDS[id].actions.length)return false;
  if(CORE_BOND_OFFICERS[id]&&!holders.some(u=>nativePointsOf(u)[id]===2))return false;
 }
 const volleys=entered.filter(u=>u.field?.volley);
 if(volleys.length!==(a.receipts.bondDispatch?.count??0)||volleys.length>1&&!a.full.bondDispatch)return false;
 for(const [key,r] of Object.entries(a.receipts)){
  const reward=FIELD_BONDS[key].reward;
  if(key==='bondDispatch'){
   if(!volleys.some(u=>u.id===r?.actor))return false;
  }else if(reward&&(!r||r.count!==1||r.first!==r.last||(!reward.tactical&&!reward.control&&!(r.amount>0))))return false;
  if(!keys(r,['count','amount','first','last','actor','targets','text'])||!integer(r.first,r.last)||!integer(r.last,b.tick)||!integer(r.count,100000)||!r.count||
   !integer(r.amount,1e10)||!entered.some(u=>u.id===r.actor)||!Array.isArray(r.targets)||r.targets.length>all.length+1||r.targets.some(id=>!find(id))||typeof r.text!=='string'||r.text.length>500)return false;
 }
 if(a.shield!==undefined&&(!integer(a.shield,Math.max(0,...entered.map(u=>u.initial)))||a.shield&&!a.full.bondTiger))return false;
 if(a.relief!==undefined&&(!a.full.bondRelief||!entered.some(u=>u.id===a.relief&&u.field?.front===-1)||side.bondReserve.starters.includes(a.relief)))return false;
 for(const k of ['charmed','second','charged','innerGate'])if(a[k]!==undefined&&typeof a[k]!=='boolean')return false;
 if(a.charmed&&!a.full.bondCharm||a.second&&!a.full.bondWarlord||a.innerGate&&!a.full.bondFortress)return false;
 if(side.units.filter(t=>alive(t)&&turned(b,t)).length>1)return false;
 if(a.intercepts!==undefined&&!integer(a.intercepts,2))return false;
 if(a.fire&&(!a.full.bondWind||!Array.isArray(a.fire)||a.fire.some(p=>!validFire(p,b.tick,entered))||
  !unique(a.fire.map(p=>p.x+','+p.y))))return false;
 for(const u of side.units){
  const f=u.field;
  if(!entered.includes(u)){if(f!==undefined)return false;continue;}
  if(!keys(f,unitKeys)||!integer(f.order,a.order)||!f.order||!Number.isInteger(f.front)||f.front< -1||f.front>13||
   !unique(f.used)||f.used.some(id=>!Object.hasOwn(MOVES,id)))return false;
  if(flags.some(k=>f[k]!==undefined&&typeof f[k]!=='boolean'))return false;
  if(f.heroine&&(u.sex!==1||!a.full.bondHeroine)||f.standUntil&&(!a.full.bondDefiant||!at(u).bondDefiant)||f.revived&&!a.full.bondMercy)return false;
  if(f.escape!==undefined&&!integer(f.escape,5))return false;
  for(const [k,max] of Object.entries(timers))if(f[k]!==undefined&&!integer(f[k],b.tick+max))return false;
  const enemy=b.sides[1-u.side];
  if(f.pursuitUntil!==undefined){
   const rec=enemy.field?.receipts?.bondIntrigue;
   if(!rec||!enemy.field.full.bondIntrigue||!rec.targets.includes(u.id)||f.pursuitUntil!==rec.first+DAY)return false;
  }
  if(f.poisonLoss!==undefined&&(!integer(f.poisonLoss,Math.min(u.battleDamage,Math.floor(u.initial/4)))||!enemy.field?.full.bondPoison))return false;
  if(f.turnedAt!==undefined){
   const duration=f.turnedUntil-f.turnedAt;
   if(!(duration>=DAY&&duration<2*DAY)||u.bondEntry.tick>f.turnedAt)return false;
   if(f.dividedAt!==undefined?f.dividedAt!==f.turnedAt:!(enemy.field?.full?.bondCharm?.tick<=f.turnedAt))return false;
   if(duration>DAY&&!dividedBy(enemy,f.turnedUntil-DAY))return false;
  }
  if(f.dividedAt!==undefined){
   if(!dividedBy(enemy,f.dividedAt)||u.bondEntry.tick>f.dividedAt)return false;
   const renewed=f.turnedUntil-DAY;
   if(renewed!==f.dividedAt&&!(renewed>f.dividedAt&&renewed<f.dividedAt+DAY&&enemy.field?.full?.bondCharm?.tick<=renewed))return false;
  }else if(f.turnedUntil&&!enemy.field?.charmed)return false;
  if(f.mightAt!==undefined&&(!a.full.bondMight||a.full.bondMight.tick>f.mightAt||u.bondEntry.tick>f.mightAt))return false;
  if(f.contacts&&(!unique(f.contacts)||f.contacts.some(id=>!find(id))))return false;
  if(f.duel&&(!integer(f.duel.until,b.tick+6)||!enemy.units.some(t=>t.id===f.duel.id&&t.field?.duel?.id===u.id)))return false;
  if(f.debated&&(!at(u).bondDebate||!enemy.units.some(t=>t.id===f.debated)))return false;
  if(f.pending&&(!keys(f.pending,['repeat','expand','ambush'])||Object.values(f.pending).some(v=>typeof v!=='boolean')||
    f.pending.repeat&&!a.full.bondMusic||f.pending.expand&&!a.full.bondScheme||f.pending.ambush&&!a.full.bondAmbush))return false;
 }
 return true;
}
