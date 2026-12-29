import {equippedTreasureIds,validTreasureLoadout} from './treasure-equipment.mjs';
import {validEquipment,emptyEquipment} from './troop-equipment.mjs';
import {armyFrontlineCapacity} from './army-trait-rules.mjs';
import {validRetreatAt} from './battle-retreat.mjs';
import {chooseArmyAdvisor,makeOfficer,TACTICS} from './battle-roster.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {TROOPS} from './unit-stats.mjs';
import {BATTLE_TERRAINS} from './battlefield.mjs';
import {troopCapacity} from './troop-capacity.mjs';
import {BATTLE_MAPS} from './data/design/battle-maps.mjs';
import {validateMapDocument} from './battle-map-document.mjs';
import {validateArrivalDependencies} from './reinforcement-arrival.mjs';
import {validateBattleEvents} from './battle-events.mjs';
import {highestAptitudeTroop,battleTroopTypes} from './troop-choice.mjs';

export function defaultCustomBattle(){
  const entry=id=>({id,type:highestAptitudeTroop(OFFICER_BY_ID[id],battleTroopTypes('land')),troops:3000,level:5});
  return {battleKind:'field',gateHp:12000,terrain:'land',seed:521306,ownTroopBudget:30000,ownTeam:[entry('cao')],enemyTeam:[entry('shao')]};
}
export const customParticipants=d=>[...(d.ownTeam||[]),...(d.enemyTeam||[]),...(d.reinforcements||[]).flatMap(a=>a.team||[])];
export const customSideEntries=(d,side)=>[...(d[side===0?'ownTeam':'enemyTeam']||[]),...(d.reinforcements||[]).filter(a=>a.side===side).flatMap(a=>a.team)];
export const customTroopBudget=d=>d.ownTroopBudget??customSideEntries(d,0).reduce((n,u)=>n+u.troops,0);
export const customReserveTroops=d=>customTroopBudget(d)-customSideEntries(d,0).reduce((n,u)=>n+u.troops,0);
export function customBattleTotals(d,side){
 const key=side===0?'ownTeam':'enemyTeam',reinforcements=(d.reinforcements||[]).filter(a=>a.side===side),main=d[key]||[];
 return {units:main.length+reinforcements.reduce((n,a)=>n+a.team.length,0),troops:main.reduce((n,u)=>n+u.troops,0)+reinforcements.reduce((n,a)=>n+a.team.reduce((n,u)=>n+u.troops,0),0),reinforcementUnits:reinforcements.reduce((n,a)=>n+a.team.length,0),reinforcementTroops:reinforcements.reduce((n,a)=>n+a.team.reduce((n,u)=>n+u.troops,0),0),armies:1+reinforcements.length};
}
export function validateCustomBattle(draft){
 if(!draft||!Object.hasOwn(BATTLE_TERRAINS,draft.terrain))throw Error('请选择有效地形');
 const mapData=draft.mapData?validateMapDocument(draft.mapData):null;
 if(mapData&&(mapData.id!==draft.mapId||mapData.terrain!==draft.terrain)||!mapData&&draft.mapId&&(!Object.hasOwn(BATTLE_MAPS,draft.mapId)||BATTLE_MAPS[draft.mapId].terrain!==draft.terrain))throw Error('战役地图与地形不一致');
 if(!Number.isSafeInteger(draft.seed)||draft.seed<0||draft.seed>0xffffffff)throw Error('种子须为 0～4294967295 的整数');
 const battleKind=draft.battleKind??'field',limit=draft.limit??480,shieldPercent=draft.shieldPercent??20,holdUntil=draft.holdUntil??0,waves=draft.waves??[],reinforcements=draft.reinforcements??[];
 if(!['field','defense','siege'].includes(battleKind))throw Error('请选择有效战役场景');
 if(draft.gateHp!==undefined&&(!Number.isInteger(draft.gateHp)||draft.gateHp<1||draft.gateHp>1000000))throw Error('城门耐久须为1～1000000');
 if(!Number.isInteger(limit)||limit<1||limit>2000)throw Error('战斗时限须为1～2000日');
 if(!Number.isInteger(shieldPercent)||shieldPercent<0||shieldPercent>100)throw Error('开场护盾须为0～100%');
 if(!Number.isInteger(holdUntil)||holdUntil<0||holdUntil>limit||holdUntil>0&&battleKind==='field')throw Error('坚守目标仅用于守城，且不能超过时限');
 if(!Array.isArray(waves)||waves.length>4||waves.some((w,i)=>!w||!Number.isInteger(w.count)||w.count<1||!Number.isInteger(w.tick)||w.tick<0||w.tick>=limit||i>0&&w.tick<waves[i-1].tick))throw Error('援军批次、数量或到达时间无效');
 if(!Array.isArray(reinforcements)||reinforcements.length>Object.keys(OFFICER_BY_ID).length-2)throw Error('援军军团配置无效');
 function team(entries,name,main=true){
  if(!Array.isArray(entries)||entries.length<1||entries.length>10)throw Error(name+'须选 1～10 支部队');
  for(const u of entries){
   if(!u||!Object.hasOwn(OFFICER_BY_ID,u.id)||TROOPS[u.type]?.category!=='troop')throw Error(name+'武将或兵种无效');
   if(!Number.isInteger(u.level)||u.level<1||u.level>10)throw Error('武将等级须为 1～10');
   const cap=troopCapacity({...OFFICER_BY_ID[u.id],level:u.level});
   if(!Number.isInteger(u.troops)||u.troops<1000||u.troops>cap)throw Error(OFFICER_BY_ID[u.id].name+'兵力须为 1000～'+cap);
   if(u.formation!==undefined&&!['front','middle','back','left','right'].includes(u.formation))throw Error('部队位置无效');
   if(u.retreatAt!==undefined&&!validRetreatAt(u.retreatAt))throw Error('撤离设置无效');
   if(u.first!==undefined&&typeof u.first!=='boolean')throw Error('首发设置无效');
   if(!validTreasureLoadout(u))throw Error('宝物无效');
   if(u.equipment!==undefined&&!validEquipment(u.equipment))throw Error('携带装备无效');
  }
  if(main&&entries.every(u=>u.first===false))throw Error('至少需要一支首发部队');
  return entries.map(({id,type,troops,level,formation,first,retreatAt,equipment,treasureId,treasureIds})=>({id,type,troops,level,treasureIds:[...equippedTreasureIds({treasureId,treasureIds})],equipment:structuredClone(equipment||emptyEquipment()),...(retreatAt!==undefined?{retreatAt}:{}),...(formation!==undefined?{formation}:{}),...(first!==undefined?{first}:{})}));
 }
 function roles(value,units){
  if(value&&Object.keys(value).some(key=>!['leader','advisor'].includes(key)))throw Error('只支持军团长和军师');
  if(!value||!units.some(u=>u.id===value.leader)||!units.some(u=>u.id===value.advisor))throw Error('军团长和军师必须来自本军团');
  return {leader:value.leader,advisor:value.advisor};
 }
 const result={...(draft.mapId?{mapId:draft.mapId}:{}),...(mapData?{mapData}:{}),limit,shieldPercent,waves:waves.map(({count,tick})=>({count,tick})),reinforcements:[],...(holdUntil?{holdUntil}:{}),battleKind,gateHp:draft.gateHp??12000,terrain:draft.terrain,seed:draft.seed};
 for(const key of ['ownTeam','enemyTeam']){
  result[key]=team(draft[key],key==='ownTeam'?'我军':'敌军');
  if(draft[key+'Roles'])result[key+'Roles']=roles(draft[key+'Roles'],result[key]);
  if(draft[key+'Tactic']!==undefined){if(!Object.hasOwn(TACTICS,draft[key+'Tactic']))throw Error('全军策略无效');result[key+'Tactic']=draft[key+'Tactic'];}
 }
 if(waves.reduce((n,w)=>n+w.count,0)>customReserveEntries(result,'enemyTeam').length)throw Error('增援批次只能从敌军后备中选队');
 result.reinforcements=reinforcements.map((a,i)=>{
  if(!a||![0,1].includes(a.side)||typeof a.name!=='string'||!a.name.trim().length||a.name.length>24||/[<>"'&]/.test(a.name))throw Error('援军阵营或名称无效');
  const c=a.arrivalCondition;let arrival;
  if(c!==undefined){
   if(!c||!['unit-defeated','army-defeated'].includes(c.type)||a.tick!==undefined)throw Error('援军到达条件无效，请选择时间或条件');
   const field=c.type==='unit-defeated'?'unitId':'armyId';
   if(typeof c[field]!=='string')throw Error('请选择援军到达条件的目标');
   arrival={arrivalCondition:{type:c.type,[field]:c[field]}};
  }else{
   if(!Number.isInteger(a.tick)||a.tick<0||a.tick>=limit)throw Error('援军到达时间须早于战斗时限');
   arrival={tick:a.tick};
  }
  const entries=team(a.team,'援军军团',false),appointments=a.roles||customRoles({ownTeam:entries,seed:draft.seed},'ownTeam');
  if(a.tactic!==undefined&&!Object.hasOwn(TACTICS,a.tactic))throw Error('援军策略无效');
  return {side:a.side,...arrival,name:a.name.trim(),team:entries,roles:roles(appointments,entries),...(a.tactic?{tactic:a.tactic}:{})};
 });
 const treasures=customParticipants(result).flatMap(equippedTreasureIds);
 if(new Set(treasures).size!==treasures.length)throw Error('同一宝物不能重复加入双方或援军');
 const ids=customParticipants(result).map(u=>u.id);
 if(new Set(ids).size!==ids.length)throw Error('同一武将不能重复加入军团或双方，请更换重复武将');
 validateArrivalDependencies(result);
 result.events=validateBattleEvents(draft.events,limit);
 if((mapData||BATTLE_MAPS[result.mapId])?.deployment==='naval'&&(battleKind!=='field'||customParticipants(result).some(u=>!u.equipment.ship)))throw Error('仅舰船地图须用于野战，双方及援军全部部队均须携船');
 if(mapData&&battleKind!=='field'&&[1,12].some(x=>['water','rock'].includes(mapData.tiles[4][x])))throw Error('攻城地图两侧城门格须为可通行岸地');
 result.ownTroopBudget=draft.ownTroopBudget??customBattleTotals(result,0).troops;
 if(!Number.isSafeInteger(result.ownTroopBudget)||result.ownTroopBudget<1000||result.ownTroopBudget>10000000)throw Error('我方总预备兵须为1000～10000000的整数');
 if(customReserveTroops(result)<0)throw Error('我方兵力超过总预备兵：已编制 '+customBattleTotals(result,0).troops+' 人，总额 '+result.ownTroopBudget+' 人');
 return result;
}
export function swapCustomBattle(input){
 const d=structuredClone(input);if((d.waves||[]).length)throw Error('请先移除敌军预备队批次，再交换双方');
 const available=customReserveTroops(d);
 for(const suffix of ['', 'Roles','Tactic'])[d['ownTeam'+suffix],d['enemyTeam'+suffix]]=[d['enemyTeam'+suffix],d['ownTeam'+suffix]];
 for(const army of d.reinforcements||[]){army.side=1-army.side;const c=army.arrivalCondition;if(c?.type==='army-defeated'&&['a1','a2'].includes(c.armyId))c.armyId=c.armyId==='a1'?'a2':'a1';}
 for(const event of d.events||[])event.side=1-event.side;
 d.ownTroopBudget=customBattleTotals(d,0).troops+available;
 if(d.battleKind==='defense')d.battleKind='siege';else if(d.battleKind==='siege')d.battleKind='defense';
 return validateCustomBattle(d);
}
export function customFrontlineCapacity(draft,key){const id=draft[key+'Roles']?.leader??draft[key]?.[0]?.id;return armyFrontlineCapacity({leader:id});}
export function customReserveEntries(draft,key){const cap=customFrontlineCapacity(draft,key);return (draft[key]||[]).filter((u,i)=>!(u.first??i<cap));}
export function customRoles(draft,key){return draft[key+'Roles']??{leader:draft[key][0].id,advisor:chooseArmyAdvisor({leader:draft[key][0].id,units:draft[key].map(u=>({...makeOfficer(u.id,u.troops,0,Number.isInteger(u.level)&&u.level>=1&&u.level<=10?u.level:1),type:u.type}))})??null};}
