import {DAY} from './skill-time.mjs';
import {rank,fieldSide,fieldUnits,pointsOf,ready,alive,opponent,receipt,weakestFirst,inOrder,canFight,controlBlocked} from './field-rules.mjs';
import {gainFieldIntent,kindle} from './field-events.mjs';
import {hexDistance as distance,hexNeighbors,hexBeyond} from './hex-grid.mjs';
import {combatFamily,carriedWeaponTactic} from './troop-equipment.mjs';
import {isTargetable,interceptorsAt,strongInterceptor,pinningSpear,holdsLine} from './engagement.mjs';
import {openCell} from './battlefield.mjs';
import {hasStatus} from './battle-status-effects.mjs';
import {unitAttributes} from './unit-stats.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';

const closest=u=>(a,c)=>distance(u,a)-distance(u,c)||inOrder(a,c);
const enemies=(b,u)=>b.sides[1-u.side].units.filter(t=>alive(t)&&isTargetable(b,t,u)).sort(closest(u));
const adjacent=(u,t)=>distance(u,t)===1;
const inRange=(u,t,s)=>distance(u,t)>=(s.minRange||1)&&distance(u,t)<=s.range;
const free=(b,u)=>!['root','phalanx','stun','confuse'].some(k=>hasStatus(b,u,k));
const fan=(u,t,targets)=>[t,...targets.filter(a=>a!==t&&adjacent(u,a)&&adjacent(t,a))];
export function pushBack(b,u,t,steps,stun,api){
 const pos={x:t.x,y:t.y};
 if(!alive(t)||!adjacent(u,t)||hasStatus(b,t,'resolve')||hasStatus(b,t,'phalanx')||controlBlocked(b,t))return false;
 let count=0;
 for(let i=1;i<=steps;i++){
  const p=hexBeyond(u,pos,i);
  if(!openCell(b,p.x,p.y,t))break;
  api.move(t,p);count++;
 }
 if(count<steps&&stun)api.control(u,t,3,'stun','先锋');
 return !!count||count<steps&&stun&&hasStatus(b,t,'stun');
}
// Supporting attacks never recruit another wave or bypass range, duels or concealment.
export function focusSupport(b,u,t,key,level,api){
 const volley=key==='bondDispatch',full=level===4;
 const allies=fieldUnits(b,u.side).filter(a=>{
  if(a===u||!ready(b,a)||a.disengage||a.movementAim||a.tacticAim||a.field.disarmUntil>b.tick||hasStatus(b,a,'disarm'))return false;
  if(!isTargetable(b,t,a)||!inRange(a,t,unitAttributes(a,b)))return false;
  return volley?distance(a,t)>1:distance(a,t)<=2;
 }).sort(closest(t)).slice(0,Math.min(2,level-1));
 if(!allies.length&&!full)return;
 const antiCavalry=full&&volley&&combatFamily(t)==='cavalry';
 let effect='';
 if(volley)u.field.volley=true;
 if(full&&volley){
  allies.push(u);
  const duration=antiCavalry?DAY:DAY/4;
  effect=api.control(u,t,duration,'stun','齐射')?'眩晕':'眩晕未命中';
 }else if(full){
  t.field.pursuitUntil=b.tick+DAY;
  effect='禁疗 1 天';
 }
 const label=volley?'跟射':'追击';
 receipt(b,u.side,key,u,[t],[t.name,effect,allies.length?allies.length+' 队'+label:''].filter(Boolean).join(' '));
 return ()=>{
  const fired=[];
  let damage=0;
  for(const a of allies){
   if(!alive(t))break;
   if(!ready(b,a)||!isTargetable(b,t,a))continue;
   damage+=api.hit(a,t,antiCavalry?3:1,{cooperation:true});
   fired.push(a.name);
  }
  const rec=fieldSide(b,u.side).receipts[key];
  rec.text=[t.name,effect,fired.length?fired.join('、')+label+'，伤害 '+damage:''].filter(Boolean).join(' ');
  rec.amount+=damage;
 };
}
function attackGroup(b,u,id,targets,api,scale,options={}){
 let total=0;const hits=[];
 for(const t of targets){
  if(!alive(t)||!alive(u)||!canFight(b,u,t))continue;
  const n=api.hit(u,t,typeof scale==='function'?scale(t):scale,options);
  if(n>0){total+=n;hits.push(t);}
 }
 if(hits.length){
  const action=id==='bondRelief'?'追击，战意 −40，':id==='bondAmbush'?'追射，':'';
  receipt(b,u.side,id,u,hits,action+'命中 '+new Set(hits).size+' 队，伤害 '+total,total);
 }
 return total;
}
function branchAttack(b,u,id,targets,api,power=1){
 if(!targets.length||u.field.branchAt>b.tick)return;
 u.field.branchAt=b.tick+6;
 const scale=power*Math.min(1,2/targets.length);
 // The spear holding the rider does not give itself a follow-up bonus.
 // Recheck at impact, as the blocker may be disabled or tied up in a duel.
 const thrust=t=>combatFamily(t)==='cavalry'&&interceptorsAt(b,t,t,true)
  .some(g=>g!==u&&g.side===u.side&&strongInterceptor(g,t)&&canFight(b,g,t))?scale*1.5:scale;
 attackGroup(b,u,id,targets,api,id==='bondSpear'?thrust:scale);
}
function ride(b,u,targets,api){
 if(!free(b,u)||interceptorsAt(b,u,u,true).some(e=>strongInterceptor(e,u)))return;
 const step=u.side?-1:1;
 for(const first of targets.filter(t=>adjacent(u,t)&&(t.x-u.x)*step>=0).sort((a,c)=>(c.x-a.x)*step)){
  const line=[first];
  let end=hexBeyond(u,first);
  const second=targets.find(t=>t.x===end.x&&t.y===end.y);
  if(second){
   if(strongInterceptor(second,u))continue;
   line.push(second);end=hexBeyond(u,first,2);
  }
  if(!openCell(b,end.x,end.y,u)||strongInterceptor(first,u))continue;
  branchAttack(b,u,'bondRider',line,api);
  if(alive(u)&&openCell(b,end.x,end.y,u))api.move(u,end);
  return;
 }
}
export function fieldAction(b,u,api){
 if(!u.field||!ready(b,u)||u.disengage||u.movementAim)return;
 const type=combatFamily(u),id={archer:'bondArcher',spear:'bondSpear',ship:'bondFleet',cavalry:'bondRider'}[type];
 const crossbow=rank(b,u.side,'bondEngineer')===4&&!(u.field.boltAt>b.tick);
 const special=id&&rank(b,u.side,id)===6&&!(u.field.branchAt>b.tick);
 if(!special&&!crossbow)return;
 const targets=enemies(b,u);
 if(crossbow&&targets.length&&distance(u,targets[0])<=4){
  u.field.boltAt=b.tick+3;attackGroup(b,u,'bondEngineer',[targets[0]],api,.7,{pierce:true});
 }
 if(!special||!alive(u))return;
 const legal=targets.filter(alive),s=unitAttributes(u,b);
 if(type==='spear')branchAttack(b,u,id,legal.filter(e=>distance(u,e)<=2),api);
 if(type==='ship')branchAttack(b,u,id,legal.filter(e=>inRange(u,e,s)),api);
 if(type==='cavalry'&&!u.tacticAim)ride(b,u,legal,api);
 if(type==='archer'&&!legal.some(t=>adjacent(u,t))){
  // A friendly unit in contact gives the archers a target beyond their range.
  // Test eligibility before picking the weakest, so an unreachable rear unit
  // never prevents a volley at an exposed front line.
  const observers=fieldUnits(b,u.side).filter(a=>a!==u&&ready(b,a)&&!a.disengage);
  const supported=t=>observers.some(a=>adjacent(a,t)&&canFight(b,a,t));
  const t=legal.filter(t=>inRange(u,t,s)||distance(u,t)>s.range&&supported(t)).sort(weakestFirst)[0];
  if(t)branchAttack(b,u,id,[t,t],api,distance(u,t)>=4&&!supported(t) ? .55 : 1);
 }
}
const exposed=(b,t)=>['stun','confuse','armorBreak','seal','burn'].some(key=>hasStatus(b,t,key));
function champion(b,u,target,level){
 if(level<4||pinningSpear(b,u))return false;
 const [lead,second]=fieldUnits(b,u.side).sort((a,c)=>c.force-a.force||inOrder(a,c));
 // Follow a genuine contact, never a disabled or disengaging ally nearby.
 return u===lead||level===5&&u===second&&(hasStatus(b,u,'rapidAdvance')||exposed(b,target)||
  ready(b,lead)&&!lead.disengage&&adjacent(lead,target)&&canFight(b,lead,target));
}
function sweep(b,u,main,targets,api,counter=false){
 const advancing=hasStatus(b,u,'rapidAdvance');
 const scale=t=>(counter ? .5 : 1)*(advancing||exposed(b,t)?1.5:t===main?1:.6);
 const damage=attackGroup(b,u,'bondMight',targets,api,scale);
 if(damage)api.heal(u,Math.floor(damage/4),'猛将');
}
export function fieldCounter(b,u,t,api,damage){
 if(!t.field||!ready(b,t)||!adjacent(u,t))return;
 // A shield-only hit can still trigger the halberd branch below.
 if(damage>0&&canFight(b,t,u)&&!t.disengage&&!hasStatus(b,t,'disarm')&&!(t.field.disarmUntil>b.tick)
    &&t.field.mightAt!==b.tick&&rank(b,t.side,'bondMight')===5&&champion(b,t,u,5)
    &&unitAttributes(t,b).range===1){
  const near=enemies(b,t).filter(e=>adjacent(t,e));
  if(near.length>=2){t.field.mightAt=b.tick;sweep(b,t,u,near,api,true);}
 }
 if(combatFamily(t)!=='halberd'||rank(b,t.side,'bondHalberd')!==6||t.field.branchAt>b.tick)return;
 branchAttack(b,t,'bondHalberd',enemies(b,t).filter(a=>adjacent(t,a)),api);
}
export function contactEvents(b,u,api){
 if(!u.field||!ready(b,u))return;
 const f=u.field,near=enemies(b,u).filter(t=>adjacent(u,t));
 if(!f.duel&&pointsOf(u).bondDuel&&rank(b,u.side,'bondDuel')===4){
  const t=near.find(t=>t.field&&!t.field.duel&&!t.withdrawing);
  if(t){
   const until=b.tick+(hasStatus(b,u,'rapidAdvance')||exposed(b,t)?6:3);
   f.duel={id:t.id,until};t.field.duel={id:u.id,until};
   u.disengage=t.disengage=null;
   receipt(b,u.side,'bondDuel',u,[t],'单挑 '+t.name);
  }
 }
 if(combatFamily(u)!=='archer')return;
 const n=rank(b,u.side,'bondVeteran');
 const t=near.find(t=>!f.contacts?.includes(t.id));
 f.contacts=near.map(t=>t.id);
 if(!t||n<4||f.counterAt===b.tick||n===4&&f.counterAt!==undefined||!free(b,u)||u.movementAim)return;
 const retreat=hexNeighbors(u).map(([x,y])=>({x,y})).filter(p=>(p.x-u.x)*(u.side?1:-1)>0&&openCell(b,p.x,p.y,u)&&
  !enemies(b,u).some(e=>adjacent(p,e))).sort((a,c)=>distance(c,t)-distance(a,t))[0];
 if(!retreat)return;
 f.counterAt=b.tick;
 attackGroup(b,u,'bondVeteran',[t],api,1);
 if(alive(u))api.move(u,retreat);
}
export function movingShot(b,u,api){
 if(!ready(b,u)||u.cooldown>0||combatFamily(u)!=='archer'||rank(b,u.side,'bondVeteran')!==5)return;
 const stats=unitAttributes(u,b),t=enemies(b,u).find(t=>inRange(u,t,stats));
 if(t)api.basic(u,t);
}
// Read the opening before the first blow. Its own knockback, confusion or
// intent income cannot start a second attack on that same blow.
export function pursuit(b,u,t,type=combatFamily(u)){
 const relief=b.sides[u.side].field?.relief===u.id&&u.intent>=80&&rank(b,u.side,'bondRelief')===4;
 const ambush=type==='archer'&&pointsOf(u).bondAmbush&&!adjacent(u,t)&&
  ['seal','stun','confuse'].some(k=>hasStatus(b,t,k))&&rank(b,u.side,'bondAmbush')>=3;
 if(!(relief||ambush)||!alive(t)||!ready(b,u)||u.disengage||!canFight(b,u,t)||hasStatus(b,t,'invincible'))return;
 const guard=b.sides[u.side].units.some(a=>a!==u&&ready(b,a)&&adjacent(a,t)&&holdsLine(b,a)&&canFight(b,a,t));
 if(guard)return relief?'bondRelief':'bondAmbush';
}
export function beforeBasic(b,u,t){
 if(!u.field)return {};
 const type=combatFamily(u),ship=type==='ship',n=rank(b,u.side,ship?'bondFleet':'bondHalberd');
 const group=ship||type==='halberd';
 const stats=unitAttributes(u,b);
 let extra=[];
 if(group&&n>=4&&!t.isDecoy){
  const options=enemies(b,u).filter(e=>e!==t&&inRange(u,e,stats));
  extra=(ship||n===6?options:fan(u,t,options).slice(1)).slice(0,ship?Math.min(2,n-3):n===6?5:n-3);
 }
 const might=rank(b,u.side,'bondMight');
 const double=champion(b,u,t,might);
 const first=!u.field.basic,melee=adjacent(u,t),vanguard=rank(b,u.side,'bondVanguard');
 const knock=u.field.front>=0&&melee&&(vanguard===4&&first&&stats.range===1&&u.field.front===0||
   vanguard===5&&!u.field.melee&&u.field.front<2);
 const victims=knock?(vanguard===4?[t]:fan(u,t,enemies(b,u))):[];
 return {first,melee,extra,targetHp:t.hp,group:group&&n>=4,ship,double,might,sweep:double&&might===5&&melee&&stats.range===1,victims,vanguard,ambush:u.field.ambush&&rank(b,u.side,'bondAmbush')===4,pursuit:pursuit(b,u,t,type)};
}
export function afterBasic(b,u,t,snap,api){
 if(!u.field||!snap.extra)return;
 const {extra,first,double,might,victims,melee,vanguard,ship,ambush}=snap;
 u.field.basic=true;if(melee)u.field.melee=true;
 if(ambush&&alive(t)){
  api.control(u,t,3,'confuse','奇兵');
  if(t.statuses.confuse?.sourceId===u.id)receipt(b,u.side,'bondAmbush',u,[t],'破隐混乱');
 }
 if(t.isDecoy)return;
 if(first&&alive(u)&&combatFamily(u)==='archer'&&pointsOf(u).bondAmbush&&rank(b,u.side,'bondAmbush')>=3)
  gainFieldIntent(b,u,'bondAmbush',28);
 if(extra.length)attackGroup(b,u,ship?'bondFleet':'bondHalberd',extra,api,.5);
 if(double&&alive(u)){
  if(snap.sweep)sweep(b,u,t,enemies(b,u).filter(e=>adjacent(u,e)),api);
  else attackGroup(b,u,'bondMight',[t],api,1);
 }
 // A shield can buy a wounded unit one more exchange. Splash damage to
 // neighbours cannot execute an untouched primary target.
 if(double&&might===5&&alive(t)&&t.hp<snap.targetHp&&t.hp<t.initial*.2&&alive(u))api.execute(u,t);
 if(snap.pursuit&&ready(b,u)&&alive(t)&&canFight(b,u,t)&&!hasStatus(b,t,'invincible')){
  const relief=snap.pursuit==='bondRelief';
  if(relief)u.intent=Math.max(0,u.intent-40);
  attackGroup(b,u,snap.pursuit,[t],api,relief?2:1.5);
 }
 for(const v of victims)if(pushBack(b,u,v,vanguard===5?2:1,vanguard===5,api))receipt(b,u.side,'bondVanguard',u,[v],'冲击 '+v.name);
 if(alive(u)&&rank(b,u.side,'bondWind')>=4){
  const amount=Math.max(1,Math.round(unitAttributes(u,b).strategyPower*(6/280+.04)*100/(100+unitAttributes(t,b).discipline)));
  kindle(b,u,t,first,amount,api);
 }
}
export function gateInReach(b,u){
 const g=b.siege?.gate,weapon=carriedWeaponTactic(u)&&TROOP_DESIGNS[u.equipment.siege];
 return !!(g?.hp&&u.side!==g.side&&weapon&&rank(b,u.side,'bondSiege')>=4&&!opponent(b,u)&&
  distance(u,g)<=weapon.range&&distance(u,g)>=(weapon.minRange||1));
}
export function gateImpact(b,u,g,damage,api){
 const state=fieldSide(b,g.side),n=rank(b,g.side,'bondFortress');
 if(damage>=g.hp&&n>=4&&g.hp>0){
  const guard=fieldUnits(b,g.side).find(t=>adjacent(g,t));
  if(guard){
   if(g.hp>1)receipt(b,g.side,'bondFortress',guard,[],'守住城门');
   return g.hp-1;
  }
  if(n===5&&!state.innerGate){
   state.innerGate=true;
   const source=fieldUnits(b,g.side).find(v=>pointsOf(v).bondFortress);
   const adjacentEnemies=fieldUnits(b,u.side).filter(t=>adjacent(g,t));
   for(const t of adjacentEnemies)pushBack(b,g,t,2,false,api);
   receipt(b,g.side,'bondFortress',source,adjacentEnemies,'落下内门',g.maxHp);
   g.hp=g.maxHp+damage;
  }
 }
 return damage;
}
export function disarm(b,u,t,bond="bondSpear"){
 if(!alive(t)||t.field?.disarmSafe||t.field?.disarmUntil>b.tick||hasStatus(b,t,'resolve')||controlBlocked(b,t))return;
 const n=rank(b,t.side,'bondMirror');
 if(n===4&&rank(b,u.side,'bondMirror')!==4&&u.field&&!u.field.disarmSafe&&!hasStatus(b,u,'resolve')){
  u.field.disarmUntil=b.tick+5;
  receipt(b,t.side,'bondMirror',t,[u],'反制缴械');
 }else if(n!==4&&t.field){
  t.field.disarmUntil=b.tick+(n===3?2:n===2?3:4)+1;
  if(bond==='bondSpear')receipt(b,u.side,bond,u,[t],'缴械 '+t.name);
  return true;
 }
}
