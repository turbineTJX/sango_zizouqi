// node scripts/audit-battle-rush.mjs [--json]
// Each worker creates one locked opening per case. Only its local runtime
// copies of the cavalry move rate and ordinary rush stock are varied.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {historicalBattleDraft,HISTORICAL_BATTLES} from '../historical-battle-library.mjs';
import {RULES_VERSION} from '../combat-rules.mjs';
import {planBattleCouncilsAI,lockDeployment,stepBattle,validateSave,TACTICS_BOOK,TROOPS} from '../engine.mjs';
import {newCampaign,beginExecution,advanceCampaignStep,chooseEncounter,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {fieldFromCity,approachFieldContact} from '../tests/helpers/field-campaign.mjs';

const base={move:TROOPS.cavalry.move,uses:TACTICS_BOOK.rush.maxUses};
const arms={base,speed:{...base,move:.75},repeat:{...base,uses:2}};
const cases=HISTORICAL_BATTLES.map(({id})=>({group:'history',id}));
for(const seed of [361713,389239,403237]) for(const side of [0,1]) for(const group of ['equal','weighted'])
  cases.push({group,seed,side});
for(const seed of [521207,521213,521219]) cases.push({group:'campaign',seed});

function fieldDraft({group,seed,side}) {
  const a=[[661,'cavalry'],[547,'halberd'],[610,'spear'],[295,'halberd'],[343,'archer'],[34,'archer']];
  const b=[[416,'cavalry'],[424,'halberd'],[456,'spear'],[347,'spear'],[117,'archer'],[269,'archer']];
  const team=spec=>spec.map(([id,type],i)=>({id:'person-'+id,type,level:10,retreatAt:null,
    troops:group==='equal'?3000:i===0?5000:2600}));
  return {...defaultCustomBattle(),seed,limit:480,mapId:'plain-open',terrain:'land',shieldPercent:0,
    events:[],ownTroopBudget:18000,ownTeam:team(side?b:a),enemyTeam:team(side?a:b)};
}

function opening(spec) {
  if(spec.group==='campaign') {
    // Real city detachments, positioned for a road encounter. Isolate the
    // resulting battle from subsequent strategic days and reinforcements.
    const state=newCampaign(spec.seed,'guandu-200');
    const a=fieldFromCity(state,'chenliu',{target:'ye'}), b=fieldFromCity(state,'ye',{target:'xuchang'});
    assert.equal(beginExecution(state),null);
    a.location='baima';
    a.route=['ye'];
    approachFieldContact(state,a,b);
    assert.ok(advanceCampaignStep(state).encounter);
    const record=state.campaign.battles.find(r=>r.armyIds.includes(a.id)&&r.armyIds.includes(b.id));
    assert.equal(chooseEncounter(state,record.id,false),null);
    validateCampaign(JSON.parse(serializeCampaign(state)));
    return record.battle;
  }
  const draft=spec.group==='history'?historicalBattleDraft(spec.id):fieldDraft(spec);
  const state=generateBattle(draft);
  planBattleCouncilsAI(state.battle,[0,1]);
  assert.equal(lockDeployment(state.battle),null);
  validateSave(state);
  return state.battle;
}

const totals=()=>({casts:0,interrupted:0,missed:0,shieldOnly:0,hits:0,other:0,damage:0});
const digest=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
function fight(b) {
  const units=b.sides.flatMap(s=>s.units), stats=totals();
  while(!b.result) {
    const tick=b.tick;
    // advanceMovementAim increments the index in place, then clears the
    // unit's aim. A miss at the end of its path differs from an interruption.
    const paths=new Map();
    for(const u of units) if(u.movementAim?.skillId==='rush') paths.set(u.id,u.movementAim);
    stepBattle(b,{aiSides:[0,1],pauseForReinforcements:false});
    assert.ok(b.tick>tick||b.result);
    for(const e of b.effects) {
      // Effect records carry the book name, not the ID. Ignore the successful
      // rider's own follow-up signal and use ID-based cast counts below.
      if(!e.skill||e.label!==TACTICS_BOOK.rush.name||e.phase!=='impact'||e.from===e.to) continue;
      if(e.missed) {
        const aim=paths.get(e.from);
        if(aim && aim.index===aim.path.length) stats.missed++;
        else stats.interrupted++;
      } else if(e.damage>0) {
        stats.hits++;
        stats.damage+=e.damage;
      } else if(e.shieldAbsorbed>0) stats.shieldOnly++;
    }
  }
  stats.casts=units.reduce((n,u)=>n+(u.tacticCasts.rush||0),0);
  stats.other=stats.casts-stats.interrupted-stats.missed-stats.shieldOnly-stats.hits;
  assert.ok(stats.other>=0);
  const remaining=b.sides.map(s=>s.units.reduce((n,u)=>n+(
    u.arrivalConfirmed!==false && ['active','reserve'].includes(u.status)?u.hp:0),0));
  return {...stats,ticks:b.tick,...b.result,remaining};
}

function parameters({move,uses}) {
  TROOPS.cavalry.move=move;
  TACTICS_BOOK.rush.maxUses=uses;
}
function compare(spec) {
  assert.ok(!isMainThread);
  const original={move:TROOPS.cavalry.move,uses:TACTICS_BOOK.rush.maxUses};
  try {
    assert.deepEqual(original,base);
    const initial=opening(spec), hash=digest(initial), results={};
    assert.ok(initial.deploymentLocked);
    for(const [id,arm] of Object.entries(arms)) {
      parameters(arm);
      const copy=structuredClone(initial);
      assert.equal(digest(copy),hash);
      results[id]=fight(copy);
    }
    return {...spec,map:initial.mapId,opening:hash,results};
  } finally {
    parameters(original);
  }
}

function summarize(rows) {
  const summary=[];
  for(const [group,list] of Object.entries(Object.groupBy(rows,r=>r.group))) for(const arm of Object.keys(arms)) {
    const row={group,arm,battles:list.length,...totals(),winnerChanges:0};
    for(const {results} of list) {
      for(const k of Object.keys(totals())) row[k]+=results[arm][k];
      if(results[arm].winner!==results.base.winner) row.winnerChanges++;
    }
    summary.push(row);
  }
  return summary;
}

if(!isMainThread) parentPort.postMessage(workerData.map(compare));
else {
  const jobs=5;
  const batches=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:cases.filter((_,j)=>j%jobs===i)});
    worker.once('message',resolve);
    worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(new Error('audit worker exited '+code));});
  })));
  const rows=cases.map((_,i)=>batches[i%jobs][Math.floor(i/jobs)]);
  const summary=summarize(rows);
  if(process.argv.includes('--json')) console.log(JSON.stringify({rules:RULES_VERSION,arms,summary,rows}));
  else console.table(summary);
}
