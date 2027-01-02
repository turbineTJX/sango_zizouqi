import {dailyRate} from './skill-time.mjs';
import {personalOrder,orderPlan} from './officer-commands.mjs';
import {HEX_GRID,hexCenter,hexDistance,insideHexGrid,sideCell} from './hex-grid.mjs';
import {isTargetable} from './engagement.mjs';
import {CONTROL_STATUSES,STATUS_DEFINITIONS,statusOn} from './battle-status-rules.mjs';
import {traitImmune} from './trait-mechanics.mjs';
import {bondBlocksEffect} from './bond-state.mjs';
export {stratagemScopeText} from './stratagems.mjs';
import {STRATAGEMS,availableBattleCommanders,selectStratagemSource,battleStratagemProfile,outerShieldStrength} from './stratagems.mjs';
import {combinationHasEffect,combinationAiTarget} from './stratagem-combinations.mjs';
import {unitAttributes} from './unit-stats.mjs';
import {combatFamily} from './troop-equipment.mjs';
import {recoverableWounded} from './tactics.mjs';
import {statusFraction} from './tactic-power.mjs';

// The preview and actual burn share the same budget, including enemies outside
// the selected rectangle. This is raw damage before each victim's mitigation.
export function firestormAmount(b,s,profile,side,target){
 const active=units=>units.filter(u=>u.status==='active'&&u.hp>0);
 const power=active(b.sides[side].units).reduce((sum,u)=>sum+unitAttributes(u,b).strategyPower,0);
 const count=active(b.sides[1-side].units).filter(u=>isTargetable(b,u)&&stratagemHasEffect(b,s,u,profile)).length;
 const trapped=['burn','stun'].some(key=>statusOn(b,target,key));
 const factor=trapped?1:s.openGroundFactor;
 const amount=Math.max(0,Math.floor(power*(18/280)*profile.strength*factor/Math.max(1,count)));
 return dailyRate(amount*(1+(combatFamily(target)==='ship'?(s.shipFireBonus||0):0)),s.duration);
}

// Only measure the shield on cast. Later movement never changes its strength.
export function fortifyShield(b,target,profile,point){
 const close=hexDistance(point,target)<=1;
 const strength=close?profile.strength:outerShieldStrength(profile);
 const occupied=(target.statuses?.shield?.layers||[]).reduce((n,l)=>
  n+(l.until>b.tick&&l.source!=='command:'+profile.key?l.amount:0),0);
 return {close,amount:Math.min(target.maxHp-occupied,Math.round(target.maxHp*strength))};
}

export function stratagemHealing(b,target,profile){
 if(!profile)return 0;
 const wounded=recoverableWounded(target);
 const treatment=statusOn(b,target,'plague')?Math.max(0,1-statusFraction(target,'plague',.5)):1;
 const cap=Math.floor(target.maxHp*profile.strength*treatment);
 const amount=wounded*profile.woundedRecovery*treatment;
 // A positive fraction can treat the last wounded soldier, within the hard cap.
 return Math.min(wounded,cap,amount>0?Math.max(1,Math.round(amount)):0);
}

