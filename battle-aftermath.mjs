import {battleWounded,FACTIONS} from './engine.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {OFFICER_FATE_RULES} from './data/design/officer-fate-rules.mjs';
import {factionHasMainCity} from './city-classification.mjs';

// Called after actual troop/wound writeback, before officer fates and army cleanup.
// Historical battle wounds remain unchanged; this receipt records their transfer.
export function settleCapturedWounded(s,r){
 if(r.woundedCapture)return r.woundedCapture;
 if(!r.battle.result)return null;
 const b=r.battle,receipt={rate:OFFICER_FATE_RULES.woundedCaptureRate,available:0,received:0,transfers:[]};
 r.woundedCapture=receipt;
 const winner=b.result?.winner;
 if(winner===undefined||winner===null||r.diplomaticCeasefire)return receipt;
 const actual=u=>{
  if(u.isDecoy||u.cityGuard||u.retreatDispatched||u.status==='withdrawn'||u.arrivalConfirmed===false||(u.arrivalTick||0)>b.tick)return null;
  const army=s.armies.find(a=>a.id===u.armyId&&!a.disbanded),unit=army?.units.find(v=>v.id===u.id);
  return unit?{battle:u,unit}:null;
 };
 const receivers=b.sides[winner].units.filter(u=>u.hp>0).map(actual).filter(Boolean).sort((a,b)=>a.unit.id.localeCompare(b.unit.id));
 const pool=r.kind==='siege'&&receivers.length&&(winner!==r.attackSide||factionHasMainCity(s,b.sides[winner].faction))&&s.cities?.find(c=>c.id===r.cityId);
 if(pool)receipt.poolCityId=pool.id;
 const donors=b.sides[1-winner].units.map(actual).filter(Boolean).sort((a,b)=>a.unit.id.localeCompare(b.unit.id));
 for(const donor of donors){
  const available=Math.min(battleWounded(donor.battle),donor.unit.wounded);
  receipt.available+=available;
  let remaining=Math.floor(available*receipt.rate);
  for(const receiver of receivers){
   const amount=pool?remaining:Math.min(remaining,Math.max(0,troopCapacity(receiver.unit)-receiver.unit.troops-receiver.unit.wounded));
   if(!amount)continue;
   donor.unit.wounded-=amount;if(!pool)receiver.unit.wounded+=amount;remaining-=amount;receipt.received+=amount;
   receipt.transfers.push({from:donor.unit.id,to:receiver.unit.id,fromArmyId:donor.battle.armyId,toArmyId:receiver.battle.armyId,amount});
   if(!remaining)break;
  }
 }
 return receipt;
}

// Keep the raw battlefield casualty totals for conservation. Account separately
// for this engagement's patients retained by each participating faction.
export function woundPoolFaction(record){
 const receipt=record.woundedCapture,winner=record.battle.result.winner;
 if(!receipt.poolCityId||winner===null)return null;
 return receipt.poolFaction||(winner===record.attackSide?record.armies[0]?.faction:record.armies.find(a=>a.defense)?.faction)||record.battle.sides[winner].faction;
}
export function battleWoundCustody(record,carried){
 const receipt=record.woundedCapture,byFaction=new Map();
 const totals=record.battle.sides.map(()=>0);
 function credit(side,faction,n){
  byFaction.set(faction,(byFaction.get(faction)||0)+n);
  totals[side]+=n;
 }
 for(const [side,team] of record.battle.sides.entries()){
  for(const u of team.units){
   if(u.isDecoy||u.cityGuard)continue;
   const faction=record.armies.find(a=>a.id===u.armyId)?.faction||team.faction;
   const out=receipt.transfers.filter(t=>t.from===u.id).reduce((n,t)=>n+t.amount,0);
   const incoming=receipt.poolCityId?0:receipt.transfers.filter(t=>t.to===u.id).reduce((n,t)=>n+t.amount,0);
   credit(side,faction,Math.min(Math.max(0,battleWounded(u)-out+incoming),carried(u,faction)));
  }
 }
 if(receipt.poolCityId&&receipt.received){
  const winner=record.battle.result.winner;
  credit(winner,woundPoolFaction(record),receipt.received);
 }
 return {totals,byFaction};
}

