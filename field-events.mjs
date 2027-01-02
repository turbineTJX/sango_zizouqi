import {DAY} from './skill-time.mjs';
import {FIELD_BONDS} from './data/design/field-bonds.mjs';
import {rank,baseBonus,fieldSide,fieldUnits,pointsOf,nativePointsOf,partnerIds,alive,inOrder,heavyFirst,inCover,receipt,contributes,turned,ready} from './field-rules.mjs';
import {appendBattleLog} from './battle-log.mjs';
import {hexDistance} from './hex-grid.mjs';
import {battleWounded} from './combat-rules.mjs';
import {isWeaponTactic} from './troop-equipment.mjs';
import {MOVES} from './data/design/battle-branches.mjs';

export function gainFieldIntent(b,u,id,n){
 const amount=Math.min(n,100-u.intent);
 if(amount>0){u.intent+=amount;receipt(b,u.side,id,u,[u],'战意 +'+amount,amount);}
}
export function fieldEntries(b,side,units,opening){
 const state=fieldSide(b,side);
 const front=[...new Set(units.map(u=>u.x))].sort((a,c)=>side?a-c:c-a);
 for(const u of units){
  if(u.field||!alive(u))continue;
  u.field={order:++state.order,front:opening?front.indexOf(u.x):-1,used:[]};
  if(opening&&(u.y<2||u.y>=6))u.field.wing=true;
 }
 for(const u of units){
  if(!contributes(b,u))continue;
  gainFieldIntent(b,u,'bondMusic',3*baseBonus(b,side,'bondMusic'));
  if(!opening)gainFieldIntent(b,u,'bondRelief',5*baseBonus(b,side,'bondRelief'));
  if(opening&&u.field.wing&&rank(b,side,'bondAmbush')===4)u.field.ambush=true;
 }
}
export function forestTrap(b,u,api){
 if(!u.field||u.field.forest||!contributes(b,u)||rank(b,1-u.side,'bondTerrain')<5||!inCover(b,u))return;
 u.field.forest=true;
 const source=fieldUnits(b,1-u.side).find(a=>pointsOf(a).bondTerrain);
 api.control(source,u,4,'confuse','地利');
 if(u.statuses.confuse?.sourceId===source.id)receipt(b,source.side,'bondTerrain',source,[u],'中伏混乱');
}
export function syncField(b,api){
 if(!b.deploymentLocked||b.result)return;
 for(const side of [0,1]){
  const a=fieldSide(b,side),team=fieldUnits(b,side),resource=side?b.enemyCommand:b;
  const ids=new Set(team.flatMap(u=>Object.keys(pointsOf(u))));
  for(const id of ids){
   const d=FIELD_BONDS[id];
   if(!d||a.full[id]||rank(b,side,id)!==d.actions.length+1)continue;
   const partners=partnerIds(team,id);
   const holders=team.filter(u=>pointsOf(u)[id]||partners.has(u.id)).sort(inOrder);
   a.full[id]={tick:b.tick,members:holders.map(u=>u.id)};
   if(!side)appendBattleLog(b,d.name+'满档　'+holders.map(u=>u.name).join('、')+(partners.size?'（同阵 +'+partners.size+'）':''),'event',side);
   if(id==='bondTiger')a.shield=Math.max(...team.map(u=>u.initial));
   if(id==='bondPoison'){
    const targets=fieldUnits(b,1-side);let amount=0;
    for(const t of targets){
     // Snapshot each target before applying poison. A late reserve
     // can exploit existing wounds, but not its own poison loss.
     const n=Math.floor(t.hp/(battleWounded(t)>0?4:8));
     t.hp-=n;t.battleDamage+=n;t.field.poisonLoss=n;t.field.poisonUntil=b.tick+9;amount+=n;
     api.half(t,t.hp+n);
    }
    if(targets.length)receipt(b,side,id,holders[0],targets,'转为伤兵 '+amount,amount);
   }
  }
  if(rank(b,side,'bondTiger')<6)a.shield=0;
  const king=rank(b,side,'bondWarlord');
  if(king>=4&&!a.charged){
   a.charged=true;resource.commandProgress=Math.min(2*api.capacity,resource.commandProgress+api.capacity);
   receipt(b,side,'bondWarlord',team.find(u=>pointsOf(u).bondWarlord),[],'蓄势 +1',1);
  }
  if(king<4)resource.commandProgress=Math.min(resource.commandProgress,api.capacity);
  for(const u of team){
   if(!u.field)continue;
   if(u.sex===1&&!u.field.heroine&&rank(b,side,'bondHeroine')===4){
    u.field.heroine=true;
    gainFieldIntent(b,u,'bondHeroine',100);
    if(u.intent===100&&!a.receipts.bondHeroine)receipt(b,side,'bondHeroine',u,[u],'战法进阶');
   }
   forestTrap(b,u,api);
  }
 }
}
export function firstOffense(b,u){
 if(turned(b,u))return true;
 const side=1-u.side;
 if(fieldSide(b,side).charmed)return false;
 charm(b,side);
 return turned(b,u);
}
export function charm(b,side,hit=null){
 const full=rank(b,side,'bondCharm')===FIELD_BONDS.bondCharm.actions.length+1;
 if(b.result||!full&&!hit)return;
 const enemies=hit||fieldUnits(b,1-side),state=fieldSide(b,side);
 // Do not stack waves or turn the same unit twice, even after a reload.
 if(b.sides[1-side].units.some(t=>alive(t)&&turned(b,t)))return;
 const targets=enemies.filter(t=>t.side!==side&&ready(b,t)&&!t.field?.turnedUntil).sort((a,c)=>c.hp-a.hp||inOrder(a,c)).slice(0,1);
 if(!targets.length)return;
 if(full)state.charmed=true;
 for(const t of targets){
  if(!full)t.field.dividedAt=b.tick;
  t.field.turnedAt=b.tick;t.field.turnedUntil=b.tick+DAY;t.tacticAim=null;t.movementAim=null;t.disengage=null;t.action='倒戈';
 }
 const source=fieldUnits(b,side).find(v=>nativePointsOf(v).bondCharm===2);
 receipt(b,side,'bondCharm',source,targets,'倒戈 '+targets.map(t=>t.name).join('、'));
 return targets;
}
export function halfStrength(b,u,before){
 if(!u.field||u.field.half||u.hp>u.initial/2||before<=u.initial/2)return;
 u.field.half=true;
 if(!alive(u)||rank(b,u.side,'bondMinister')!==5||!fieldUnits(b,u.side).sort(heavyFirst).slice(0,2).includes(u))return;
 for(const key of Object.keys(MOVES))if(!isWeaponTactic(key)){
  delete u.skillReady[key];
  if(u.tacticCasts[key])u.tacticRestored[key]=Math.max(0,u.tacticCasts[key]-(u.tacticCommandRestored[key]||0));
 }
 u.intent=100;u.tacticRecoveryUntil=0;
 receipt(b,u.side,'bondMinister',u,[u],'半兵重整');
}
export function fieldFatal(b,u,n){
 if(n<u.hp||!u.field||!alive(u))return n;
 if(u.field.standUntil>b.tick)return Math.max(0,u.hp-1);
 if(!contributes(b,u))return n;
 if(!u.field.standUntil&&pointsOf(u).bondDefiant&&rank(b,u.side,'bondDefiant')===4){
  u.field.standUntil=b.tick+8;
  receipt(b,u.side,'bondDefiant',u,[u],'死守三分之一天');
  return u.hp-1;
 }
 if(!(u.field.pursuitUntil>b.tick)&&!u.field.revived&&rank(b,u.side,'bondMercy')===4){
  u.field.revived=true;u.field.rescue=true;
  return u.hp-1;
 }
 return n;
}
export function fieldPulse(b,api){
 for(const side of [0,1]){
  const a=fieldSide(b,side);
  if(a.fire)a.fire=a.fire.filter(p=>{
   while(p.until<=b.tick&&p.embers?.length){
    const {source,amount,until}=p.embers.shift();
    Object.assign(p,{source,amount,until});
   }
   if(!p.embers?.length)delete p.embers;
   return p.until>b.tick;
  });
  for(const t of fieldUnits(b,1-side)){
   const p=a.fire?.find(c=>c.x===t.x&&c.y===t.y);
   if(p&&t.field.fireTick!==b.tick){
    t.field.fireTick=b.tick;
    const source=b.sides[side].units.find(u=>u.id===p.source);
    api.fire(source,t,p.amount);
   }
  }
  if(b.tick%10===0&&rank(b,side,'bondMercy')){
   for(const u of fieldUnits(b,side)){
    const amount=api.heal(u,Math.floor(battleWounded(u)*.05*baseBonus(b,side,'bondMercy')),'仁心');
    if(amount)receipt(b,side,'bondMercy',u,[u],'救治 '+amount,amount);
   }
  }
 }
}
export function kindle(b,u,t,first,amount,api){
 const n=rank(b,u.side,'bondWind');
 if(n===4&&first&&alive(t)){
  api.burn(u,t,amount);
  if(t.statuses.burn)receipt(b,u.side,'bondWind',u,[t],'点燃');
 }
 if(n!==5)return;
 const fire=fieldSide(b,u.side).fire??=[];
 for(let x=Math.max(0,t.x-1);x<=Math.min(13,t.x+1);x++)for(let y=Math.max(0,t.y-1);y<=Math.min(7,t.y+1);y++){
  if(hexDistance(t,{x,y})>1)continue;
  const old=fire.find(p=>p.x===x&&p.y===y);
  const next={until:b.tick+5,source:u.id,amount};
  // Keep a single winning source per tile. Weaker fire may outlast a
  // stronger shot but never prolong it. Same-tick hits cannot stack.
  if(!old)fire.push({x,y,...next});
  else if(amount>=old.amount){
   if(amount>old.amount||old.until<next.until||u.id<old.source)Object.assign(old,next);
   delete old.embers;
  }else if(old.until<next.until){
   const later=(old.embers||[]).filter(p=>p.amount>amount||p.amount===amount&&p.until===next.until&&p.source<u.id);
   if(later.at(-1)?.until!==next.until)later.push(next);
   old.embers=later;
  }
 }
 receipt(b,u.side,'bondWind',u,[t],'铺设火场');
}
export function commandSpend(b,side,resource,cap){
 const state=fieldSide(b,side);
 if(state.second){state.second=false;return;}
 resource.commandProgress=rank(b,side,'bondWarlord')>=4?Math.max(0,resource.commandProgress-cap):0;
 if(rank(b,side,'bondWarlord')===5)state.second=true;
}
