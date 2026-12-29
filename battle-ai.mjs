import {combatType,combatFamily} from './troop-equipment.mjs';
import {isAreaStratagem,chooseStratagemPoint,stratagemNeedsCleanse} from './stratagem-area.mjs';
import {isTargetable} from './engagement.mjs';
import {needsRemedy} from './battle-status-rules.mjs';
import {hasTrait} from './officer-traits.mjs';
import {arrivedReserves,refreshCandidates,needsCommandRefresh} from './stratagem-events.mjs';
import {tacticUsesLeft} from './tactic-tempo.mjs';
import {learnedTacticIds,troopAptitude} from './tactic-learning.mjs';
import {battleMap} from './data/design/battle-maps.mjs';
import {canOccupy,unitTerrain} from './battlefield.mjs';
import {benchBattleUnit,deployBattleUnit} from './battle-deployment.mjs';
import {planFormationsAI,unitFormationCell} from './battle-formations.mjs';
import {planReserveEntriesAI} from './reserve-entry.mjs';
import {hexDistance,sideCell} from './hex-grid.mjs';
import {unitAttributes,isRear} from './unit-stats.mjs';
import {validLoadout,configureTactics,unitTactics,hasStatus,NEGATIVE_STATUSES,recoverableWounded} from './tactics.mjs';
import {isMelee} from './engagement.mjs';
import {battleBuildings,buildingTargetValue} from './building-rules.mjs';
import {statusFraction} from './tactic-power.mjs';

const supportEffects=new Set(['screen','relay','bandage','regrowth','purify','cleanse','supply','rally','mirage','mist','boarding','nexus','protect','aura']);
const offensiveEffects=new Set(['cleave','curse','blight','bombard','ram','plague','tremor','navalRam','broadside','undertow','confuse','harass','ambush','suppress','pierce','strike','thrust','scatter','wildfire','seal','lure','undermine','rush','terror','retreatShot','repeat','fire','taunt']);
const lineTroop=u=>['spear','halberd'].includes(combatFamily(u));

// Rank only arrived reserves. Never reorder the persistent unit/action array,
// inspect future learning/RNG, replace active troops or alter their tactics.
// fillSlots re-evaluates after each successful entry to value missing roles.
// Bonds are not selection inputs: no tier completion, preservation or forecast
// of a later reserve's contribution. Ordinary deployment and combat still
// apply the effects of bonds that happen to be active.
export function rankEnemyReserves(b,candidates,side=1,opponents=b.sides[1-side].units){
  const active=b.sides[side].units.filter(u=>u.status==='active'&&u.hp>0);
  const waiting=candidates.filter(u=>u.status==='reserve'&&u.hp>0&&(u.arrivalTick||0)<=b.tick&&u.arrivalConfirmed!==false);
  // On open water even the first reserve must enter as a ship. Evaluate the
  // ship and its orders without boarding the real unit before it has a cell.
  const map=battleMap(b);
  const atSea=map?.deployment==='naval'&&map.tiles.every(row=>row.every(t=>t==='water'||t==='rock'));
  const pool=[...active,...waiting.map(u=>atSea&&u.equipment?.ship?{...u,formType:u.equipment.ship}:u)];
  const enemies=opponents.filter(u=>u.status==='active'&&u.hp>0&&isTargetable(b,u));
  const enemyHp=enemies.reduce((n,u)=>n+u.hp,0)||1;
  const cavalryShare=enemies.filter(u=>combatFamily(u)==='cavalry').reduce((n,u)=>n+u.hp,0)/enemyHp;
  const lineShare=enemies.filter(lineTroop).reduce((n,u)=>n+u.hp,0)/enemyHp;
  const rearShare=enemies.filter(isRear).reduce((n,u)=>n+u.hp,0)/enemyHp;
  const gate=b.siege?.gate,attackingGate=gate?.hp>0&&gate.side!==side;
  const attackingWorks=(b.buildings||[]).some(a=>a.side!==side&&buildingTargetValue(b,a,{visible:u=>isTargetable(b,u),stasis:u=>hasStatus(b,u,'stasis'),wounded:recoverableWounded,healFactor:u=>hasStatus(b,u,'plague')?1-statusFraction(u,'plague',.5):1})>0);
  const friendlyBuilding=battleBuildings(b).some(a=>a.side===side&&a.hp>0);
  const profile=u=>{
    // Compare current strength without field/cell bonds or a hypothetical entry.
    const stats=unitAttributes({...u,status:'reserve'},b,{ignoreBonds:true}),skills=unitTactics(u);
    const offense=skills.filter(s=>offensiveEffects.has(s.effect)||s.effect==='famous'&&s.mode==='attack');
    const support=(hasTrait(u,'formationSupport')||skills.some(s=>{
      if(s.effect==='repair')return friendlyBuilding;
      if(s.effect==='boarding')return pool.some(a=>a!==u&&combatFamily(a)==='ship');
      return supportEffects.has(s.effect)||s.effect==='famous'&&s.mode==='support';
    }))&&pool.length>1;
    return {u,skills,stats,support,
      output:Math.max(stats.attack*3/stats.attackInterval,offense.some(s=>s.category==='force')?stats.martialPower*.9:0,offense.some(s=>s.category==='intellect')?stats.strategyPower*.9:0),
      bulk:u.hp*(1+stats.defense/100),
      aid:support?Math.max(stats.supportPower,stats.strategyPower):0};
  };
  const profiles=pool.map(profile),byUnit=new Map(profiles.map(p=>[p.u.id,p]));
  const maximum=key=>Math.max(1,...profiles.map(p=>p[key]));
  const maxOutput=maximum('output'),maxBulk=maximum('bulk'),maxAid=maximum('aid');
  const lines=active.filter(lineTroop).length,neededLines=pool.length>=4?2:1;
  const supports=active.filter(u=>byUnit.get(u.id).support).length;
  const hasFront=active.some(u=>isMelee(u));
  const injured=active.some(u=>u.hp<u.initial*.8);
  return waiting.map(unit=>{
    const p=byUnit.get(unit.id),u=p.u,damage=p.output/maxOutput,bulk=p.bulk/maxBulk;
    let score=55*damage+20*bulk+5*Math.min(1,u.intellect/100);
    if(lineTroop(u))score+=(lines<neededLines?28:4)*Math.sqrt(bulk)+16*cavalryShare*damage;
    if(isRear(u)&&hasFront)score+=10*damage;
    if(combatFamily(u)==='cavalry')score+=(14*rearShare-14*lineShare-(['forest','marsh'].includes(b.terrain)?4:0))*damage;
    if(p.support)score+=(supports===0?(hasFront?34:12):injured?12:4)*p.aid/maxAid;
    if((attackingGate||attackingWorks)&&(u.equipment?.siege||combatFamily(u)==='siege'))score+=(attackingGate?28+(p.skills.some(s=>s.effect==='ram')?12:0):16)*damage;
    return {unit,score};
  }).sort((a,c)=>c.score-a.score||a.unit.id.localeCompare(c.unit.id)).map(p=>p.unit);
}

