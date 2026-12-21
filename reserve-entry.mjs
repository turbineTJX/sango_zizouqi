import {canOccupy} from './battlefield.mjs';
import {hexDistance,sideCell,compareSideCells} from './hex-grid.mjs';
import {combatFamily} from './troop-equipment.mjs';
import {isMelee,isTargetable} from './engagement.mjs';
import {isRear} from './unit-stats.mjs';
import {flankAt} from './formation-behavior.mjs';
import {prefersGate} from './battle-formations.mjs';

const council=b=>b&&!b.result&&(!b.deploymentLocked&&b.tick===0||b.reinforcementCouncil==='open');
export const validReserveEntryPoint=(b,u,p)=>p===null||!!p&&Object.keys(p).sort().join(',')==='x,y'&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=(u.side===1?9:0)&&p.x<=(u.side===1?13:4)&&p.y>=0&&p.y<8&&canOccupy(b,u,p.x,p.y);
export function configureReserveEntry(b,id,point,side=0){
 return reserveEntry(b,id,point,side,true);
}
function reserveEntry(b,id,point,side,apply){
 if(!council(b))return '只能在战前会议或援军军议设置入场位置';
 if(![0,1].includes(side))return '请选择本方军团';
 const u=b.sides[side].units.find(u=>u.id===id&&u.status==='reserve'&&u.hp>0&&!u.withdrawing);
 if(!u)return '请选择本方后备部队';
 if(u.arrivalConfirmed===false||(u.arrivalTick||0)>b.tick)return '援军尚未抵达，不能设置入场位置';
 if(!validReserveEntryPoint(b,u,point))return '请选择本方布阵区内符合水陆限制的入场位置';
 if(apply)u.reserveEntry=point&&{x:point.x,y:point.y};
 return null;
}
export function previewReserveEntry(b,id,x,y,side=0){
 if(!b)return {error:'请选择战场'};
 const point=x===null?null:{x,y},error=reserveEntry(b,id,point,side,false);
 return error?{error}:{kind:'entry',battleId:b.id,unitId:id,...(point||{x:null,y:null})};
}
export const defaultReserveEntryPoint=u=>sideCell({x:({front:3,middle:2,back:1,left:3,right:3}[u.formation]??2),y:u.formation==='left'?1:u.formation==='right'?6:3},u.side);
const line=u=>['spear','halberd'].includes(combatFamily(u));
// Among legal cells, preserve the default lane as the tie-breaker. Do not
// inspect the bench, hidden troops, future orders, bonds or the next move.
function reliefCell(b,u,cells,occupied){
 const depth=p=>sideCell(p,u.side).x;
 const present=v=>!v.withdrawing&&!v.disengage&&!b.sides[v.side].retreat;
 const allies=occupied.filter(v=>v.side===u.side&&!v.isDecoy&&present(v));
 const enemies=occupied.filter(v=>v.side!==u.side&&isTargetable(b,v)&&present(v)&&isMelee(v));
 const adjacent=(a,c)=>hexDistance(a,c)===1;
 if(b.siege?.attackerSide===u.side&&u.equipment?.siege){
  const approach=cells.find(p=>prefersGate(b,u,p)&&!enemies.some(e=>adjacent(p,e)));
  if(approach)return approach;
 }
 if(line(u)){
  const rear=allies.filter(a=>!isMelee(a));
  // Cover a shooter in immediate danger. Otherwise avoid accidentally
  // assigning the relief column to permanent guard duty behind a safe bow.
  const rescue=cells.find(p=>rear.some(a=>adjacent(p,a)&&enemies.some(e=>adjacent(p,e)&&hexDistance(a,e)<=2)));
  const advance=p=>!rear.some(a=>adjacent(p,a)&&depth(p)<=depth(a));
  return rescue||cells.find(p=>depth(p)===4&&advance(p))||cells.find(advance);
 }
 const cover=allies.filter(a=>line(a)&&!a.deploymentBehavior?.guardId);
 if(isRear(u)){
  const safe=p=>!enemies.some(e=>adjacent(p,e));
  return cells.find(p=>safe(p)&&cover.some(a=>depth(a)>depth(p)&&Math.abs(a.y-p.y)<=1&&hexDistance(a,p)<=2))
    ||cells.find(safe);
 }
 if(combatFamily(u)==='cavalry'){
  const spears=enemies.filter(e=>combatFamily(e)==='spear');
  const rows=cover.map(a=>sideCell(a,u.side).y);
  return cells.find(p=>depth(p)>=3&&flankAt(sideCell(p,u.side).y,rows)&&!spears.some(e=>hexDistance(e,p)<=2));
 }
}
export function reserveEntryCells(b,u){
 const point=u.reserveEntry||defaultReserveEntryPoint(u);
 const occupied=b.sides.flatMap(s=>s.units).filter(v=>v.status==='active'&&v.hp>0);
 const cells=[];
 for(let y=0;y<8;y++)for(let x=u.side===1?9:0;x<=(u.side===1?13:4);x++){
  if(canOccupy(b,u,x,y)&&!occupied.some(v=>v.x===x&&v.y===y))cells.push({x,y});
 }
 cells.sort((a,c)=>hexDistance(point,a)-hexDistance(point,c)||Math.abs(point.y-a.y)-Math.abs(point.y-c.y)||compareSideCells(a,c,u.side));
 if(!u.reserveEntry&&b.deploymentLocked&&b.tick>0){
  const best=reliefCell(b,u,cells,occupied);
  if(best&&best!==cells[0])cells.unshift(...cells.splice(cells.indexOf(best),1));
 }
 return cells;
}
// Both controllers use the same council operation available to a human.
// Only a live council can take account of current pressure on the line.
export function planReserveEntriesAI(b,side){
 if(!council(b))return;
 for(const u of b.sides[side].units.filter(u=>u.status==='reserve'&&u.hp>0&&u.reserveEntry==null&&u.arrivalConfirmed!==false&&(u.arrivalTick||0)<=b.tick)){
  if(b.deploymentLocked){
   const entry=reserveEntryCells(b,u)[0];
   if(entry){const error=configureReserveEntry(b,u.id,entry,side);if(error)throw Error(error);}
   continue;
  }
  const {x,y}=line(u)?sideCell({x:4,y:3},side):defaultReserveEntryPoint(u);
  const cells=[];
  for(let row=0;row<8;row++)for(let col=side===1?9:0;col<=(side===1?13:4);col++)if(validReserveEntryPoint(b,u,{x:col,y:row}))cells.push({x:col,y:row});
  const approach=p=>u.equipment?.siege&&prefersGate(b,u,p)?1:0;
  cells.sort((a,c)=>approach(c)-approach(a)||hexDistance({x,y},a)-hexDistance({x,y},c)||Math.abs(y-a.y)-Math.abs(y-c.y)||compareSideCells(a,c,side));
  if(cells[0]){const error=configureReserveEntry(b,u.id,cells[0],side);if(error)throw Error(error);}
 }
}
