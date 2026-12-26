import {rank,canFight,turned,opponent} from './field-rules.mjs';
import {combatFamily,combatType} from './troop-equipment.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {traitIgnoresZoc} from './trait-mechanics.mjs';
import {hexDistance,hexNeighbors,insideHexGrid} from './hex-grid.mjs';
import {hidden,statusOn,detected} from './battle-status-rules.mjs';
import {bondSwiftEffect} from './bond-state.mjs';

export const isTargetable = (b,u,viewer=null) => (!viewer||canFight(b,viewer,u))&& !statusOn(b,u,'stasis')&&!hidden(b,u,viewer)&&(!u.isDecoy||!detected(b,u));
export function knownOccupiedCells(b,mover,observerSide=mover.side){
  const cells=new Set();
  for(const side of b.sides)for(const unit of side.units){
    if(unit===mover||unit.status!=='active'||unit.hp<=0)continue;
    if(unit.side!==observerSide&&hidden(b,unit,mover))continue;
    cells.add(unit.x+','+unit.y);
  }
  return cells;
}
export const isMelee = u => TROOP_DESIGNS[combatType(u)]?.range===1;
// Physical presence controls adjacent hexes. Disabled or withdrawing troops
// still occupy their hex, but cannot pin another unit in melee.
export function holdsLine(b,u) {
  return isTargetable(b,u)&&isMelee(u)&&u.status==='active'&&u.hp>0&&!u.withdrawing&&!u.disengage&&!b.sides[u.side]?.retreat
    &&!u.isDecoy&&!['stealth','stun','confuse','disrupted'].some(k=>statusOn(b,u,k));
}
export function interceptorsAt(b,u,cell=u,charging=false) {
  if(u.field?.escape>=4&&u.withdrawing||turned(b,u))return [];
  const rangedAttack=!charging&&!isMelee(u)&&!statusOn(b,u,'stealth');
  if(rangedAttack&&combatFamily(u)!=='cavalry')return [];
  const ignoresOrdinary=combatFamily(u)==='cavalry'&&rank(b,u.side,'bondRider')>=5||rangedAttack||traitIgnoresZoc(b,u)||statusOn(b,u,'rapidAdvance')||bondSwiftEffect(b,u)||statusOn(b,u,'phase')&&!statusOn(b,u,'stealth');
  return (b.sides[1-u.side]?.units||[]).filter(e=>!turned(b,e)&&(!opponent(b,u)||opponent(b,u)===e)&&holdsLine(b,e)&&hexDistance(cell,e)===1&&(!ignoresOrdinary||strongInterceptor(e,u)));
}
export const strongInterceptor=(guard,mover)=>combatFamily(guard)==='spear'&&combatFamily(mover)==='cavalry';
// Match live movement guards. A disabled spear, an unrelated duel or
// a decoy in the next hex cannot set up a counterattack.
export function pinningSpear(b,rider,{braced=false,side=1-rider.side}={}){
  if(!b?.sides||combatFamily(rider)!=='cavalry')return;
  return interceptorsAt(b,rider,rider,true).find(g=>g.side===side&&strongInterceptor(g,rider)&&canFight(b,g,rider)&&(!braced||statusOn(b,g,'phalanx')));
}
export function canStrikeFrom(b,u,target,cell=u,charging=false) {
  const guards=interceptorsAt(b,u,cell,charging);
  return !guards.length||guards.some(e=>e.id===target.id);
}
// The display derives coverage from exactly the same ZOC owners as pathfinding.
// Keep counts so overlapping zones remain visible when one owner is disabled.
export function zocCells(b) {
  const cells=new Map();
  for(const side of b.sides)for(const u of side.units)if(holdsLine(b,u)){
    for(const [x,y] of hexNeighbors(u))if(insideHexGrid(x,y)){
      const key=`${x},${y}`,cell=cells.get(key)||{x,y,counts:[0,0],strong:[0,0]};
      cell.counts[u.side]++;if(TROOP_DESIGNS[combatType(u)]?.family==='spear')cell.strong[u.side]++;cells.set(key,cell);
    }
  }
  return [...cells.values()];
}
// Ordered eligibility tiers, before distance/counter/focus scoring. Adjacent
// frontliners pin the attacker; an exposed adjacent target remains attackable.
export function meleeTargetPool(b,u,enemies) {
  const engaged=interceptorsAt(b,u);
  if(engaged.length)return enemies.filter(e=>engaged.some(g=>g.id===e.id));
  if(!isMelee(u)||(traitIgnoresZoc(b,u)||statusOn(b,u,'rapidAdvance')||bondSwiftEffect(b,u))||statusOn(b,u,'phase')||statusOn(b,u,'stealth'))return enemies;
  // A facility cannot pin a troop. Nearby civilian works must not hide an
  // approaching frontliner; exposed buildings still compete by their real value.
  const adjacent=enemies.filter(e=>hexDistance(u,e)===1&&!['building','gate'].includes(e.type));
  if(adjacent.length)return adjacent;
  const front=enemies.filter(e=>holdsLine(b,e)&&hexDistance(u,e)<=2);
  return front.length?[...front,...enemies.filter(e=>['building','gate'].includes(e.type)&&hexDistance(u,e)===1)]:enemies;
}