// Enemy planning uses public combat information, stable ordering, and no RNG.
export function planEnemyArmy(b,side=1){
  if(b.tick!==0||b.deploymentLocked)return;
  const units=b.sides[side].units;
  const stats=new Map(units.map(u=>[u,unitAttributes(u,b,{ignoreBonds:true})]));
  const strength=u=>Math.max(stats.get(u).attack,stats.get(u).martialPower,stats.get(u).strategyPower);
  const byStrength=(a,c)=>Number(c.status==='active')-Number(a.status==='active')||strength(c)-strength(a)||a.id.localeCompare(c.id);
  for(const u of units){
    // Learning, not the opponent or role template, determines the loadout.
    if(!validLoadout(u,u.tactics))configureTactics(u,learnedTacticIds(u));
    u.formation=combatFamily(u)==='cavalry'?'left':isRear(u)?'back':'front';
  }
  const active=units.filter(u=>u.status==='active'&&u.hp>0);
  const occupied=new Set(b.sides[1-side].units.filter(u=>u.status==='active').map(u=>`${u.x},${u.y}`));
  const frontRows=[3,4,2,5,1,6],wingRows=[1,6,0,7];
  // Alternate cavalry wings in friendly coordinates. Terrain and occupancy
  // can shift a position, but the opposing deployment never ranks the lanes.
  const supportCore=active.filter(u=>['spear','halberd','cavalry'].includes(combatFamily(u))).sort(byStrength)[0];
  const gate=b.siege?.gate;
  if(gate)planFormationsAI(b,side);
  let front=0,wing=0,rear=0;const placements=[];
  // Place the line and damage dealers before auxiliaries, so the latter can
  // cover an actual friendly position instead of an unrelated preferred cell.
  for(const u of [...active].sort((a,c)=>Number(hasTrait(a,'formationSupport'))-Number(hasTrait(c,'formationSupport'))||Number(isRear(a))-Number(isRear(c))||a.id.localeCompare(c.id))){
    const preferredY=combatFamily(u)==='ship'?[3,4][front++%2]:combatFamily(u)==='cavalry'?wingRows[wing++%4]:isRear(u)?frontRows[rear++%6]:frontRows[front++%6];
    const preferredX=combatFamily(u)==='ship'?3:combatFamily(u)==='cavalry'?3:combatFamily(u)==='siege'?1:isRear(u)?2:4;
    const sailing=b.terrain==='river'&&u.equipment?.ship?troopAptitude(u,'ship'):0;
    const candidates=[];
    for(let col=0;col<5;col++)for(let row=0;row<8;row++){
      const {x,y}=sideCell({x:col,y:row},side);
      if(!canOccupy(b,u,x,y)||occupied.has(`${x},${y}`))continue;
      const ground=unitTerrain(b,{...u,x,y});
      let score=Math.abs(col-preferredX)*4+Math.abs(row-preferredY)*2;
      // A skilled fleet can trade a few rows of alignment for a water start.
      if(ground==='water'&&sailing>=2)score-=sailing===3?10:6;
      // Choose the army's formation first: a column can mean different duties.
      if(gate){
        const frontCell=unitFormationCell(b,u,{x,y})?.role==='前锋';
        if(gate.side!==side&&u.equipment?.siege){
          if(frontCell)score+=20;
        }else if(lineTroop(u)&&!frontCell)score+=8;
      }
      if(hasTrait(u,'formationSupport')&&supportCore&&u!==supportCore){
        const core=placements.find(p=>p.u===supportCore)||supportCore;
        score+=Math.max(0,hexDistance({x,y},core)-1)*20;
        if(side===1?x<core.x:x>core.x)score+=20;
      }
      if(combatFamily(u)==='cavalry')score+=({forest:7,marsh:10,hill:3,bridge:4}[ground]||0);
      if(stats.get(u).range>1&&ground==='hill')score-=6;
      if(unitTactics(u).some(s=>s.id==='ambush')&&ground==='forest')score-=3;
      if(ground==='marsh')score+=3;
      candidates.push({x,y,score});
    }
    candidates.sort((a,c)=>a.score-c.score||sideCell(c,side).x-sideCell(a,side).x||sideCell(a,side).y-sideCell(c,side).y);
    const cell=candidates[0];if(cell){placements.push({u,...cell});occupied.add(`${cell.x},${cell.y}`);}
  }
  if(placements.length!==active.length)return;
  for(const u of active)benchBattleUnit(b,u);
  for(const {u,x,y} of placements){const error=deployBattleUnit(b,u.id,x,y,side);if(error)throw Error(error);}
  if(!gate)planFormationsAI(b,side);
  planReserveEntriesAI(b,side);
}

