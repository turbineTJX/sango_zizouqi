import {MOMENT_BY_OFFICER,DUEL_KINDS,GRADES,furyText} from './data/design/officer-moments.mjs';
import {UPGRADES} from './data/design/battle-branches.mjs';
import {FIELD_BONDS} from './data/design/field-bonds.mjs';
import {rank,contributes,alive,canFight,fieldUnits} from './field-rules.mjs';
import {combatType,combatFamily} from './troop-equipment.mjs';
import {statusOn} from './battle-status-rules.mjs';
import {hexDistance} from './hex-grid.mjs';
import {holdsLine} from './engagement.mjs';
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
const openings=['confuse','stun','armorBreak','seal'];
export function officerMoment(b,u,s,targets,impact,eligible){
 const rule=prepared(b,u,s);
 if(!rule)return;
 const actual=targets.filter(t=>alive(t)&&canFight(b,u,t)&&eligible(t));
 const main=targets[0];
 const kind=rule.kind;
 const at=i=>({kind,grade:GRADES[i]});
 if(kind==='fire'){
  if(actual.length<3)return;
  const lit=actual.filter(t=>statusOn(b,t,'burn'));
  return at(lit.length>=3&&lit.some(t=>t.statuses.burn.stacks>=2)?2:lit.length>=2?1:0);
 }
 if(kind==='control'){
  if(actual.length<2)return;
  const front=fieldUnits(b,u.side).filter(a=>a!==u&&holdsLine(b,a));
  const pinned=actual.filter(t=>front.some(a=>canFight(b,a,t)&&hexDistance(a,t)===1));
  return at(pinned.length<2?0:pinned.some(t=>statusOn(b,t,'armorBreak'))?2:1);
 }
 if(kind==='fury'){
  if(!actual.length||combatFamily(u)!=='cavalry')return;
  const advance=u.statuses?.rapidAdvance;
  const swift=(advance?.sources||[advance]).some(v=>v?.sourceCommand==='swift'&&v.until>b.tick);
  const exposed=actual.length>=2||actual.some(t=>openings.some(k=>statusOn(b,t,k)));
  return at(Number(swift)+Number(exposed));
 }
 // An expanded attack can still only cut down its original primary target.
 if(!actual.includes(main))return;
 const enough=i=>100*u.hp>=GRADES[i].troops*main.hp;
 if(!enough(0))return;
 const strike=setup=>at(setup&&enough(2)?2:enough(1)?1:0);
 if(kind==='charge'&&u.field.wing&&impact?.movement&&impact.path.length>=2&&combatFamily(main)==='archer')return strike(impact.path.length>=3);
 if(kind==='cut'&&combatFamily(u)==='cavalry'){
  const count=openings.filter(k=>statusOn(b,main,k)).length;
  if(count)return strike(count>=2);
 }
 if(kind==='arrow'&&combatType(u)==='longbow'&&hexDistance(u,main)>=5&&
    !fieldUnits(b,main.side).some(t=>hexDistance(t,u)===1))return strike(hexDistance(u,main)>=6);
}
export function finishOfficerMoment(b,u,s,{kind,grade},hit,loss,main,api){
 if(!hit.length||u.field.momentAt!==undefined)return;
 let effect;
 if(kind==='fire')effect='瞬间命中 '+hit.length+' 队，合计杀伤 '+loss;
 else if(kind==='control'){
  const stopped=[];
  for(const t of hit){
   if(!alive(t))continue;
   const before=t.statuses?.confuse?.until;
   api.confuse(t,grade.control);
   const after=t.statuses?.confuse;
   if(after?.sourceId===u.id&&after.until!==(before??0))stopped.push(t.name+' '+(after.until-b.tick-1)+' 回合');
  }
  if(!stopped.length)return;
  effect='混乱　'+stopped.join('、');
 }else if(kind==='fury'){
  if(!alive(u)||b.result)return;
  const f=grade.fury;
  if(api.fury(f)===false)return;
  u.cooldown=0;u.attackCarry=0;
  effect='无双 '+f.steps+' 回合，减伤 '+f.percent+'%，'+furyText(f);
 }else if(DUEL_KINDS.includes(kind)){
  if(!hit.includes(main))return;
  effect=(main.hp<=0?'一击击溃':'重击')+main.name+'，杀伤 '+api.primaryLoss;
 }else return;
 u.field.momentAt=b.tick;
 effect=grade.name+' · '+effect;
 api.signal(u,effect,{ongoing:true});
 appendBattleLog(b,(u.side?'敌军':'我军')+' · '+u.name+'「'+s.name+'」'+effect,'event',u.side,'officer');
}
