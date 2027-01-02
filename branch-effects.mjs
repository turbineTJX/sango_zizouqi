import {hexDistance as distance,hexBeyond} from './hex-grid.mjs';
import {battleBuildings} from './building-rules.mjs';
import {battleWounded} from './combat-rules.mjs';
import {contributes,fieldUnits,inOrder} from './field-rules.mjs';
import {terrainAt} from './battlefield.mjs';
import {combatFamily} from './troop-equipment.mjs';
import {isTargetable,isMelee,pinningSpear,holdsLine} from './engagement.mjs';
import {breakoutOpening,rushBonus,lockLead,lockPower,pursuitOpening} from './tactic-aim.mjs';
import {isRear,unitAttributes} from './unit-stats.mjs';
import {hasStatus,living,NEGATIVE_STATUSES,intentSupportNeed,shieldAmount,openCell} from './tactics.mjs';

const adjacent=(a,t)=>distance(a,t)===1;
const weakest=(a,c)=>a.hp/a.maxHp-c.hp/c.maxHp||a.id.localeCompare(c.id);
const forward=(a,t)=>(t.x-a.x)*(a.side?-1:1)>0;
const inFront=(a,t)=>a.y===t.y&&forward(a,t);

// Resolve against the actual impact set. All multi-target comparisons use the
// same pre-hit snapshot, including intent, burn stacks and adjacent guards.
export function resolveBranch(b,u,s,target,impact,api){
 const {hit,status,signal,control,boosted,power,shield,shave,drain,give,heal,advance,gate,push,eligible}=api;
 const up=!!s.upgrade,targets=impact?.targets||[target];
 const real=targets.filter(t=>!t.isDecoy&&eligible(t));
 const multi=real.length>=2,allies=living(b,u.side).filter(a=>a!==u&&!a.withdrawing&&!a.disengage&&!hasStatus(b,a,'stasis'));
 const enemies=living(b,1-u.side).filter(e=>isTargetable(b,e));
 const near=(a,list)=>list.filter(e=>e!==a&&adjacent(a,e));
 const engaged=a=>near(a,enemies).length>0;
 const works=a=>battleBuildings(b).some(g=>g.hp>0&&g.side===a.side&&adjacent(g,a));
 const melee=t=>near(t,allies).filter(isMelee);
 const on=(a,k)=>hasStatus(b,a,k);
 const armored=()=>on(target,'shield')||on(target,'phalanx');
 const armor=t=>status(t,'armorBreak',5,{potency:1});
 const live=t=>t.hp>0&&real.includes(t);
 const strikeAll=(scale,after)=>{
  const scales=targets.map(t=>typeof scale==='function'?scale(t):scale);
  targets.forEach((t,i)=>{
   if(u.hp<=0||b.result)return;
   hit(t,scales[i],i===0);
   if(live(t))after?.(t);
  });
 };
 switch(s.id){
  case 'phalanx':{
   status(u,'phalanx',up?10:8,{potency:1});signal(u,'方阵 · 减伤');
   if(!up)break;
   const nearby=near(u,allies).filter(a=>contributes(b,a));
   const pressured=nearby.filter(engaged).sort(weakest)[0];
   if(pressured)shield(pressured,.12);
   else if(holdsLine(b,u)&&near(u,enemies).length===1){
    // With one lane to defend and no adjacent rescue, protect the archer
    // directly behind the guard. A second melee contact breaks the setup.
    const rear=nearby.find(a=>combatFamily(a)==='archer'&&inFront(a,u));
    if(rear){
     const added=shield(rear,.08);
     if(added>0)signal(rear,'护阵 · 掩护后排',{tacticCooperation:true});
    }
   }
   break;
  }
  case 'spearThrust':case 'splitArmor':{
   const split=s.id==='splitArmor',pierced=up&&armored();
   const pin=up&&split&&real.includes(target)&&pinningSpear(b,target,{side:u.side});
   if(pierced){
    const normal=power*(split?1.5:1);
    const charge=on(u,'rapidAdvance')&&!s.reflected&&!s.reprise;
    const removed=shave(target,charge?normal*2:normal);
    const extra=removed-Math.round(normal);
    if(extra>0)signal(target,'突进多削盾 '+extra,{tacticCooperation:true});
   }
   if(pin)signal(target,pin.name+'拦骑，摧坚夹击',{tacticCooperation:true});
   hit(target,pin?3:split?(up?1.85:1.6):(up?1.65:1.45));
   if(live(target)&&(split||pierced))armor(target);
   break;
  }
  case 'warCry':strikeAll(.75,t=>{drain(t,up?9:5);if(up&&multi)control(t,2);});break;
  case 'regroupRanks':
   shield(u,up?.08:.06);
   if(target!==u){
    shield(target,up?.08:.06);
    if(up&&inFront(u,target))heal(target);
   }
   break;
  case 'advanceOrder':{
   const gap=intentSupportNeed(target),amount=give(target,up?12:8);
   advance(target);
   if(up&&gap<=amount){
    const next=allies.filter(a=>a!==target&&forward(a,target)&&distance(a,target)<=2&&Number.isFinite(intentSupportNeed(a)))
     .sort((a,c)=>intentSupportNeed(a)-intentSupportNeed(c)||weakest(a,c))[0];
    if(next)give(next,8);
   }
   break;
  }
  case 'discern':{
   const special=up&&real.includes(target)&&(on(target,'rapidAdvance')||on(target,'phalanx')||on(target,'ward')||shieldAmount(b,target)>0);
   const trapped=special&&(adjacent(u,target)||lockLead(b,u,target)!==null);
   if(trapped&&shieldAmount(b,target))shave(target,power*2);
   hit(target,trapped?3.3:special?2.2:1.1);
   if(up&&live(target)){drain(target,special?14:6);if(special)status(target,'seal',3);}
   break;
  }
  case 'cleave':strikeAll(s.scale);break;
  case 'raiseShield':
   shield(u,up?.13:.10);
   if(up&&(near(u,enemies).length>=2||works(u)))shield(near(u,allies).filter(a=>forward(a,u)&&a.hp<a.maxHp).sort(weakest)[0],.12);
   break;
  case 'rampart':
   shield(target,up?.13:.10);
   if(up&&(on(target,'phalanx')||target.tacticAim?.skillId==='bombard'||works(target)))status(target,'resolve',4);
   break;
  case 'disorder':{
   const [high,low]=[...real].sort((a,c)=>c.intent-a.intent);
   const shaken=up&&multi&&adjacent(high,low)&&high.intent-low.intent>=12;
   strikeAll(.85,t=>{drain(t,up?8:5);if(shaken&&t===high)control(t,3);});
   break;
  }
  case 'encircle':{
   const flank=near(target,[u,...allies]);
   const surrounded=flank.some(a=>flank.some(c=>distance(a,c)>1));
   hit(target,1.25);
   if(up&&live(target)){armor(target);if(surrounded)control(target,2,'stun');}
   break;
  }
  case 'rush':{
   // Movement can finish early when the target steps into the route.
   const steps=impact?.movement?impact.path.length:0;
   hit(target,(isRear(target)?2.2:1.6)*(up?1+rushBonus(steps)/100:1));
   if(up&&u.deploymentBehavior?.flank&&combatFamily(target)==='archer'&&live(target)){
    drain(target,12);control(target,2);
   }
   if(impact?.path.length&&isRear(target))signal(u,'突入后阵');
   break;
  }
  case 'pursuitCut':{
   const strike=up&&!s.reprise&&!s.reflected&&real.includes(target)&&pursuitOpening(b,u,target);
   const normal=api.link||NEGATIVE_STATUSES.some(k=>on(target,k));
   const dealt=hit(target,!up?1.55:strike?4.25:normal?2.75:1.8);
   if(strike&&dealt>0)signal(target,'掩杀 · 乘隙重击',{tacticCooperation:true});
   break;
  }
  case 'breakout':{
   // Take both snapshots before the first hit. The advance granted below
   // cannot set up its own follow-up.
   const advancing=up&&!s.reflected&&!s.reprise&&on(u,'rapidAdvance');
   const guard=advancing&&pinningSpear(b,u,{braced:true});
   const exposed=advancing?real.filter(t=>breakoutOpening(b,t)):[];
   const scale=!up?1.1:api.link||multi&&!near(u,allies).length?1.85:1.3;
   let follow=false;
   for(const [i,t] of targets.entries()){
    if(u.hp<=0||b.result)break;
    if(hit(t,scale,i===0)>0&&exposed.includes(t))follow=true;
   }
   if(follow&&u.hp>0&&!b.result){
    if(guard)signal(u,guard.name+'列阵，挡住无双追击',{tacticCooperation:true});
    else{
     u.cooldown=0;u.attackCarry=0;
     status(u,'ward',4,{percent:35});
     signal(u,'无双 · 普攻就绪',{tacticCooperation:true});
    }
   }
   if(real.length&&u.hp>0)advance(u);
   break;
  }
  case 'assist':
   shield(target,up?.11:.08);
   if(up&&!near(target,[u,...allies]).length)status(target,'resolve',4);
   break;
  case 'raid':{
   const alone=!enemies.some(e=>e!==target&&distance(e,target)<=2);
   hit(target,1.1);
   if(live(target)){drain(target,up?10:6);if(up&&alone)status(target,'seal',4);}
   break;
  }
  case 'cutRoute':{
   const ambush=['forest','hill'].includes(terrainAt(b,u.x,u.y));
   strikeAll(1,t=>{if(up){armor(t);if(ambush&&on(t,'rapidAdvance'))control(t,2,'stun');}});
   break;
  }
  case 'scatter':{
   const pinned=up?allies.filter(a=>isMelee(a)&&near(a,real).length>=2):[];
   strikeAll(t=>.85*(!up?1:pinned.some(a=>adjacent(a,t))?1.28:1.10));
   break;
  }
  case 'snipe':{
   const far=distance(u,target)>=4;
   if(far&&s.personalBonus==='person-186'&&!s.reprise&&!s.reflected&&contributes(b,u)&&real.includes(target))shave(target,power);
   hit(target,!up?1.65:far&&!engaged(u)?2.85:1.9);break;
  }
  case 'horseShot':{
   const trapped=up&&pinningSpear(b,target,{side:u.side});
   hit(target,!up?1.75:trapped?2.65:2);
   if(trapped&&live(target))drain(target,10);
   break;
  }
  case 'wildfire':{
   const stacks=t=>on(t,'burn')?t.statuses.burn.stacks:0;
   const [hot,cold]=[...real].sort((a,c)=>stacks(c)-stacks(a));
   const spread=up&&multi&&adjacent(hot,cold)&&stacks(hot)>0;
   const burning=on(target,'burn');
   // A second fire must be prepared before impact. A reprise cannot cash in
   // the flames that were just applied by its own first cast.
   const prepared=up&&burning&&!s.reprise&&!s.reflected&&target.id===impact?.aim?.targetId&&
    real.includes(target)&&real.some(t=>t!==target&&stacks(t)>0);
   if(prepared)signal(u,'燎原 · 两处火势相接',{tacticCooperation:true});
   strikeAll(prepared?3:up?(burning?2.4:1.1):(burning?1.25:.85),t=>{
    const amount=boosted(power*(6/280+.04)*100/(100+unitAttributes(t,b).discipline),null,null,false);
    status(t,'burn',up?8:6,{amount});
    if(spread&&t===cold)status(t,'burn',8,{amount});
   });
   status(u,'burningAttack',12,{powerStat:'strategyPower',rate:6/280+.04});
   break;
  }
  case 'rally':{
   const supplied=give(target,boosted(24+Math.round(power*.02),target,'intent',false));
   if(up&&supplied){shield(target,.06);if(inFront(u,target))status(target,'resolve',4);}
   break;
  }
  case 'silencePlan':{
   const lock=up;
   // Neither hit income nor this spell's own drain changes its comparison.
   const pinned=new Map();
   if(lock&&multi)for(const t of real){
    const lead=lockLead(b,u,t);
    if(lead!==null)pinned.set(t,lead);
   }
   strikeAll(t=>lockPower(pinned.get(t))/100,t=>{
    if(lock)drain(t,6);
    status(t,'seal',pinned.has(t)?8:2);
    const lead=pinned.get(t);
    if(lead>=10&&!s.reflected&&!s.reprise)control(t,Math.floor(lead/10));
   });
   break;
  }
  case 'ram':{
   const escort=melee(u),both=escort.some(a=>a.y<u.y)&&escort.some(a=>a.y>u.y);
   if(['gate','building'].includes(target.type))gate(3*(!up?1:both&&target.type==='gate'?1.28:1.1));
   else hit(target,1.1*(up?1.1:1));
   break;
  }
  case 'bombard':{
   const center=targets.find(t=>distance(t,impact.aim.point)===0);
   if(up&&center&&center.side===b.siege?.gate?.side&&shieldAmount(b,center))shave(center,power);
   strikeAll(t=>t===center?1.45*(up?1.12:1):.65);
   break;
  }
  case 'siegeVolley':{
   const second=.95*(!up?1:melee(target).length?1.4:1.15);
   hit(target,.95);if(target.hp>0)hit(target,second,false);break;
  }
  case 'broadside':strikeAll(1.05*(!up?1:multi&&near(u,allies).some(a=>combatFamily(a)==='ship')?1.25:1.1));break;
  case 'navalRam':{
   hit(target,1.7*(up?1.12:1));
   if(up&&live(target)&&impact?.path.length===2&&combatFamily(target)==='ship'){
    const p=hexBeyond(u,target);
    if(terrainAt(b,p.x,p.y)==='water'&&openCell(b,p.x,p.y,target))push(target,p);
   }
   break;
  }
  default:throw Error('未接入战法 '+s.id);
 }
}