// Fixed trigger order, independent of troop strength, expected benefit or RNG.
// Each effect has a simple yes/no trigger; same-effect commands retain list order.
export const COMMAND_TRIGGER_ORDER=Object.freeze(['cleanse','heal','forceReserve','tacticRefresh','invincible','magicImmunity','moraleFortification','selflessGuard','holdForRelief','focusedPlanning','allOutAttack','opportunisticAssault','stun','sowDiscord','holdFirm','eightFormation','firestorm','fireSignal','ambush','rapidAdvance','shield','shareIntent','blockade','catastrophe']);
export function chooseEnemyCommand(b,available,definitions,side=1){
  const own=b.sides[side],foe=b.sides[1-side],resource=side===0?b:b.enemyCommand;
  const active=s=>s.units.filter(u=>u.status==='active'&&u.hp>0&&!hasStatus(b,u,'stasis'));
  const allies=active(own),enemies=active(foe).filter(u=>isTargetable(b,u)),gate=b.siege?.gate;
  const targets=[...enemies,...(gate?.hp>0&&gate.side!==side?[gate]:[])];
  if(b.result||own.retreat||!allies.length||!targets.length)return null;
  const injured=()=>allies.some(u=>recoverableWounded(u)>0);
  const reserve=s=>s.units.some(u=>u.status==='reserve'&&u.hp>0&&(u.arrivalTick||0)<=b.tick&&u.arrivalConfirmed!==false);
  const triggers={
    forceReserve:()=>arrivedReserves(b,side).length>0,
    tacticRefresh:()=>refreshCandidates(b,side).some(needsCommandRefresh),
    catastrophe:()=>enemies.length>=2,
    invincible:()=>true,
    stun:()=>enemies.length>0,
    fireSignal:()=>true,sowDiscord:()=>true,holdFirm:()=>true,shareIntent:()=>true,
    shield:()=>true,
    allOutAttack:()=>true,holdForRelief:()=>true,focusedPlanning:()=>true,opportunisticAssault:()=>true,moraleFortification:()=>true,selflessGuard:()=>true,
    ambush:()=>allies.some(u=>!hasStatus(b,u,'stealth')),
    eightFormation:()=>enemies.length>0,
    firestorm:()=>enemies.some(u=>!hasStatus(b,u,'burn')),
    rapidAdvance:()=>allies.some(u=>!hasStatus(b,u,'rapidAdvance')),
    magicImmunity:()=>allies.some(u=>!hasStatus(b,u,'magicImmune')),
    blockade:()=>reserve(foe),
    heal:injured,
    cleanse:()=>allies.some(u=>stratagemNeedsCleanse(b,u)),
  };
  for(const effect of COMMAND_TRIGGER_ORDER){
    for(const key of available){
      const s=definitions[key];
      if(!s||s.ai!==effect||(resource.commandReady[key]||0)>b.tick)continue;
      const target=s.side===0?own:foe;
      if(s.field&&(target[s.field]||0)>b.tick)continue;
      if(s.maxUses&&(own.stratagemUses?.[key]||0)>=s.maxUses)continue;
      if(isAreaStratagem(s)&&!chooseStratagemPoint(b,s,side))continue;
      if(triggers[effect]())return key;
    }
  }
  return null;
}
