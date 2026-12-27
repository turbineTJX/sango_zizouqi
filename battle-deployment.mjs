import {syncCombatForm} from './battle-combat-form.mjs';
import {canOccupy,blockedTerrain,terrainAt} from './battlefield.mjs';
import {frontlineCapacity,validFrontline} from './army-trait-rules.mjs';

export function previewBattlePlacement(b,unitId,x,y){
 if(!b)return {error:'请选择战场'};
 const error=placeBattleUnit(b,unitId,x,y,0,false);
 if(error)return {error};
 const swapped=b.sides[0].units.find(u=>u.id!==unitId&&u.status==='active'&&u.x===x&&u.y===y);
 return {battleId:b.id,unitId,x,y,swapId:swapped?.id||null};
}

// One placement operation for the UI and either background controller.
export function benchBattleUnit(b,u){
 u.status='reserve';u.x=-1;u.y=-1;
 syncCombatForm(b,u);
}
export function deployBattleUnit(b,unitId,x,y,side=0){
 return placeBattleUnit(b,unitId,x,y,side,true);
}
function placeBattleUnit(b,unitId,x,y,side,apply){
 if(!b||b.deploymentLocked||b.tick!==0||b.result)return '开战后位置锁定，暂停也不能移动部队';
 if(![0,1].includes(side))return '请选择本方军团';
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<(side?9:0)||x>(side?13:4)||y<0||y>=8)return '请放在本方布阵区';
 if(blockedTerrain(b,x,y))return '城门所在格不能布置部队';
 const unit=b.sides[side].units.find(u=>u.id===unitId&&['active','reserve'].includes(u.status)&&u.hp>0);
 if(unit&&((unit.arrivalTick||0)>b.tick||unit.arrivalConfirmed===false))return '援军尚未抵达，不能上阵';
 if(!unit)return '请选择本方部队';
 if(!canOccupy(b,unit,x,y))return terrainAt(b,x,y)==='water'?'这支部队未携船，不能布置在水面':'该地形不能布置部队';
 const occupied=b.sides.flatMap(s=>s.units).find(u=>u.status==='active'&&u.x===x&&u.y===y&&u!==unit);
 if(occupied?.side===1-side)return '不能与敌军重叠';
 if(occupied&&unit.status==='active'&&!canOccupy(b,occupied,unit.x,unit.y))return '交换后的部队不符合水陆限制';
 if(unit.status==='reserve'){
  const starters=b.sides[side].units.filter(u=>u.status==='active'&&u.hp>0&&u!==occupied);
  starters.push(unit);
  if(!validFrontline(b,side,starters)){
   const capacity=frontlineCapacity(b,side);
   if(starters.length>capacity)return `首发名额已满（${capacity}队），请选择场上的部队换下，或先将一队移至后备席`;
   return '第七个首发名额仅限奸雄所属军团，请选择其他首发部队换下';
  }
 }
 if(!apply)return null;
 if(occupied){
  if(unit.status==='reserve')benchBattleUnit(b,occupied);
  else {occupied.x=unit.x;occupied.y=unit.y;syncCombatForm(b,occupied);}
 }
 unit.status='active';unit.x=x;unit.y=y;
 syncCombatForm(b,unit);
 return null;
}
