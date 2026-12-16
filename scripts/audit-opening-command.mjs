// One pre-battle decision in the original Guandu scenario. Uses the real
// appointment, charging, reserve entry, area eligibility and command paths.
import assert from 'node:assert/strict';
import {historicalBattleDraft} from '../historical-battle-library.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {applyBattleSetup,newBattleSetup} from '../scenario-setup.mjs';
import {CAMPAIGN_TIME} from '../combat-rules.mjs';
import {HEX_GRID} from '../hex-grid.mjs';
import {stratagemAreaTargets,stratagemHealing,stratagemHasEffect} from '../stratagem-area.mjs';
import {battleStratagems,battleStratagemSource,commandUnavailableReason,issueCommand,
  lockDeployment,stepBattle,STRATAGEMS,validateSave} from '../engine.mjs';

function healingPoint(b) {
  const ability=STRATAGEMS.heal,source=battleStratagemSource(b,'heal');
  let best=0,point=null;
  for(let y=0;y<HEX_GRID.rows;y++) for(let x=0;x<HEX_GRID.cols;x++) {
    const p={x,y,rotation:0};
    const total=stratagemAreaTargets(b,ability,p,0)
      .filter(u=>stratagemHasEffect(b,ability,u,source))
      .reduce((n,u)=>n+stratagemHealing(b,u,source),0);
    if(total>best) { best=total;point=p; }
  }
  return point;
}

const draft=historicalBattleDraft('guandu');
const original=generateBattle(draft);
const initialArmy=original.battle.sides[0].units.find(u=>u.id==='cao').armyId;
const roster=b=>b.sides.map(s=>s.units.map(({id,type,x,y,hp,status,armyId})=>({id,type,x,y,hp,status,armyId})));
const troops=units=>units.reduce((n,u)=>n+u.hp,0);
let reference;
function run(advisor,command) {
  const plan=newBattleSetup(original,initialArmy);
  plan.roles.advisor=advisor;
  const state=applyBattleSetup(original,plan),b=state.battle;
  assert.equal(lockDeployment(b),null);
  validateSave(structuredClone(state));
  reference??=roster(b);
  assert.deepEqual(roster(b),reference);
  const side=b.sides[0],firstWave=side.units.filter(u=>u.armyId===initialArmy);
  assert.ok(battleStratagems(b).includes(command));
  const active=()=>firstWave.filter(u=>u.status==='active'&&u.hp>0);
  let cast=null;
  // The cutoff is for measurement only. No tick or future event goes into
  // the choice to cast. Both plans keep the player's existing reserve order.
  while(!b.result && b.tick<2*CAMPAIGN_TIME.stepsPerDay) {
    stepBattle(b,{aiSides:[1],pauseForReinforcements:false});
    if(cast || b.result || commandUnavailableReason(b,command,0)) continue;
    const point=command==='heal'?healingPoint(b):null;
    if(command==='heal'&&!point) continue;
    const before=active(),start=troops(firstWave);
    const error=issueCommand(b,command,point,0,{ai:false});
    assert.ok(!error,error);
    assert.equal(b.commandProgress,0);
    const entered=active().filter(u=>!before.includes(u)).map(u=>u.name);
    const recovered=troops(firstWave)-start;
    assert.ok(command==='heal'?recovered>0:entered.length>0);
    cast={at:b.tick,recovered,entered};
  }
  assert.ok(cast);
  return {advisor:firstWave.find(u=>u.id===advisor).name,command:STRATAGEMS[command].name,
    ...cast,measuredAt:b.tick,active:active().length,survivors:troops(firstWave)};
}
console.log(JSON.stringify([run('yu','heal'),run('jia','reinforce')],null,2));
