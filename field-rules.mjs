import {DAY} from './skill-time.mjs';
import {COOPERATION_PERCENT,FIELD_BONDS,fieldBondRank,CORE_BOND_OFFICERS} from './data/design/field-bonds.mjs';
import {battlePartners} from './officer-catalog.mjs';
import {BOND_ASSIGNMENTS} from './data/design/bond-assignments.mjs';
import {treasureBondPoints,withTreasureBonds} from './treasure-battle.mjs';
import {hexDistance} from './hex-grid.mjs';
import {terrainAt} from './battlefield.mjs';
import {combatFamily} from './troop-equipment.mjs';
import {appendBattleLog} from './battle-log.mjs';

export const nativePointsOf=u=>u.bondGrowth?.levels??BOND_ASSIGNMENTS[u.id]??{};
export const pointsOf=u=>withTreasureBonds(u,nativePointsOf(u));
export const alive=u=>u?.status==='active'&&u.hp>0&&!u.isDecoy;
export const turned=(b,u)=>u.field?.turnedUntil>b.tick;
export const allegiance=(b,u)=>turned(b,u)?1-u.side:u.side;
export const contributes=(b,u)=>alive(u)&&!u.withdrawing&&!b.sides?.[u.side]?.retreat&&
 !(u.statuses?.stasis?.until>b.tick)&&!turned(b,u);
