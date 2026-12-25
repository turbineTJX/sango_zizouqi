import {MOMENT_BY_OFFICER,DUEL_KINDS,FURY_STEPS,FURY_PERCENT,CONTROL_STEPS} from './data/design/officer-moments.mjs';
import {UPGRADES} from './data/design/battle-branches.mjs';
import {FIELD_BONDS} from './data/design/field-bonds.mjs';
import {rank,contributes,alive,canFight,fieldUnits} from './field-rules.mjs';
import {combatType,combatFamily} from './troop-equipment.mjs';
import {statusOn} from './battle-status-rules.mjs';
import {hexDistance} from './hex-grid.mjs';
import {appendBattleLog} from './battle-log.mjs';

// No RNG, AI planning weights or player-only switches. Resolve the original
// move against the real troops still present at impact, never at aim time.
function prepared(b,u,s){
 const rule=MOMENT_BY_OFFICER[u.id];
 if(!rule||rule.move!==s.id||UPGRADES[u.id]!==s.id||!s.upgrade||s.reflected||s.reprise||
    !u.field||u.field.momentAt!==undefined||!contributes(b,u))return;
 if(rule.requires&&Object.entries(rule.requires).some(([k,n])=>rank(b,u.side,k)<n))return;
 if(rule.bonds.some(k=>rank(b,u.side,k)===FIELD_BONDS[k].actions.length+1))return rule;
}
export function officerMoment(b,u,s,targets,impact,eligible){
 const rule=prepared(b,u,s);
 if(!rule)return;
 const actual=targets.filter(t=>alive(t)&&canFight(b,u,t)&&eligible(t));
 const main=targets[0];
 const kind=rule.kind;
 if(kind==='fire')return actual.length>=3?'fire':undefined;
 if(kind==='control')return actual.length>=2?'control':undefined;
 if(!actual.length)return;
 if(kind==='fury')return combatFamily(u)==='cavalry'?'fury':undefined;
 // An expanded attack can still only cut down its original primary target.
 if(!actual.includes(main)||main.hp>u.hp)return;
 if(kind==='charge'&&u.field.wing&&impact?.movement&&impact.path.length>=2&&combatFamily(main)==='archer')return kind;
 if(kind==='cut'&&combatFamily(u)==='cavalry'&&['confuse','stun','armorBreak','seal'].some(k=>statusOn(b,main,k)))return kind;
 if(kind==='arrow'&&combatType(u)==='longbow'&&hexDistance(u,main)>=5&&
    !fieldUnits(b,main.side).some(t=>hexDistance(t,u)===1))return kind;
}
export function finishOfficerMoment(b,u,s,kind,hit,loss,main,api){
 if(!kind||!hit.length||u.field.momentAt!==undefined)return;
 let effect;
 if(kind==='fire')effect='瞬间命中 '+hit.length+' 队，合计杀伤 '+loss;
 else if(kind==='control'){
  const stopped=[];
  for(const t of hit){
   if(!alive(t))continue;
   const before=t.statuses?.confuse?.until;
   api.confuse(t,CONTROL_STEPS);
   const after=t.statuses?.confuse;
   if(after?.sourceId===u.id&&after.until!==(before??0))stopped.push(t.name+' '+(after.until-b.tick-1)+' 回合');
  }
  if(!stopped.length)return;
  effect='混乱　'+stopped.join('、');
 }else if(kind==='fury'){
  if(!alive(u)||b.result)return;
  if(api.fury(FURY_STEPS)===false)return;
  u.cooldown=0;u.attackCarry=0;
  effect='无双 '+FURY_STEPS+' 回合，减伤 '+FURY_PERCENT+'%，普攻加速、威力翻倍';
 }else if(DUEL_KINDS.includes(kind)){
  if(!hit.includes(main))return;
  effect=(main.hp<=0?'一击击溃':'强袭受阻　')+main.name+'，杀伤 '+api.primaryLoss;
 }else return;
 u.field.momentAt=b.tick;
 api.signal(u,effect,{ongoing:true});
 appendBattleLog(b,(u.side?'敌军':'我军')+' · '+u.name+'「'+s.name+'」'+effect,'event',u.side,'officer');
}
