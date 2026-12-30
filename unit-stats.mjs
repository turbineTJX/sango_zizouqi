import {APTITUDE_LABELS} from './data/design/troops.mjs';
import {rank,baseBonus} from './field-rules.mjs';
import {combatType,combatFamily} from './troop-equipment.mjs';
import {pinningSpear} from './engagement.mjs';
import {statusValue,statusOn,effectiveStatus} from './battle-status-rules.mjs';
import {bondBlocksEffect,bondSwiftEffect} from './bond-state.mjs';
import {passiveAttributes} from './passives.mjs';
import {statusFraction} from './tactic-power.mjs';
import {terrainMoveFactor,unitTerrain,TERRAIN_NAMES} from './battlefield.mjs';
// Shared, derived battle attributes. Never store a second mutable copy in saves.
import {APTITUDE_PERCENT,SHIP_MOVE_PERCENT,TROOP_DESIGNS} from './data/design/troops.mjs';
import {troopAptitude,branchIds} from './tactic-learning.mjs';
import {officerUpgradeId} from './officer-catalog.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {equippedTreasureIds,treasureInSlot} from './treasure-equipment.mjs';
import {treasureDesign} from './data/design/treasures.mjs';
import {eventSupplyPenalty} from './army-supply.mjs';
import {unitFormationCell,formationId,BATTLE_FORMATIONS} from './battle-formations.mjs';
import {FORMATION} from './combat-rules.mjs';
export const TROOPS = structuredClone(TROOP_DESIGNS);
export const isRear=u=>['archer','siege'].includes(combatFamily(u))&&TROOPS[combatType(u)].range>1;
export const ATTRIBUTE_LABELS={attack:'攻击',defense:'防御',move:'移速',range:'射程',siege:'攻城',attackSpeed:'攻速',discipline:'军纪',martialPower:'武技威力',strategyPower:'谋略威力',supportPower:'营务威力'};
export const POLITICS={cao:94,dun:70,liao:78,chu:32,jia:86,yu:95,yuanxia:61,jin:76,shao:81,yan:35,wen:31,he:73,ju:92,tian:90,gao:60};
export const battleSupplyPenalty=(u,b=null)=>Math.max(u.supplyPenalty||0,eventSupplyPenalty(b,u));
const bondStatusNames=new Set(Object.values(BOND_DESIGNS).map(d=>d.name));
export function unitAttributes(u,b=null,{ignoreBonds=false}={}) {
 // A read-only assessment view; combat and player panels keep every real effect.
 if(ignoreBonds)u={...u,bondGrowth:{...u.bondGrowth,levels:{}},statuses:Object.fromEntries(Object.entries(u.statuses||{}).flatMap(([key,s])=>{
  if(s.sources){const sources=s.sources.filter(v=>!bondStatusNames.has(v.sourceSkillName));return sources.length?[[key,{...s,...sources[0],sources}]]:[];}
  return bondStatusNames.has(s.sourceSkillName)?[]:[[key,s]];
 }))};
 const t=TROOPS[combatType(u)],tick=b?.tick||0,side=b?.sides?.[u.side]||{};
 const on=k=>statusOn(b||{tick},u,k);
 const breakdown={},out={breakdown},passives=ignoreBonds?{}:passiveAttributes(b,u);
 const weapon=treasureDesign(treasureInSlot(u,'weapon'),u);
 const soldiers=Math.max(0,!ignoreBonds&&u.field?.standUntil>b?.tick?u.initial:u.hp??u.troops??0);
 const troopAttributes=new Set(['attack','martialPower','strategyPower','supportPower']);
 function stat(key,base,officer,source,mods=[]) {
   // Offense is the sum of current soldiers' contributions, shared by panel and combat.
   if(troopAttributes.has(key)){base=base/3000*soldiers;officer=officer/3000*soldiers;source+=`（现役 ${soldiers} 人）`;}
   mods=[...(passives[key]||[]),...mods];
   if(weapon?.attribute===key)mods.push({label:weapon.name,factor:1+weapon.percent/100});
   let value=base+officer;for(const m of mods)value=m.add!==undefined?value+m.add:value*m.factor;
   value=Math.max(0,value);out[key]=value;breakdown[key]={base,officer,source,modifiers:mods,value};return value;
 }
 const leadership=u.leadership||0,politics=u.politics??65;
 const atk=[],def=[],martial=[],strategy=[],move=[],range=[],discipline=[];
 // City guards and decoys have no officer training.
 if(!u.cityGuard&&!u.isDecoy){
  const grade=troopAptitude(u),percent=APTITUDE_PERCENT[grade];
  const naval=t.family==='ship',label=(naval?'舰船适性 ':'兵种适性 ')+APTITUDE_LABELS[grade];
  if(percent){
   const training={label,factor:1+percent/100};
   atk.push(training);def.push(training);
  }
  if(naval&&SHIP_MOVE_PERCENT[grade])move.push({label,factor:1+SHIP_MOVE_PERCENT[grade]/100});
 }
 const cell=unitFormationCell(b,u);
 if(cell){
  const label=BATTLE_FORMATIONS[formationId(side,u.armyId)].name+'（'+cell.role+'）';
  if(cell.attack)atk.push({label,factor:1+cell.attack/100});
  if(cell.defense)def.push({label,factor:1+cell.defense/100});
 }
 for(const id of equippedTreasureIds(u)){
  const d=treasureDesign(id,u);
  if(d?.effect==='march')move.push({label:d.name,add:FORMATION.hasteMove});
  if(d?.effect==='study')for(const list of [strategy,discipline])list.push({label:d.name,factor:1.1});
 }
 const supplyPenalty=battleSupplyPenalty(u,b);
 if(supplyPenalty){const m={label:'缺粮',factor:1-supplyPenalty};atk.push(m);martial.push(m);strategy.push(m);}
 if((b?.terrain||b?.mapId)&&u.status==='active'){
   const factor=terrainMoveFactor(b,u);
   if(factor!==1)move.push({label:TERRAIN_NAMES[unitTerrain(b,u)]+'行军',factor});
 }
 if(on('bulwark')){def.push({label:'坚阵',factor:1+statusFraction(u,'bulwark',.3)});discipline.push({label:'坚阵',factor:1+statusFraction(u,'bulwark',.2)});move.push({label:'坚阵',factor:.5});}
 if(on('camp'))def.push({label:'营垒',factor:1+statusFraction(u,'camp',.25)});
 if(on('nexus')){strategy.push({label:'阵枢',factor:1+statusFraction(u,'nexus',.2)});discipline.push({label:'阵枢',factor:1+statusFraction(u,'nexus',.2)});}
 if(on('emplaced')){atk.push({label:'架设',factor:1+statusFraction(u,'emplaced',.2)});range.push({label:'架设',add:1});}
 if(on('anchored')||on('emplaced'))move.push({label:on('anchored')?'抛锚':'架设',factor:0});
 if(u.commandBonus){atk.push({label:'主将统率',factor:1+u.commandBonus});def.push({label:'主将统率',factor:1+u.commandBonus});}
 if(u.advisorBonus)strategy.push({label:'军师智力',factor:1+u.advisorBonus});
 if(on('valor'))atk.push({label:'奋战',factor:1+statusFraction(u,'valor',.25)});
 if(on('weaken'))atk.push({label:'疲弱',factor:1-(u.statuses.weaken.fraction??statusFraction(u,'weaken',.2))});
 const debuffFraction=key=>{const s=effectiveStatus(b||{tick},u,key);return s?.fraction??.2*(s?.potency??1);};
 if(on('powerDown')){const m={label:'挫锐',factor:1-debuffFraction('powerDown')};martial.push(m);strategy.push(m);}
 if(on('armorBreak'))def.push({label:'破甲',factor:1-debuffFraction('armorBreak')});
 if(on('disciplineDown'))discipline.push({label:'乱纪',factor:1-debuffFraction('disciplineDown')});
 if(on('rapidAdvance')){
  const advance=effectiveStatus(b||{tick},u,'rapidAdvance');
  if(advance.bondSwiftTier)move.push({label:'突进',factor:1+bondSwiftEffect(b,u).moveBonus});
  else move.push({label:'突进',add:1});
 }
 if(!on('rapidAdvance')&&on('haste'))move.push({label:'疾行（同类不叠加）',add:FORMATION.hasteMove});
 if(on('slow'))move.push({label:'迟滞',factor:1-statusFraction(u,'slow',.5)});
 if(on('phalanx')||on('root')||on('stun'))move.push({label:on('stun')?'眩晕':on('root')?'定身':'方阵',factor:0});
 stat('supportPower',80,politics*1.4+(u.intellect||0)*.6,'政治 × 140% ＋ 智力 × 60%',supplyPenalty?[{label:'缺粮',factor:1-supplyPenalty}]:[]);
 stat('attack',t.attack+6,leadership*1.5,'统率 × 150%',atk);
 stat('defense',t.defense,leadership*.65,'统率 × 65%',def);
 if(t.range>1){const extra=Math.max(on('longRange')?statusValue(u,'longRange','amount'):0,on('emplaced')?1:0,on('anchored')?statusValue(u,'anchored','amount'):0)-(on('shortRange')?statusValue(u,'shortRange','amount'):0);range.length=0;if(extra)range.push({label:'射程状态（同类取最高）',add:Math.max((t.minRange||1)-t.range,extra)});}
 if(!u.formType&&u.equipment?.siege&&t.move>TROOPS[u.equipment.siege].move)move.push({label:'携带兵器',factor:TROOPS[u.equipment.siege].move/t.move});
 if(b?.deploymentLocked&&!ignoreBonds&&u.status==='active'){
  const speed=(key,label,f)=>{const n=baseBonus(b,u.side,key);if(n)move.push({label,factor:1+n*f});};
  if(combatFamily(u)==='cavalry')speed('bondRider','骑将',.10);
  if(u.withdrawing||b.sides[u.side]?.retreat){
   const n=u.field?.escape||0;if(n)move.push({label:'血路',factor:n>=3?1.5:1.25});
  }
  if(b.tick-(u.bondEntry?.tick??-10)<=8)speed('bondVanguard','先锋',.1);
  if(combatFamily(u)==='archer'&&rank(b,u.side,'bondArcher')>=5)range.push({label:'弓将',add:1});
 }
 stat('move',t.move,0,'兵种决定',move);if(out.move>FORMATION.maxMove){breakdown.move.modifiers.push({label:'每回合逐格移动上限',factor:FORMATION.maxMove/out.move});out.move=FORMATION.maxMove;breakdown.move.value=out.move;}stat('range',t.range,0,'兵种决定',range);stat('siege',out.attack*t.siegeFactor,0,`${t.name}攻城系数 × ${Math.round(t.siegeFactor*100)}%（已计入基础）`);
 const intervalFactor=(on('attackHaste')?1-statusValue(u,'attackHaste','fraction'):1)*(on('attackSlow')?1+statusValue(u,'attackSlow','fraction'):1);
 const protectedCharge=officerUpgradeId(u.id)==='breakout'&&branchIds(u.id,combatType(u)).includes('breakout')&&on('rapidAdvance')&&(on('ward')||on('shield'))&&!pinningSpear(b,u,{braced:true});
 const intervals=[{label:'攻速状态',factor:1/intervalFactor}];
 if(protectedCharge)intervals.push({label:'无双',factor:1/.6});
 stat('attackSpeed',1000/(700*t.interval),0,'兵种攻击间隔 '+Math.round(t.interval*700)+' 毫秒',intervals);
 const speedFactors=(passives.attackSpeed||[]).reduce((factor,m)=>factor*(m.factor??1),1);
 const weaponSpeed=weapon?.attribute==='attackSpeed'?1+weapon.percent/100:1;
 out.attackInterval=t.interval*intervalFactor*(protectedCharge ? .6 : 1)/(speedFactors*weaponSpeed);out.minRange=t.minRange||0;
 stat('discipline',t.discipline,politics*.9,'政治 × 90%',discipline);
 stat('martialPower',62,(u.force||0)*2.3,'武力 × 230%',martial);
 stat('strategyPower',62,(u.intellect||0)*2.3,'智力 × 230%',strategy);
 out.controlResistance=Math.min(.6,out.discipline/(out.discipline+150));
 out.damageReduction=1-(on('phalanx')?1-statusFraction(u,'phalanx',.3):1)*(on('ward')?1-effectiveStatus(b||{tick},u,'ward').percent/100:1);
 return out;
}
export function disciplineDuration(b,u,steps){return Math.max(1,Math.round(steps*(1-unitAttributes(u,b).controlResistance)));}