export const fieldUnits=(b,side)=>b.sides[side].units.filter(u=>contributes(b,u));
export const inOrder=(a,c)=>(a.field?.order??0)-(c.field?.order??0)||a.id.localeCompare(c.id);
export const heavyFirst=(a,c)=>c.initial-a.initial||inOrder(a,c);
export const weakestFirst=(a,c)=>a.hp-c.hp||inOrder(a,c);
export const ready=(b,u)=>contributes(b,u)&&!['stun','confuse'].some(k=>u.statuses?.[k]?.until>b.tick);
export const inCover=(b,u)=>['hill','forest'].includes(terrainAt(b,u.x,u.y));
// A partner may already contribute points of their own. Count each ID once
// and recheck both ends on the live field, including during a change of sides.
// With no battle argument the caller supplies an eligible preview/history.
export function partnerIds(units,key,b=null){
 const groups=battlePartners[key],ids=new Set();
 if(groups)for(const u of units){
  const peers=groups[u.id];
  if(!peers||!nativePointsOf(u)[key]||b&&!contributes(b,u))continue;
  for(const id of peers)if(units.some(t=>t.id===id&&(!b||contributes(b,t))))ids.add(id);
 }
 return ids;
}
export function rank(b,side,key){
 if(!b?.sides?.[side]||!b.deploymentLocked)return 0;
 let points=0,hasCore=false;
 const units=b.sides[side].units,groups=battlePartners[key];
 let hasLead=false;
 for(let i=0;i<units.length;i++){
  const u=units[i],base=nativePointsOf(u)[key]||0,n=base+treasureBondPoints(u,key);
  if(!n||!contributes(b,u))continue;
  if(points&&units.some((v,j)=>j<i&&v.id===u.id&&contributes(b,v)))continue;
  points+=n;
  if(groups?.[u.id]&&base)hasLead=true;
  if(base===2)hasCore=true;
  if(points>=6&&(hasCore||!CORE_BOND_OFFICERS[key]))break;
 }
 if(hasLead&&points<=FIELD_BONDS[key].actions.length)points+=partnerIds(units,key,b).size;
 return fieldBondRank(key,points,hasCore);
}
export const baseBonus=(b,side,key)=>Math.min(2,Math.max(0,rank(b,side,key)-1));
export const fieldSide=(b,side)=>b.sides[side].field??={order:0,full:{},receipts:{}};
export function receipt(b,side,id,actor,targets,text,amount=0){
 const state=fieldSide(b,side),name=FIELD_BONDS[id].name;
 const rec=state.receipts[id]??={count:0,amount:0,first:b.tick};
 rec.count++;rec.amount+=amount;rec.last=b.tick;
 rec.actor=actor?.id??null;rec.targets=targets.map(t=>t.id);rec.text=text;
 if(actor&&b.effects){
  const t=targets[0]||actor;
  b.effects.push({from:actor.id,to:t.id,fromX:actor.x,fromY:actor.y,x:t.x,y:t.y,side:actor.side,
   troop:actor.formType||actor.type,damage:0,skill:false,phase:'impact',visual:'banner',name:actor.name,label:name,text:name+' · '+text,ongoing:true});
 }
 if((rec.count===1||id==='bondCharm')&&side===0)appendBattleLog(b,name+'　'+(actor?.name||'')+' '+text,'event',side);
}
export function opponent(b,u){
 const du=u.field?.duel;
 if(!du||du.until<=b.tick||!alive(u)||u.withdrawing||turned(b,u))return null;
 return b.sides[1-u.side].units.find(t=>t.id===du.id&&alive(t)&&!t.withdrawing&&!turned(b,t)&&t.field?.duel?.id===u.id)||null;
}
export function canFight(b,u,t){
 if(!t||allegiance(b,u)===allegiance(b,t))return false;
 const d=opponent(b,u);
 return (!d||d===t)&&(!opponent(b,t)||opponent(b,t)===u);
}
export function concealed(b,t,viewer){
 if(!alive(t)||!b.deploymentLocked||!contributes(b,t))return false;
 if(t.field?.ambush&&rank(b,t.side,'bondAmbush')===4)return true;
 const n=rank(b,t.side,'bondTerrain');
 if(n<4||!inCover(b,t))return false;
 const enemies=b.sides[1-t.side].units.filter(e=>alive(e)&&!turned(b,e));
 if(enemies.some(e=>hexDistance(e,t)<=1))return false;
 return n===5||(viewer?hexDistance(viewer,t)>3:!enemies.some(e=>hexDistance(e,t)<=3));
}
export function healLimit(b,u,n){
 if(u.field?.poisonUntil>b.tick||u.field?.pursuitUntil>b.tick)return 0;
 return Math.max(0,Math.floor(n*(1-.2*baseBonus(b,1-u.side,'bondPoison'))));
}
export function siegeCover(b,t){
 const level=rank(b,t.side,'bondSiege');
 if(level<4||!contributes(b,t))return null;
 const guards=fieldUnits(b,t.side).filter(a=>pointsOf(a).bondSiege&&['spear','halberd'].includes(combatFamily(a))&&hexDistance(a,t)<=level-3);
 // One opponent can be held in place. A second contact breaks this
 // guard's cover, without cancelling other eligible guards or gate fire.
 const enemies=fieldUnits(b,1-t.side);
 const source=guards.find(a=>ready(b,a)&&!a.disengage&&
  enemies.filter(v=>hexDistance(a,v)===1&&canFight(b,a,v)).length===1);
 return source?{source,level,factor:level===5?.5:.75}:null;
}
function infantryLine(b,u,family){
 const spear=family==='spear';
 if(!spear&&family!=='halberd')return false;
 if(!ready(b,u)||u.disengage||rank(b,u.side,spear?'bondSpear':'bondHalberd')!==6)return false;
 // Check the actual formation at impact. A bond holder riding with the
 // cavalry still supplies points but cannot fill a place in the spear line.
 let needed=spear?3:1;
 for(const ally of b.sides[u.side].units){
  if(ally===u||combatFamily(ally)!==family||ally.disengage||!ready(b,ally))continue;
  const distance=hexDistance(u,ally);
  if((spear?distance<=3:distance===1)&&--needed===0)return true;
 }
 return false;
}
// Only the strongest applicable cooperation on each side counts. Look up a
// live rank only for an actual provider, so reserves and duplicate IDs follow
// the same rules as the rest of the field catalogue.
function cooperationSpent(b,unit,key,level){
 if(key==='bondDispatch'&&level===4)return !!unit.field?.volley;
 return !!b.sides[unit.side].field?.receipts?.[key];
}
function cooperation(b,unit,opponent,offense,skill,strategy,area,distance,rewards,extra){
 if(offense&&turned(b,unit))return 0;
 const side=unit.side,team=b.sides[side].units;
 let best=0,chosen=null;
 for(const provider of team){
  if(!contributes(b,provider))continue;
  const points=pointsOf(provider);
  for(const key in points){
   if(FIELD_BONDS[key]?.group!=='协力')continue;
   const n=rank(b,side,key);
   if(!n)continue;
   const reward=FIELD_BONDS[key].reward;
   const available=rewards&&!(extra&&reward.tactical)&&reward.kind!=='intercept'&&(n===4||reward.tactical)&&!cooperationSpent(b,unit,key,n);
   if(n<=best&&!available)continue;
   let matches=false;
   if(offense){
    switch(key){
     case 'bondFrontier':matches=unit.hp<opponent.hp;break;
     case 'bondBanner':matches=unit.hp>=unit.initial*.8;break;
     case 'bondStalwart':matches=!skill&&distance===1;break;
     case 'bondOutrider':matches=!skill&&combatFamily(unit)==='cavalry';break;
     case 'bondRaider':matches=!adjacentAlly(b,opponent);break;
     case 'bondDispatch':matches=!skill&&distance>1;break;
     case 'bondInsight':matches=skill&&!area;break;
     case 'bondIntrigue':matches=opponent.hp<=opponent.initial*.5;break;
    }
   }else{
    switch(key){
     case 'bondHomeGuard':matches=unit.hp<opponent.hp;break;
     case 'bondHousehold':matches=adjacentAlly(b,unit);break;
     case 'bondMutualAid':matches=skill&&distance>1;break;
     case 'bondEnvoy':matches=skill&&!area;break;
     case 'bondSupply':matches=unit.hp>=unit.initial*.8;break;
     case 'bondIntegrity':matches=skill&&strategy;break;
     case 'bondCare':matches=unit.hp<=unit.initial*.5;break;
     case 'bondCounsel':matches=skill&&area;break;
    }
   }
   // The tiger shield opens a breach even to a basic attack. The regular
   // damage bonus remains exclusive to single-target tactics.
   const breach=key==='bondInsight'&&n===4&&!skill&&b.sides[opponent.side].field?.shield>0;
   if(!matches&&!breach)continue;
   if(matches)best=Math.max(best,n);
   if(available&&(!chosen||n>chosen.level)&&contributes(b,unit)&&contributes(b,opponent)&&unit.side!==opponent.side){
    chosen={key,unit,opponent,level:n};
   }
   if(chosen?.level===4&&best===4){rewards.push(chosen);return COOPERATION_PERCENT[4]/100;}
   if(!rewards&&best===4)return COOPERATION_PERCENT[4]/100;
  }
 }
 if(chosen)rewards.push(chosen);
 return COOPERATION_PERCENT[best]/100;
}
// Pick from the same pre-hit formation as the damage modifier. Previews never spend a use.
export function settleCooperation(b,rewards,api){
 for(const {key,unit,opponent,level} of rewards){
  const side=unit.side,{name,reward:{group,kind,value,control}}=FIELD_BONDS[key];
  if(cooperationSpent(b,unit,key,level))continue;
  if(kind==='volley'||kind==='pursuit'){
   api.focus(unit,opponent,key,level);
   continue;
  }
  if(kind==='breach'){
   api.breach(unit,opponent,key,level);
   continue;
  }
  // A resisted or reflected control still spends the attempt.
  if(control){
   const applied=api.control(unit,opponent,value,key,name,kind);
   receipt(b,side,key,unit,[opponent],opponent.name+' '+control+(applied?'':'未命中'));
   continue;
  }
  const center=unit;
  const targets=fieldUnits(b,center.side).filter(t=>{
   switch(group){
    case 'army':return true;
    case 'mounted':return combatFamily(t)==='cavalry';
    case 'neighbors':return hexDistance(center,t)===1;
    case 'near':return hexDistance(center,t)<=1;
    default:return t===center;
   }
  });
  const affected=[];
  let total=0;
  for(const t of targets){
   const amount=api[kind](unit,t,value,key,name);
   if(amount>0){affected.push(t);total+=amount;}
  }
  if(!total)continue;
  const label={shield:'护盾 +',heal:'救回伤兵 +',intent:'战意 +'}[kind];
  const who=affected.length===1?affected[0].name:affected.length+' 队合计';
  receipt(b,side,key,unit,affected,who+' '+label+total,total);
 }
}
function adjacentAlly(b,u){
 return b.sides[u.side].units.some(v=>v.id!==u.id&&contributes(b,v)&&hexDistance(u,v)===1);
}
export function fieldMultiplier(b,u,t,{skill=false,strategy=false,area=false,dot=false,extra=false,rewards=null,cover=dot?null:siegeCover(b,t)}={}){
 const own=allegiance(b,u),other=t.side,f=combatFamily(u),g=combatFamily(t);
 // A turned unit can attack former allies but does not inherit the
 // offensive bonuses of the army it temporarily assists.
 const add=(id,k)=>turned(b,u)?1:1+k*baseBonus(b,own,id),reduce=(id,k)=>1-k*baseBonus(b,other,id);
 let m=(u.sex===1?add('bondHeroine',.10):1)*(inCover(b,t)?reduce('bondTerrain',.1):1);
 if(dot)return m*add('bondWind',.25)*reduce('bondIntegrity',.25);
 const distance=hexDistance(u,t);
 m*=(1+cooperation(b,u,t,true,skill,strategy,area,distance,rewards,extra))*(1-cooperation(b,t,u,false,skill,strategy,area,distance,rewards,extra));
 // Infantry and siege cover use only the strongest direct protection.
 const protection=infantryLine(b,t,g)?(g==='spear'?.8:.48):1;
 m*=Math.min(cover?.factor??1,protection);
 if(infantryLine(b,u,f))m*=1.5;
 if(pointsOf(t).bondDefiant)m*=reduce('bondDefiant',.08);
 if(hexDistance(u,t)===1&&pointsOf(t).bondDuel)m*=reduce('bondDuel',.12);
 if(skill)return m*reduce('bondTiger',.06)*(strategy?add('bondStrategist',.08):1)*(area?add('bondScheme',.08):1);
 m*=reduce('bondCharm',.06);
 if(pointsOf(u).bondMight)m*=add('bondMight',.1);
 if(!extra&&!u.field?.basic)m*=add('bondAmbush',.25);
 if(g==='spear')m*=reduce('bondSpear',.1);
 if(hexDistance(u,t)>1)m*=reduce('bondVeteran',.1);
 const branch={ship:'bondFleet',archer:'bondArcher',halberd:'bondHalberd'}[f];
 return branch?m*add(branch,.1):m;
}
export function fieldGuard(b,t){
 const n=rank(b,t.side,'bondTiger');
 if(n<4||!contributes(b,t))return null;
 const [guard,...allies]=fieldUnits(b,t.side).sort(heavyFirst);
 return allies.sort((a,c)=>a.initial-c.initial||inOrder(a,c)).slice(0,n>=5?2:1).includes(t)?guard:null;
}
export function controlBlocked(b,t){
 return t.field?.standUntil>b.tick||rank(b,t.side,'bondTiger')===6&&b.sides[t.side].field?.shield>0;
}
export function mirrorControlDuration(duration,n){
 return n&&duration<DAY?Math.max(1,Math.round(duration*(n===2?.8:.6))):duration;
}
export function statusRule(b,u,key,duration,source,control,reflect){
 if(!b.deploymentLocked)return duration;
 if(control&&controlBlocked(b,u))return 0;
 const n=rank(b,u.side,'bondMirror');
 if(n===4&&!source.reflected){
  const attacker=b.sides[1-u.side].units.find(v=>v.id===source.sourceId&&alive(v));
  if(attacker)reflect(attacker,key,duration,{...source,sourceId:u.id,sourceName:u.name,sourceSkillName:'明镜',reflected:true});
  receipt(b,u.side,'bondMirror',u,attacker?[attacker]:[],attacker?'反制'+attacker.name:'免疫');
  return 0;
 }
 return control?mirrorControlDuration(duration,n):duration;
}
