import {FIELD_BONDS,CORE_BOND_OFFICERS} from './data/design/field-bonds.mjs';
import {MOVES} from './data/design/battle-branches.mjs';
import {boostingTreasure,canBoostBond} from './treasure-battle.mjs';
import {treasureDesign} from './data/design/treasures.mjs';
import {equippedTreasureIds} from './treasure-equipment.mjs';
import {pointsOf} from './field-rules.mjs';
import {insideHexGrid} from './hex-grid.mjs';

const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const keys=(obj,allowed)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>allowed.includes(k));
const sideKeys='order full receipts relief fire shield charmed charged second intercepts innerGate'.split(' ');
const flags='wing basic melee ambush forest heroine half revived disarmSafe hostile'.split(' ');
const timers={turnedUntil:8,standUntil:8,poisonUntil:9,branchAt:6,boltAt:3,fireTick:0,disarmUntil:5,counterAt:0};
const unitKeys=[...flags,...Object.keys(timers),'order','front','used','contacts','pending','duel','debated','escape','poisonLoss'];
export function validFieldBonds(b,side,strategic=false){
 const a=side.field;
 if(!b.deploymentLocked)return !a&&side.units.every(u=>!u.field);
 const entered=side.units.filter(u=>u.bondEntry&&!u.isDecoy);
 if(!keys(a,sideKeys)||a.order!==entered.length||!unique(entered.map(u=>u.field?.order)))return false;
 const all=b.sides.flatMap(s=>s.units),find=id=>all.find(t=>t.id===id);
 const idList=Object.keys(FIELD_BONDS);
 if(!keys(a.full,idList)||!keys(a.receipts,idList))return false;
 for(const [id,f] of Object.entries(a.full)){
  if(!keys(f,['tick','members','confiscated'])||!integer(f.tick,b.tick)||!unique(f.members)||f.members.length<2)return false;
  const holders=f.members.map(key=>entered.find(u=>u.id===key));
  if(holders.some(u=>!u||u.bondEntry.tick>f.tick||!pointsOf(u)[id]))return false;
  if(CORE_BOND_OFFICERS[id]&&!holders.some(u=>pointsOf(u)[id]===2))return false;
  // A conquered side can lose its loadout after reaching the top tier.
  let bonus=holders.some(u=>boostingTreasure(u,id,pointsOf(u)[id]));
  if(f.confiscated!==undefined){
   const c=f.confiscated;
   if(!strategic||!keys(c,['owner','item','tick'])||!integer(c.tick,b.tick)||c.tick<f.tick)return false;
   const owner=holders.find(u=>u.id===c.owner),d=treasureDesign(c.item,b);
   if(!owner||d?.bondId!==id||!canBoostBond(d,pointsOf(owner)[id])||all.some(u=>equippedTreasureIds(u).includes(c.item)))return false;
   bonus=true;
  }
  if(holders.reduce((sum,u)=>sum+pointsOf(u)[id],Number(bonus))<=FIELD_BONDS[id].actions.length)return false;
 }
 for(const r of Object.values(a.receipts)){
  if(!keys(r,['count','amount','first','last','actor','targets','text'])||!integer(r.first,r.last)||!integer(r.last,b.tick)||!integer(r.count,100000)||!r.count||
   !integer(r.amount,1e10)||!entered.some(u=>u.id===r.actor)||!Array.isArray(r.targets)||r.targets.length>all.length+1||r.targets.some(id=>!find(id))||typeof r.text!=='string'||r.text.length>500)return false;
 }
 if(a.shield!==undefined&&(!integer(a.shield,Math.max(0,...entered.map(u=>u.initial)))||a.shield&&!a.full.bondTiger))return false;
 if(a.relief!==undefined&&(!a.full.bondRelief||!entered.some(u=>u.id===a.relief&&u.field?.front===-1)||side.bondReserve.starters.includes(a.relief)))return false;
 for(const k of ['charmed','second','charged','innerGate'])if(a[k]!==undefined&&typeof a[k]!=='boolean')return false;
 if(a.charmed&&!a.full.bondCharm||a.second&&!a.full.bondWarlord||a.innerGate&&!a.full.bondFortress)return false;
 if(a.intercepts!==undefined&&!integer(a.intercepts,2))return false;
 if(a.fire&&(!a.full.bondWind||!Array.isArray(a.fire)||!unique(a.fire.map(p=>p.x+','+p.y))||
  a.fire.some(p=>!insideHexGrid(p.x,p.y)||!entered.some(u=>u.id===p.source)||!integer(p.amount,1000000)||!integer(p.until,b.tick+5))))return false;
 for(const u of side.units){
  const f=u.field;
  if(!entered.includes(u)){if(f!==undefined)return false;continue;}
  if(!keys(f,unitKeys)||!integer(f.order,a.order)||!f.order||!Number.isInteger(f.front)||f.front< -1||f.front>13||
   !unique(f.used)||f.used.some(id=>!Object.hasOwn(MOVES,id)))return false;
  if(flags.some(k=>f[k]!==undefined&&typeof f[k]!=='boolean'))return false;
  if(f.heroine&&(u.sex!==1||!a.full.bondHeroine)||f.standUntil&&(!a.full.bondDefiant||!pointsOf(u).bondDefiant)||f.revived&&!a.full.bondMercy)return false;
  if(f.escape!==undefined&&!integer(f.escape,5))return false;
  for(const [k,max] of Object.entries(timers))if(f[k]!==undefined&&!integer(f[k],b.tick+max))return false;
  const enemy=b.sides[1-u.side];
  if(f.poisonLoss!==undefined&&(!integer(f.poisonLoss,Math.min(u.battleDamage,Math.floor(u.initial/4)))||!enemy.field?.full.bondPoison))return false;
  if(f.turnedUntil&&!enemy.field?.charmed)return false;
  if(f.contacts&&(!unique(f.contacts)||f.contacts.some(id=>!find(id))))return false;
  if(f.duel&&(!integer(f.duel.until,b.tick+6)||!enemy.units.some(t=>t.id===f.duel.id&&t.field?.duel?.id===u.id)))return false;
  if(f.debated&&(!pointsOf(u).bondDebate||!enemy.units.some(t=>t.id===f.debated)))return false;
  if(f.pending&&(!keys(f.pending,['repeat','expand','ambush'])||Object.values(f.pending).some(v=>typeof v!=='boolean')||
    f.pending.repeat&&!a.full.bondMusic||f.pending.expand&&!a.full.bondScheme||f.pending.ambush&&!a.full.bondAmbush))return false;
 }
 return true;
}