// Older reports recorded transfers and officer outcomes separately. Use only
// evidence from that engagement when reopening them, never today's city stocks.
export function restoreReportedWounds(s){
 // A legacy activity can outlive the detailed record. Its original injury
 // count cannot establish how many patients returned.
 if(s.campaign.archive?.length){
  const records=new Set(s.campaign.battles.map(r=>r.id));
  for(const node of s.campaign.activity.nodes){
   const result=node.result;
   if(node.category!=='battle'||!result.stats||result.stats.retainedWounded!==undefined||records.has(result.battleId))continue;
   result.stats.retainedWounded=null;
   node.text=node.text.replace(/，伤兵\d+，阵亡/,'，阵亡');
  }
 }
 for(const r of s.campaign.battles){
  if(!r.settled||r.report.stats.every(st=>st.retainedWounded!==undefined))continue;
  const fate=new Map(s.campaign.personnelEvents.filter(e=>e.id===r.id+':'+e.officerId).map(e=>[e.officerId,e]));
  for(const n of s.campaign.activity.nodes)if(n.sourceId==='personnel:'+r.id+':'+n.officerId)
   fate.set(n.officerId,{type:n.phase,text:n.text});
  const {totals,byFaction}=battleWoundCustody(r,(u,faction)=>{
   const event=fate.get(u.id);
   const winner=r.battle.result.winner;
   // A friendly siege garrison admitted its patients before officer fates.
   if(r.kind==='siege'&&winner!==null&&r.woundedCapture.poolCityId&&woundPoolFaction(r)===faction
    &&r.armies.some(a=>a.id===u.armyId&&a.location===r.cityId&&!a.travel))return Infinity;
   if(event&&(['DEAD','CAPTIVE'].includes(event.type)||event.text.includes('无可归城池')))return 0;
   return Infinity;
  });
  r.report.stats.forEach((st,i)=>st.retainedWounded=totals[i]);
  for(const n of s.campaign.activity.nodes)if(n.category==='battle'&&n.result.battleId===r.id&&n.result.stats){
   const retained=byFaction.get(n.faction)||0;
   n.result.stats.retainedWounded=retained;
   n.text=n.text.replace(/，伤兵\d+，阵亡/,'，收回伤兵'+retained+'，阵亡').replace('。接收敌方伤兵','。其中接收敌方伤兵');
  }
 }
}

export function validWoundedCapture(r){
 const receipt=r.woundedCapture,b=r.battle,int=n=>Number.isSafeInteger(n)&&n>=0;
 if(!receipt||receipt.rate!==OFFICER_FATE_RULES.woundedCaptureRate||!int(receipt.available)||!int(receipt.received)||!Array.isArray(receipt.transfers))return false;
 const winner=b.result?.winner;
 if(receipt.poolFaction!==undefined&&(!receipt.poolCityId||!Object.hasOwn(FACTIONS,receipt.poolFaction)))return false;
 if(receipt.poolCityId!==undefined&&(r.kind!=='siege'||receipt.poolCityId!==r.cityId))return false;
 if(winner===null||winner===undefined||r.diplomaticCeasefire)return !receipt.available&&!receipt.received&&!receipt.transfers.length;
 const donors=new Map(b.sides[1-winner].units.map(u=>[u.id,u])),receivers=new Map(b.sides[winner].units.map(u=>[u.id,u])),used=new Map();
 let total=0;
 for(const t of receipt.transfers){
  const from=donors.get(t.from),to=receivers.get(t.to);
  if(!from||!to||from.armyId!==t.fromArmyId||to.armyId!==t.toArmyId||!int(t.amount)||!t.amount||to.hp<=0||[from,to].some(u=>u.isDecoy||u.cityGuard||u.retreatDispatched||u.status==='withdrawn'||u.arrivalConfirmed===false||(u.arrivalTick||0)>b.tick))return false;
  total+=t.amount;used.set(t.from,(used.get(t.from)||0)+t.amount);
 }
 return total===receipt.received&&receipt.received<=Math.floor(receipt.available*receipt.rate)&&receipt.available<=b.sides[1-winner].units.reduce((n,u)=>n+battleWounded(u),0)&&[...used].every(([id,n])=>n<=Math.floor(battleWounded(donors.get(id))*receipt.rate));
}

export function woundedCaptureMarkup(receipt){return receipt?.received?`<p class="battle-wounded-capture">胜方接收敌方伤兵 ${receipt.received.toLocaleString('zh-CN')} 人，仍须休养恢复。</p>`:'';}
