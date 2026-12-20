import {rank} from './field-rules.mjs';
import {appendBattleLog} from './battle-log.mjs';
export const validRetreatAt=value=>value===null||Number.isSafeInteger(value)&&value>=0;
export const retreatLabel=value=>value===null?'不自动撤离':`剩余兵力 ≤ ${value} 人`;
export function beginUnitRetreat(b,u){
 if(u.withdrawing||u.status!=='active'||u.hp<=0||b.sides[u.side].retreat)return false;
 if(u.retreatAt===null||!validRetreatAt(u.retreatAt)||u.hp>u.retreatAt)return false;
 if(u.field)u.field.escape=rank(b,u.side,'bondEscape');
 u.withdrawing=true;u.disengage=null;u.action='撤离';
 appendBattleLog(b,`${u.name}剩余兵力 ${Math.round(u.hp)}，达到撤离人数 ${u.retreatAt}，开始撤离。`);
 return true;
}