// Only the original caster gets the extra effect. Resolve once per cast,
// including area attacks, after casualties and before any bond follow-up.
export function finishPersonalBonus(b,u,s,hits,impact,api){
 if(s.reprise||s.reflected||b.result||!contributes(b,u)||u.id!==s.personalBonus)return;
 const friends=()=>fieldUnits(b,u.side).filter(a=>a!==u&&!a.disengage);
 if(u.id==='person-396'){
  const patient=friends().filter(a=>adjacent(u,a)&&battleWounded(a)>0).sort((a,c)=>battleWounded(c)-battleWounded(a)||inOrder(a,c))[0];
  if(patient)api.heal(patient);
  return;
 }
 if(!hits.length)return;
 switch(u.id){
  case 'person-661': // 吕布
   if(hits.length>=2)api.shield(u,.12);
   break;
  case 'person-99': // 关羽
   if(hits.some(t=>t.hp<=0)){api.advance(u);u.cooldown=0;u.attackCarry=0;}
   break;
  case 'person-433': // 张飞
   if(hits.length>=2)for(const a of friends())if(adjacent(u,a))api.give(a,8);
   break;
  case 'person-472': // 典韦
   if(u.hp*2<=u.maxHp)api.shield(u,.18,true);
   break;
  case 'person-170': // 高顺
   for(const a of friends())if(adjacent(u,a)&&['spear','halberd'].includes(combatFamily(a)))api.give(a,10);
   break;
  case 'person-371':{ // 孙策
   if(!impact?.movement||impact.path.length<2)break;
   const rider=friends().filter(a=>combatFamily(a)==='cavalry').sort((a,c)=>distance(u,a)-distance(u,c)||inOrder(a,c))[0];
   if(rider)api.advance(rider);
   break;
  }
  case 'person-246': // 周瑜
   if(hits.length>=2){
    const nearby=friends().filter(a=>distance(u,a)<=2).sort((a,c)=>a.intent-c.intent||inOrder(a,c));
    for(const a of nearby.slice(0,2))api.give(a,10);
   }
   break;
 }
}
