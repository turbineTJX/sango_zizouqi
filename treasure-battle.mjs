import {DAY,treasureDays} from './skill-time.mjs';
import {TREASURE_BOND_IDS,validBondBonus,treasureDesign} from './data/design/treasures.mjs';
import {equippedTreasureIds,validTreasureLoadout} from './treasure-equipment.mjs';
export const canBoostBond=d=>d?.kind==='bond'&&validBondBonus(d.bonus)&&TREASURE_BOND_IDS.includes(d.bondId);
// One winning item per wearer and bond. Equal bonuses retain slot order.
export function boostingTreasure(u,id){
 if(!u.treasureId&&!u.treasureIds?.length)return null;
 let item=null,best=0;
 for(const key of equippedTreasureIds(u)){
  const d=treasureDesign(key,u);
  if(d?.bondId===id&&d.bonus>best&&canBoostBond(d)){best=d.bonus;item=key;}
 }
 return item;
}
export function treasureBondPoints(u,id){
 const item=boostingTreasure(u,id);
 return item?treasureDesign(item,u).bonus:0;
}
export function treasureBondBonuses(u){
 const bonuses=[];
 for(const key of equippedTreasureIds(u)){
  const d=treasureDesign(key,u);
  if(canBoostBond(d)&&boostingTreasure(u,d.bondId)===key)bonuses.push({id:d.bondId,points:d.bonus});
 }
 return bonuses;
}
export function withTreasureBonds(u,base){
 if(!u.treasureId&&!u.treasureIds?.length)return base;
 const bonuses=treasureBondBonuses(u);
 if(!bonuses.length)return base;
 const levels={...base};
 for(const {id,points} of bonuses)levels[id]=(base[id]||0)+points;
 return levels;
}
export const treasureBondBonus=u=>treasureBondBonuses(u)[0]||null;
export function grantTreasureEntries(b,units,apply){
 for(const u of units){
  if(u.status!=='active'||u.hp<=0||u.isDecoy)continue;
  for(const id of equippedTreasureIds(u)){
   const d=treasureDesign(id,u);if(d?.kind!=='entry'||u.treasureEntries?.[id])continue;
   const amount=d.fraction?Math.min(d.cap,Math.floor(u.initial*d.fraction)):0;
   (u.treasureEntries??={})[id]={id,tick:b.tick,until:b.tick+DAY*treasureDays(d.steps)+1,amount,removed:false};
   apply(u,d.status,DAY*treasureDays(d.steps),{sourceId:u.id,sourceName:u.name,sourceSkillName:d.name,sourceTreasure:id,...(d.status==='shield'?{amount,source:'treasure:'+id,label:d.name+' · 护盾'}:{}),...(d.status==='ward'?{percent:20}:{})});
  }
 }
}
export function treasureEntryActive(b,u,id){const e=u.treasureEntries?.[id];return !!e&&!e.removed&&e.until>b.tick&&u.status==='active'&&u.hp>0&&!u.isDecoy&&!u.withdrawing&&!u.disengage&&!b.sides[u.side].retreat;}
export function triggerTreasureAid(u,heal){
 if(u.hp<=0||u.hp>u.maxHp*.8||u.withdrawing||u.disengage)return;
 for(const id of equippedTreasureIds(u)){
  const d=treasureDesign(id,u);
  if(d?.effect!=='aid'||u.treasureAid?.[id])continue;
  const n=heal(Math.min(600,Math.floor(u.initial*.06)),d.name);
  if(n>0)(u.treasureAid??={})[id]=n;
 }
}
export function recordTreasureDamage(b,u,target,amount){
 if(!u||!target||!b.sides[u.side]?.units.includes(u)||u.side===target.side||u.isDecoy||target.isDecoy||target.type==='gate'||amount<=0)return;
 u.treasureDamage ||= {};u.treasureDamage[target.id]=(u.treasureDamage[target.id]||0)+amount;
}
export function validTreasureBattle(b,fail){
 const ids=new Set(),units=b.sides.flatMap(s=>s.units);
 for(const u of units){
  fail(validTreasureLoadout(u),'每类仅可装备一件宝物');
  for(const id of equippedTreasureIds(u)){fail(!ids.has(id),'宝物在双方或援军中重复');ids.add(id);}
  if(u.treasureDamage!==undefined)fail(u.treasureDamage&&Object.entries(u.treasureDamage).every(([id,n])=>units.some(v=>v.id===id&&v.side!==u.side&&!v.isDecoy&&v.type!=='gate')&&Number.isSafeInteger(n)&&n>=0),'夺宝贡献记录无效');
  for(const [id,n] of Object.entries(u.treasureAid||{})){
   fail(b.deploymentLocked&&u.bondEntry&&equippedTreasureIds(u).includes(id)&&treasureDesign(id,u)?.effect==='aid'&&Number.isInteger(n)&&n>0&&n<=Math.min(600,Math.floor(u.initial*.06))&&n<=u.healed,'宝物急救记录无效');
  }
  fail(u.treasureEntry===undefined,'旧宝物入场记录无效');
  for(const [id,e] of Object.entries(u.treasureEntries||{})){
   const d=treasureDesign(id,u);fail(equippedTreasureIds(u).includes(id)&&d?.kind==='entry'&&e.id===id&&b.deploymentLocked&&Number.isSafeInteger(e.tick)&&e.tick>=0&&e.tick<=b.tick&&e.tick===u.bondEntry?.tick&&[d.steps,DAY*treasureDays(d.steps)].includes(e.until-e.tick-1)&&typeof e.removed==='boolean','宝物入场记录无效');
   fail(e.amount===(d.fraction?Math.min(d.cap,Math.floor(u.initial*d.fraction)):0),'宝物额度无效');
  }
  for(const id of equippedTreasureIds(u))if(treasureDesign(id,u)?.kind==='entry'&&u.bondEntry)fail(!!u.treasureEntries?.[id],'宝物缺少首次入场记录');
 }
}