export const AREA_HEIGHT=HEX_GRID.height*2/Math.sqrt(3);
export const areaPosition=u=>{const p=hexCenter(u.x,u.y);return {x:p.x*HEX_GRID.width,y:p.y*AREA_HEIGHT};};
export const isAreaStratagem=s=>['circle','rectangle','unit'].includes(s?.scope?.shape);
export const validStratagemPoint=p=>!!p&&insideHexGrid(p.x,p.y)&&(p.rotation===undefined||p.rotation===0||p.rotation===90);
export function stratagemAreaContains(s,point,u){
 if(!isAreaStratagem(s)||!validStratagemPoint(point)||!insideHexGrid(u.x,u.y))return false;
 if(s.scope.shape==='unit')return point.x===u.x&&point.y===u.y;
 const a=areaPosition(point),b=areaPosition(u),dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y),r=s.scope;
 return r.shape==='circle'?dx*dx+dy*dy<=r.radius*r.radius+1e-9:dx<=(point.rotation===90?r.height:r.width)/2+1e-9&&dy<=(point.rotation===90?r.width:r.height)/2+1e-9;
}
export function stratagemAreaUnits(b,s,side=0){
 return b.sides[s.side===1?1-side:side].units.filter(u=>u.status==='active'&&u.hp>0&&insideHexGrid(u.x,u.y)&&(!s.combination||!u.withdrawing)&&!statusOn(b,u,'stasis')&&(s.side!==1||isTargetable(b,u)));
}
export function stratagemAreaTargets(b,s,point,side=0){
 if(s.scope.anchor==='provider')point=providerStratagemPoint(b,s,side);
 if(!validStratagemPoint(point))return [];
 const units=stratagemAreaUnits(b,s,side).filter(u=>stratagemAreaContains(s,point,u));
 return personalOrder(s.effect)?orderPlan(b,battleStratagemProfile(b,s.effect,side),units,side).map(r=>r.u):units;
}
export const stratagemNeedsCleanse=(b,u)=>Object.keys(STATUS_DEFINITIONS).some(k=>k!=='hunger'&&['debuff','control','damage'].includes(STATUS_DEFINITIONS[k].tone)&&statusOn(b,u,k));
export function stratagemHasEffect(b,s,u,profile=null,point=null){
 if(s.combination){const key=Object.keys(STRATAGEMS).find(k=>STRATAGEMS[k].name===s.name);return combinationHasEffect(b,s,u,profile||battleStratagemProfile(b,key,u.side));}
 if(s.effect==='rapidAdvance'){
  if(!statusOn(b,u,'rapidAdvance'))return true;
  // A short tactical advance can be handed over to the command at close range.
  // A null point asks whether a legal placement exists, before the player aims.
  const active=u.statuses.rapidAdvance;
  if(!active.sourceTactic||point&&hexDistance(point,u)>1)return false;
  const source=profile||battleStratagemProfile(b,'swift',u.side);
  return !!source&&active.until<b.tick+source.duration+1;
 }
 if(s.effect==='magicImmunity')return !statusOn(b,u,'magicImmune');
 if(s.effect==='invincible')return !statusOn(b,u,'invincible');
 if(s.effect==='ambush')return !statusOn(b,u,'stealth');
 if(s.effect==='shield')return (u.statuses?.shield?.layers||[]).filter(l=>l.until>b.tick&&l.amount>0).reduce((n,l)=>n+l.amount,0)<u.maxHp;
 if(s.effect==='cleanse')return stratagemNeedsCleanse(b,u)||!statusOn(b,u,'resolve');
 if(s.effect==='firestorm'&&(u.isDecoy||traitImmune(u,'burn')))return false;
 if(s.side===1&&statusOn(b,u,'magicImmune'))return false;
 if(s.side===1){const key=Object.keys(STRATAGEMS).find(k=>STRATAGEMS[k].name===s.name),source=profile||selectStratagemSource(availableBattleCommanders(b.sides[1-u.side],b.tick),key);if(source&&bondBlocksEffect(b,u,source))return false;}
 if(s.effect==='stun')return !statusOn(b,u,'stun')&&!statusOn(b,u,'resolve')&&!traitImmune(u,'stun');
 if(s.zone)return zoneStatusChoices(b,s,u).length>0;
 if(s.effect==='heal')return stratagemHealing(b,u,profile||battleStratagemProfile(b,'heal',u.side))>0;
 return true;
}
export function zoneStatusChoices(b,s,u){
 if(statusOn(b,u,'magicImmune'))return [];
 return (s.zone?.statuses||[]).filter(key=>!statusOn(b,u,key)&&!traitImmune(u,key)&&!(CONTROL_STATUSES.includes(key)&&statusOn(b,u,'resolve')));
}
// Only placement is optimized; the command priority is decided separately.
// Useful unit count, never troop strength or damage prediction; ties keep stable order.
export function chooseStratagemPoint(b,s,side){
 if(!isAreaStratagem(s))return null;
 const key=Object.keys(STRATAGEMS).find(k=>STRATAGEMS[k].name===s.name),profile=s.combination||personalOrder(s.effect)||s.effect==='heal'?battleStratagemProfile(b,key,side):null;
 if(s.combination&&!profile)return null;
 if(personalOrder(s.effect)){
  const units=stratagemAreaUnits(b,s,side);
  let best=null,count=0;
  const seen=new Set();
  for(let y=0;y<HEX_GRID.rows;y++)for(let x=0;x<HEX_GRID.cols;x++){
   const point={...sideCell({x,y},side),rotation:0};
   const covered=units.filter(u=>stratagemAreaContains(s,point,u));
   const key=covered.map(u=>u.id).join(',');
   if(seen.has(key))continue;
   seen.add(key);
   const plan=orderPlan(b,profile,covered,side,{ai:true});
   const score=s.effect==='fireSignal'?plan.filter(r=>r.ready).length:plan.length;
   if(score>count){best=point;count=score;}
  }
  return best;
 }
 const units=b.sides[s.side===1?1-side:side].units;
 // The automatic placement still counts only fresh advances. A nearby
 // tactical advance is extended incidentally under the same rules as a manual cast.
 const useful=units.filter(u=>u.status==='active'&&u.hp>0&&(!s.combination||!u.withdrawing)&&insideHexGrid(u.x,u.y)&&!statusOn(b,u,'stasis')&&(s.side!==1||isTargetable(b,u))&&
   !(s.effect==='rapidAdvance'&&statusOn(b,u,'rapidAdvance'))&&stratagemHasEffect(b,s,u,profile)&&(!s.combination||combinationAiTarget(b,s,u))&&
   (s.effect!=='firestorm'||!((u.statuses?.burn?.until||0)>b.tick)));
 if(!useful.length)return null;
 if(s.scope.anchor==='provider'){const point=providerStratagemPoint(b,s,side);return point&&useful.some(u=>stratagemAreaContains(s,point,u))?point:null;}
 // Reactive selection must include an afflicted unit while also protecting
 // healthy allies; manual placement may instead be wholly proactive.
 const afflicted=s.effect==='cleanse'?useful.filter(u=>stratagemNeedsCleanse(b,u)):[];
 const centers=useful.map(u=>({x:u.x,y:u.y}));
 for(let y=0;y<HEX_GRID.rows;y++)for(let x=0;x<HEX_GRID.cols;x++)centers.push(sideCell({x,y},side));
 let best=null,count=0;
 for(const center of centers)for(const rotation of s.scope.shape==='rectangle'?[0,90]:[0]){
   const point={...center,rotation};
   if(afflicted.length&&!afflicted.some(u=>stratagemAreaContains(s,point,u)))continue;
   const covered=useful.filter(u=>stratagemAreaContains(s,point,u)).length;
   if(covered>count){best=point;count=covered;}
 }
 return best;
}
export function providerStratagemPoint(b,s,side=0){
 const key=Object.keys(STRATAGEMS).find(k=>STRATAGEMS[k].name===s.name),profile=battleStratagemProfile(b,key,side);
 const u=profile&&b.sides[side].units.find(u=>u.id===profile.id&&u.status==='active');
 return u?{x:u.x,y:u.y,rotation:0}:null;
}
